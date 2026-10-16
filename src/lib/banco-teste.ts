// Banco de teste: Postgres em memória (PGlite) com todas as migrações de verdade aplicadas. Só para os testes.
// O que é do Supabase e não existe aqui (auth, storage, tempo real, agendador) vira um esqueleto mínimo.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const PASTA = join(__dirname, "../../supabase/migrations");
// 0011 só agenda a sincronização (pg_cron/pg_net), que não existe no PGlite.
const PULAR = new Set(["0011_sincronizacao_automatica.sql"]);

const ESQUELETO_SUPABASE = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id bigserial primary key, bucket_id text);
  create publication supabase_realtime;
`;

export const ADMIN = { sub: "00000000-0000-0000-0000-000000000001", email: "bruno@teste.com", role: "authenticated" };

let base: Awaited<ReturnType<PGlite["dumpDataDir"]>> | null = null;

// Cada teste ganha uma cópia limpa do banco (as migrações rodam uma vez só por arquivo de teste).
export async function novoBanco() {
  if (!base) {
    const p = new PGlite();
    await p.exec(ESQUELETO_SUPABASE);
    for (const f of readdirSync(PASTA).filter((f) => f.endsWith(".sql") && !PULAR.has(f)).sort()) {
      try {
        await p.exec(readFileSync(join(PASTA, f), "utf8"));
      } catch (e) {
        throw new Error(`Falhou ao aplicar ${f}: ${(e as Error).message}`);
      }
    }
    await p.exec(`insert into public.usuarios_autorizados (email, nome, admin) values ('${ADMIN.email}', 'Bruno', true);
      insert into auth.users (id, email) values ('${ADMIN.sub}', '${ADMIN.email}');`);
    base = await p.dumpDataDir();
    await p.close();
  }
  const db = new PGlite({ loadDataDir: base });
  await comoUsuario(db, ADMIN);
  return db;
}

export const comoUsuario = (db: PGlite, claims: object) =>
  db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify(claims)]);

export async function criarContato(db: PGlite, id: string, nome: string, status: string, extra: { telefone?: string; tipo?: string } = {}) {
  await db.query("insert into public.contatos (id, nome, telefone, tipo, status, ponto_contato) values ($1, $2, $3, $4, $5, 'Rai Firmo')",
    [id, nome, extra.telefone ?? "", extra.tipo ?? "Parceiro", status]);
}
export const mudarStatus = (db: PGlite, id: string, st: string) => db.query("select public.mudar_status($1, $2)", [id, st]);
export const statusDe = async (db: PGlite, id: string) =>
  (await db.query<{ status: string }>("select status from public.contatos where id = $1", [id])).rows[0].status;
