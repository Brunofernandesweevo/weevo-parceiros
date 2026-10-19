// Turmas editadas por quem usa o CRM (papel "authenticated" do Supabase, não o dono do banco). Migração 0023.
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { criarContato, novoBanco } from "./banco-teste";

let db: PGlite;
beforeEach(async () => {
  db = await novoBanco();
  await db.exec(`grant usage on schema public to authenticated;
    grant select, insert, update, delete on all tables in schema public to authenticated;
    grant usage on all sequences in schema public to authenticated;`);
}, 120_000);

const comoCrm = async <T>(f: () => Promise<T>) => {
  await db.exec("set role authenticated");
  try { return await f(); } finally { await db.exec("reset role"); }
};

describe("turmas pelo CRM (migração 0023)", () => {
  it("admin muda o horário e cria turma", async () => {
    await comoCrm(() => db.query("update public.edicoes set inicio = '10:00' where data = '2026-10-24'"));
    await comoCrm(() => db.query("insert into public.edicoes (data, inicio) values ('2026-10-30', '14:00')"));
    const { rows } = await db.query<{ horario: string }>("select horario from public.edicoes where data in ('2026-10-24', '2026-10-30') order by data");
    expect(rows.map((r) => r.horario)).toEqual(["10h", "14h"]);
  });

  it("admin remove turma sem ninguém; a marca de lista D-2 vai junto", async () => {
    await criarContato(db, "a1", "Ana Lima", "Foi ao workshop");
    await db.query("insert into public.anfitrioes (contato_id, programa, situacao, base_codigo) values ('a1', 'parceiro', 'ativo', 'AnaL')");
    const { rows: [e] } = await db.query<{ id: number }>("select id from public.edicoes where data = '2026-10-24'");
    await db.query("insert into public.edicao_anfitriao (edicao_id, anfitriao_id, lista_d2_em) values ($1, 'a1', now())", [e.id]);
    await comoCrm(() => db.query("delete from public.edicoes where id = $1", [e.id]));
    expect((await db.query("select 1 from public.edicoes where id = $1", [e.id])).rows).toHaveLength(0);
  });

  it("quem não é admin nem operação não remove", async () => {
    await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ email: "outro@teste.com", role: "authenticated" })]);
    await comoCrm(() => db.query("delete from public.edicoes"));
    expect((await db.query("select 1 from public.edicoes")).rows).toHaveLength(2);
  });
});
