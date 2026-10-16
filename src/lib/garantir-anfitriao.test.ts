// Testa a migração 0017 (garantir anfitrião) num Postgres em memória com todas as migrações (ver banco-teste.ts).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { comoUsuario as comoUsuarioEm, criarContato, mudarStatus, novoBanco, statusDe as statusEm } from "./banco-teste";

let db: PGlite;
const comoUsuario = (claims: object) => comoUsuarioEm(db, claims);
const contato = (id: string, nome: string, status: string, extra: { telefone?: string; tipo?: string } = {}) => criarContato(db, id, nome, status, extra);
const mudar = (id: string, st: string) => mudarStatus(db, id, st);
const statusDe = (id: string) => statusEm(db, id);
const anfitrioes = async (id?: string) =>
  (await db.query<{ contato_id: string; base_codigo: string; situacao: string; programa: string; periodicidade: string }>(
    `select * from public.anfitrioes ${id ? "where contato_id = $1" : ""} order by contato_id`, id ? [id] : [])).rows;
const codigos = async (id: string) =>
  (await db.query<{ codigo: string }>("select codigo from public.codigos where anfitriao_id = $1 order by numero", [id])).rows.map((r) => r.codigo);

beforeEach(async () => {
  db = await novoBanco();
}, 120_000);

describe("garantir anfitrião (migração 0017)", () => {
  it("de 'Foi ao workshop' direto para 'Já indicou pessoas' cria o anfitrião Ativo e os cupons dele", async () => {
    await contato("ricardo-sousa-4707", "Ricardo Sousa", "Foi ao workshop", { telefone: "(84) 99418-4707" });
    await mudar("ricardo-sousa-4707", "Já indicou pessoas");

    const [a] = await anfitrioes("ricardo-sousa-4707");
    expect(a).toMatchObject({ base_codigo: "RicardoSousa", situacao: "ativo", programa: "parceiro", periodicidade: "mensal" });
    expect(await codigos("ricardo-sousa-4707")).toEqual([1, 2, 3, 4, 5].map((n) => `Convidados_RicardoSousa_0${n}`));
    // A etapa escolhida fica (o cadastro não puxa o card de volta para "Anfitrião ativo").
    expect(await statusDe("ricardo-sousa-4707")).toBe("Já indicou pessoas");
  });

  it("mover duas vezes não duplica anfitrião nem cupom", async () => {
    await contato("c1", "Ana Lima", "Foi ao workshop");
    await mudar("c1", "Já indicou pessoas");
    await mudar("c1", "Indicado comprou a imersão");
    await mudar("c1", "Já indicou pessoas");
    await db.query("select public.garantir_anfitriao('c1')");

    expect(await anfitrioes()).toHaveLength(1);
    expect(await codigos("c1")).toHaveLength(5);
  });

  it("vale também para quem muda a etapa direto no banco (rotas do servidor, importação)", async () => {
    await comoUsuario({ role: "service_role" });
    await contato("c2", "Bia Souza", "Foi ao workshop");
    await db.query("update public.contatos set status = 'Indicado comprou a imersão' where id = 'c2'");
    expect(await anfitrioes("c2")).toHaveLength(1);
  });

  it("'Anfitrião ativo' não é mais recusado: o cadastro nasce na hora", async () => {
    await contato("c3", "Caio Prado", "Interessado em parceria");
    await mudar("c3", "Anfitrião ativo");
    expect(await anfitrioes("c3")).toHaveLength(1);
    expect(await statusDe("c3")).toBe("Anfitrião ativo");
  });

  it("perfil Cliente vira 'cliente que indica', com pacote único", async () => {
    await contato("c4", "Duda Reis", "Foi ao workshop", { tipo: "Cliente" });
    await mudar("c4", "Já indicou pessoas");
    expect((await anfitrioes("c4"))[0]).toMatchObject({ programa: "cliente", periodicidade: "unica" });
    expect(await codigos("c4")).toEqual(["Convidados_DudaReis_01", "Convidados_DudaReis_02", "Convidados_DudaReis_03"]);
  });

  it("mesmo WhatsApp (8 últimos dígitos) de quem já é anfitrião não cria outro", async () => {
    await contato("c5", "Edu Maia", "Foi ao workshop", { telefone: "(84) 99999-1234" });
    await mudar("c5", "Já indicou pessoas");
    await contato("c5-dup", "Eduardo Maia", "Foi ao workshop", { telefone: "+55 84 9 9999-1234" });
    await mudar("c5-dup", "Já indicou pessoas");
    expect((await anfitrioes()).map((a) => a.contato_id)).toEqual(["c5"]);
  });

  it("nome no código repetido ganha número, sem acento", async () => {
    await contato("c6", "João Gonçalves", "Foi ao workshop");
    await contato("c7", "Joao Goncalves", "Foi ao workshop");
    await mudar("c6", "Já indicou pessoas");
    await mudar("c7", "Já indicou pessoas");
    expect((await anfitrioes()).map((a) => a.base_codigo)).toEqual(["JoaoGoncalves", "JoaoGoncalves2"]);
  });

  it("não mexe em anfitrião nem em cupom que já existem", async () => {
    await contato("c8", "Fabi Rocha", "Interessado em parceria");
    // Num comando só, como o cadastro antigo deixaria: anfitrião ativo já com um cupom.
    await db.query(`with a as (insert into public.anfitrioes (contato_id, programa, situacao, base_codigo) values ('c8', 'parceiro', 'ativo', 'FabiR') returning contato_id)
      insert into public.codigos (codigo, anfitriao_id, numero, desconto) select 'Convidados_FabiR_01', contato_id, 1, 100 from a`);
    await mudar("c8", "Já indicou pessoas");
    expect((await anfitrioes("c8"))[0].base_codigo).toBe("FabiR");
    expect(await codigos("c8")).toEqual(["Convidados_FabiR_01"]);
  });

  it("etapas antes de 'Anfitrião ativo' e saídas do funil não criam anfitrião", async () => {
    await contato("c9", "Gil Neto", "Foi ao workshop");
    await mudar("c9", "Interessado em parceria");
    await mudar("c9", "Não tem interesse");
    expect(await anfitrioes()).toHaveLength(0);
  });

  it("nunca volta a etapa do contato", async () => {
    await contato("c10", "Hugo Dias", "Foi ao workshop");
    await mudar("c10", "Indicado comprou a imersão");
    expect(await statusDe("c10")).toBe("Indicado comprou a imersão");
  });
});

describe("backfill de quem já estava em etapa de anfitrião (supabase/backfill/0017)", () => {
  const sql = readFileSync(join(__dirname, "../../supabase/backfill/0017_anfitrioes_existentes.sql"), "utf8");
  const simulacao = sql.slice(sql.indexOf("select c.id"), sql.indexOf(";", sql.indexOf("select c.id")) + 1);
  const p2 = sql.slice(sql.indexOf("-- PARTE 2"), sql.indexOf("-- PARA DESFAZER"));
  // Parte 2 está comentada no arquivo (só roda depois do ok): tira o "-- " das linhas.
  const aplicar = p2.split(/\r?\n/).filter((l) => l.startsWith("-- ") && !l.startsWith("-- PARTE")).map((l) => l.slice(3)).join("\n");

  beforeEach(async () => {
    // Estado de antes da regra: contatos já em etapa de anfitrião sem cadastro.
    await db.exec("alter table public.contatos disable trigger garantir_anfitriao");
    await contato("ricardo-sousa-4707", "Ricardo Sousa", "Já indicou pessoas", { telefone: "(84) 99418-4707" });
    await contato("faltou", "Fulano Faltou", "Faltou ao workshop");
    await contato("veio", "Ciclano Veio", "Foi ao workshop");
    await db.exec("alter table public.contatos enable trigger garantir_anfitriao");
  });

  it("a simulação só lista e não cria nada", async () => {
    const { rows } = await db.query<{ id: string; nome_no_codigo: string; cupons_previstos: string }>(simulacao);
    expect(rows).toEqual([expect.objectContaining({ id: "ricardo-sousa-4707", nome_no_codigo: "RicardoSousa", cupons_previstos: "Convidados_RicardoSousa_01 ... _05" })]);
    expect(await anfitrioes()).toHaveLength(0);
  });

  it("aplicar cria anfitrião e cupons, não muda etapa e rodar de novo não duplica", async () => {
    expect((await db.query(aplicar)).rows).toHaveLength(1);
    expect(await codigos("ricardo-sousa-4707")).toHaveLength(5);
    expect(await statusDe("ricardo-sousa-4707")).toBe("Já indicou pessoas");
    expect((await db.query(aplicar)).rows).toHaveLength(0);
    expect((await db.query(simulacao)).rows).toHaveLength(0);
    expect((await anfitrioes()).map((a) => a.contato_id)).toEqual(["ricardo-sousa-4707"]);
  });
});
