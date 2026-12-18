import { beforeAll, describe, expect, it } from "vitest";
import { comoUsuario, novoBanco } from "./banco-teste";

describe("migração 0026 (CRM novo do Workshop em Collab)", () => {
  beforeAll(async () => { await novoBanco(); }, 120000);
  it("traz as 4 mensagens padrão da planilha, uma padrão em a abordar", async () => {
    const db = await novoBanco();
    const r = await db.query<{ forma: string; etapa: string; padrao: boolean }>("select forma, etapa, padrao from public.collab_mensagens order by ordem");
    expect(r.rows.map((m) => m.forma)).toEqual([
      "Workshop em Collab", "Workshop segmentado (Plano)", "Collab: sigo a conversa que o Raí começou", "Collab: como funciona (continuação da conversa)",
    ]);
    expect(r.rows.filter((m) => m.padrao && m.etapa === "a_abordar")).toHaveLength(1);
  });

  it("grava o histórico ao criar e ao mudar de etapa, com quem mudou", async () => {
    const db = await novoBanco();
    const { rows } = await db.query<{ id: string }>("insert into public.collab_parceiros (nome) values ('Carlos Lima') returning id");
    const id = rows[0].id;
    await db.query("update public.collab_parceiros set etapa = 'abordado' where id = $1", [id]);
    await db.query("update public.collab_parceiros set observacao = 'x' where id = $1", [id]);
    const h = await db.query<{ tipo: string; de: string | null; para: string; usuario_email: string }>(
      "select tipo, de, para, usuario_email from public.collab_historico where parceiro_id = $1 order by id", [id]);
    expect(h.rows).toEqual([
      { tipo: "criado", de: null, para: "a_abordar", usuario_email: "bruno@teste.com" },
      { tipo: "etapa", de: "a_abordar", para: "abordado", usuario_email: "bruno@teste.com" },
    ]);
    const p = await db.query<{ atualizado_por: string }>("select atualizado_por from public.collab_parceiros where id = $1", [id]);
    expect(p.rows[0].atualizado_por).toBe("bruno@teste.com");
  });

  it("aceita a etapa Pediu para colocar para depois (migração 0027)", async () => {
    const db = await novoBanco();
    const { rows } = await db.query<{ id: string }>("insert into public.collab_parceiros (nome) values ('Ana') returning id");
    await db.query("update public.collab_parceiros set etapa = 'depois' where id = $1", [rows[0].id]);
    const r = await db.query<{ etapa: string }>("select etapa from public.collab_parceiros where id = $1", [rows[0].id]);
    expect(r.rows[0].etapa).toBe("depois");
  });

  it("recusa etapa que não existe", async () => {
    const db = await novoBanco();
    await expect(db.query("insert into public.collab_parceiros (nome, etapa) values ('x', 'qualquer')")).rejects.toThrow();
  });

  it("quem não é do time de operação não vê nada", async () => {
    const db = await novoBanco();
    await db.query("insert into public.collab_parceiros (nome) values ('Carlos Lima')");
    await db.exec("grant usage on schema public to authenticated; grant select on public.collab_parceiros to authenticated;");
    await comoUsuario(db, { sub: "00000000-0000-0000-0000-000000000009", email: "fora@teste.com", role: "authenticated" });
    await db.exec("set role authenticated");
    const r = await db.query("select * from public.collab_parceiros");
    expect(r.rows).toHaveLength(0);
  });
});

describe("migração 0028 (meta editável do CRM novo)", () => {
  it("começa com a meta de 3 collabs até 23/12/2026 e guarda quem mudou", async () => {
    const db = await novoBanco();
    const r = await db.query<{ valor: { quantidade: number; ate: string } }>("select valor from public.collab_ajustes where chave = 'meta'");
    expect(r.rows[0].valor).toEqual({ quantidade: 3, ate: "2026-12-23" });
    await db.query("update public.collab_ajustes set valor = '{\"quantidade\": 5, \"ate\": \"2027-01-31\"}' where chave = 'meta'");
    const d = await db.query<{ atualizado_por: string }>("select atualizado_por from public.collab_ajustes where chave = 'meta'");
    expect(d.rows[0].atualizado_por).toBe("bruno@teste.com");
  });
});

describe("migração 0029 (repetir a collab)", () => {
  it("o card da repetição guarda a rodada e aponta para o anterior", async () => {
    const db = await novoBanco();
    const a = await db.query<{ id: string; rodada: number }>("insert into public.collab_parceiros (nome, etapa) values ('Ana', 'concluido') returning id, rodada");
    expect(a.rows[0].rodada).toBe(1);
    const b = await db.query<{ rodada: number; repete_de: string }>(
      "insert into public.collab_parceiros (nome, etapa, rodada, repete_de) values ('Ana', 'reuniao', 2, $1) returning rodada, repete_de", [a.rows[0].id]);
    expect(b.rows[0]).toEqual({ rodada: 2, repete_de: a.rows[0].id });
    await expect(db.query("insert into public.collab_parceiros (nome, rodada) values ('x', 0)")).rejects.toThrow();
  });
});

describe("migração 0031 (parceiro padrão)", () => {
  it("guarda o controle de cada mês, um por parceiro e mês, e some junto com o card", async () => {
    const db = await novoBanco();
    const a = await db.query<{ id: string; padrao_desde: string | null }>("insert into public.collab_parceiros (nome, etapa) values ('Ana', 'concluido') returning id, padrao_desde");
    const id = a.rows[0].id;
    expect(a.rows[0].padrao_desde).toBeNull();
    await db.query("update public.collab_parceiros set padrao_desde = now() where id = $1", [id]);
    await db.query("insert into public.collab_padrao_mes (parceiro_id, mes, oferecido, convidados, vieram) values ($1, '2026-12', true, 8, 5)", [id]);
    const r = await db.query<{ atualizado_por: string; obs: string }>("select atualizado_por, obs from public.collab_padrao_mes where parceiro_id = $1", [id]);
    expect(r.rows[0]).toEqual({ atualizado_por: "bruno@teste.com", obs: "" });
    await expect(db.query("insert into public.collab_padrao_mes (parceiro_id, mes) values ($1, '2026-12')", [id])).rejects.toThrow();
    await expect(db.query("insert into public.collab_padrao_mes (parceiro_id, mes) values ($1, '2026-13')", [id])).rejects.toThrow();
    await expect(db.query("insert into public.collab_padrao_mes (parceiro_id, mes, vieram) values ($1, '2027-01', -1)", [id])).rejects.toThrow();
    await db.query("delete from public.collab_parceiros where id = $1", [id]);
    const sobra = await db.query("select * from public.collab_padrao_mes");
    expect(sobra.rows).toHaveLength(0);
  });
});

describe("migração 0032 (parceiro padrão interno ou externo)", () => {
  it("aceita só interno, externo ou vazio", async () => {
    const db = await novoBanco();
    const a = await db.query<{ id: string; padrao_tipo: string | null }>("insert into public.collab_parceiros (nome, etapa) values ('Ana', 'concluido') returning id, padrao_tipo");
    expect(a.rows[0].padrao_tipo).toBeNull();
    const id = a.rows[0].id;
    await db.query("update public.collab_parceiros set padrao_tipo = 'interno' where id = $1", [id]);
    await db.query("update public.collab_parceiros set padrao_tipo = 'externo' where id = $1", [id]);
    await db.query("update public.collab_parceiros set padrao_tipo = null where id = $1", [id]);
    await expect(db.query("update public.collab_parceiros set padrao_tipo = 'outro' where id = $1", [id])).rejects.toThrow();
  });
});

describe("migração 0033 (cupons do parceiro)", () => {
  it("guarda uma lista de cupons, vazia por padrão", async () => {
    const db = await novoBanco();
    const a = await db.query<{ id: string; cupons: string[] }>("insert into public.collab_parceiros (nome) values ('Ana') returning id, cupons");
    expect(a.rows[0].cupons).toEqual([]);
    const b = await db.query<{ cupons: string[] }>("update public.collab_parceiros set cupons = array['Convidados_Ana','ANA10'] where id = $1 returning cupons", [a.rows[0].id]);
    expect(b.rows[0].cupons).toEqual(["Convidados_Ana", "ANA10"]);
  });
});

describe("migração 0036 (dados das imagens de divulgação)", () => {
  it("copia a hora atual para a hora de início, sem apagar a antiga, e aceita só A ou O no artigo", async () => {
    const db = await novoBanco();
    // Simula um card de antes da 0036: hora só no campo antigo.
    const { rows } = await db.query<{ id: string }>("insert into public.collab_parceiros (nome, hora_collab) values ('Ana', '14h') returning id");
    await db.query("update public.collab_parceiros set hora_inicio = '' where id = $1", [rows[0].id]);
    const sql = (await import("node:fs")).readFileSync(require("node:path").join(__dirname, "../../supabase/migrations/0036_collab_dados_da_divulgacao.sql"), "utf8");
    await db.exec(sql.replace(/create policy[\s\S]*?;\n/g, "")); // rodar de novo não estraga nada (as regras da pasta já existem)
    const r = await db.query<{ hora_collab: string; hora_inicio: string; hora_fim: string; artigo: string; logo_url: string }>(
      "select hora_collab, hora_inicio, hora_fim, artigo, logo_url from public.collab_parceiros where id = $1", [rows[0].id]);
    expect(r.rows[0]).toEqual({ hora_collab: "14h", hora_inicio: "14h", hora_fim: "", artigo: "", logo_url: "" });
    await db.query("update public.collab_parceiros set artigo = 'A' where id = $1", [rows[0].id]);
    await expect(db.query("update public.collab_parceiros set artigo = 'X' where id = $1", [rows[0].id])).rejects.toThrow();
    const b = await db.query<{ public: boolean; allowed_mime_types: string[] }>("select public, allowed_mime_types from storage.buckets where id = 'logos-parceiros'");
    expect(b.rows[0]).toEqual({ public: true, allowed_mime_types: ["image/png", "image/jpeg"] });
  });
});
