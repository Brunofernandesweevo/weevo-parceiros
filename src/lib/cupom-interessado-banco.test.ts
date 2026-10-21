// Testa a migração 0025 (cupom do interessado e cupom do ponto de contato) num Postgres em memória com todas as
// migrações (ver banco-teste.ts).
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { criarContato, novoBanco, statusDe } from "./banco-teste";
import { avisoDoCupomPendente, origemDoCodigo } from "./usos-cupom";
import { faltasDoCadastro, pendencias, type Anfitriao } from "./parceiros";

let db: PGlite;
const linha = async <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0];
const linhas = async <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows;
type Cupom = { codigo: string; anfitriao_id: string | null; contato_id: string | null; desconto: number; max_usos: number | null };
const criar = (contato: string, codigo: string | null = null) =>
  linha<Cupom>("select * from public.criar_cupom_interessado($1, $2, 100, null)", [contato, codigo]);
const ativar = (codigo: string) => linha<{ r: Record<string, unknown> }>("select public.ativar_dono_cupom($1) as r", [codigo]).then((x) => x.r);

beforeEach(async () => {
  db = await novoBanco();
}, 120_000);

describe("cupom do ponto de contato (criar_cupom_ponto)", () => {
  it("admin cria o cupom do Cassio Maia: Convidados_Cassio_Maia, sem limite, e o segundo clique devolve o mesmo", async () => {
    const c1 = await linha<{ codigo: string; max_usos: number | null }>("select * from public.criar_cupom_ponto('Cassio Maia', 100, null)");
    expect(c1).toMatchObject({ codigo: "Convidados_Cassio_Maia", max_usos: null });
    const c2 = await linha<{ codigo: string }>("select * from public.criar_cupom_ponto('Cassio Maia', 100, null)");
    expect(c2.codigo).toBe("Convidados_Cassio_Maia");
    expect(await linhas("select 1 from public.cupons_ponto")).toHaveLength(1);
  });

  it("código já usado por outro cupom: usa o próximo (_2), sem erro", async () => {
    await db.query("insert into public.contatos (id, nome, cupom) values ('x', 'X', 'Convidados_Cassio_Maia')");
    const c = await linha<{ codigo: string }>("select * from public.criar_cupom_ponto('Cassio Maia', 100, null)");
    expect(c.codigo).toBe("Convidados_Cassio_Maia_2");
  });

  it("só Admin e Operação", async () => {
    await db.query("select set_config('request.jwt.claims', '{\"role\":\"authenticated\",\"email\":\"outro@teste.com\"}', false)");
    await expect(db.query("select public.criar_cupom_ponto('Cassio Maia', 100, null)")).rejects.toThrow(/so_operacao/);
  });
});

describe("cupom do interessado em parceria", () => {
  it("cria o cupom no nome do contato sem cadastro de parceiro, e o segundo clique devolve o mesmo", async () => {
    await criarContato(db, "ana", "Ana Paula de Souza Lima", "Interessado em parceria", { telefone: "(84) 99999-0001" });
    const c = await criar("ana");
    expect(c).toMatchObject({ codigo: "Convidados_Ana_Paula", anfitriao_id: null, contato_id: "ana", desconto: 100, max_usos: null });
    expect(await linhas("select 1 from public.anfitrioes")).toHaveLength(0);
    expect((await criar("ana", "Outro_Codigo")).codigo).toBe("Convidados_Ana_Paula");
    expect(await statusDe(db, "ana")).toBe("Interessado em parceria");
  });

  it("mesma validação do código da aba Anfitriões", async () => {
    await criarContato(db, "ana", "Ana Paula", "Interessado em parceria");
    await expect(criar("ana", "Tem Espaco")).rejects.toThrow(/codigo_invalido/);
    await db.query("insert into public.contatos (id, nome, cupom) values ('x', 'X', 'Ja_Existe')");
    await expect(criar("ana", "ja_existe")).rejects.toThrow(/codigo_em_uso/);
  });

  it("contato do time não ganha cupom", async () => {
    await criarContato(db, "ana", "Ana Paula", "Interessado em parceria");
    await db.query("update public.contatos set do_time = true where id = 'ana'");
    await expect(criar("ana")).rejects.toThrow(/contato_do_time/);
  });

  it("quem já tem cadastro de parceiro recebe o cupom de anfitrião de sempre", async () => {
    await criarContato(db, "ana", "Ana Paula", "Interessado em parceria");
    await db.query("insert into public.anfitrioes (contato_id, programa, situacao, base_codigo) values ('ana', 'parceiro', 'candidato', 'AnaPaula')");
    expect(await criar("ana")).toMatchObject({ codigo: "Convidados_Ana_Paula", anfitriao_id: "ana", contato_id: "ana" });
  });

  it("cupom usado: o dono vira parceiro ativo com pendência, o cupom fica dele e a etapa avança (comprou -> Indicado comprou)", async () => {
    await criarContato(db, "ana", "Ana Paula", "Interessado em parceria", { telefone: "(84) 99999-0001" });
    const c = await criar("ana");
    const r = await ativar(c.codigo.toUpperCase());
    expect(r).toMatchObject({ situacao: "ativado", anfitriao_id: "ana", criou: true });
    expect(await linha("select situacao, cadastro_pendente from public.anfitrioes where contato_id = 'ana'")).toEqual({ situacao: "ativo", cadastro_pendente: true });
    expect(await linha("select anfitriao_id, contato_id from public.cupons_anfitriao")).toEqual({ anfitriao_id: "ana", contato_id: "ana" });
    expect(await statusDe(db, "ana")).toBe("Já indicou pessoas");
    // Usar de novo não muda nada.
    expect(await ativar(c.codigo)).toMatchObject({ situacao: "ja_ativo", anfitriao_id: "ana" });

    // O convidado comprou a imersão: a etapa da dona avança, nunca volta.
    await db.query(`insert into public.convidados (anfitriao_id, nome, whatsapp, cupom_usado, etapa) values ('ana', 'Bia', '(84) 98888-0002', $1, 'Inscrito')`, [c.codigo]);
    await db.query("update public.convidados set etapa = 'Comprou a imersão' where anfitriao_id = 'ana'");
    expect(await statusDe(db, "ana")).toBe("Indicado comprou a imersão");
    expect(await ativar(c.codigo)).toMatchObject({ situacao: "ja_ativo" });
    expect(await statusDe(db, "ana")).toBe("Indicado comprou a imersão");
  });

  it("candidato que já tinha cadastro passa a Ativo quando o cupom do card é usado", async () => {
    await criarContato(db, "ana", "Ana Paula", "Interessado em parceria");
    const c = await criar("ana");
    await db.query("insert into public.anfitrioes (contato_id, programa, situacao, base_codigo, motivo_parceria) values ('ana', 'parceiro', 'candidato', 'AnaPaula', 'Indica clientes')");
    expect(await ativar(c.codigo)).toMatchObject({ situacao: "ativado", criou: false });
    expect(await linha("select situacao, cadastro_pendente from public.anfitrioes where contato_id = 'ana'")).toEqual({ situacao: "ativo", cadastro_pendente: true });
  });

  it("dono excluído nunca volta: nada é criado e o uso fica sem dono", async () => {
    await criarContato(db, "ana", "Ana Paula", "Interessado em parceria");
    const c = await criar("ana");
    await db.query("update public.contatos set removido_em = now() where id = 'ana'");
    expect(await ativar(c.codigo)).toEqual({ situacao: "dono_excluido" });
    expect(await linhas("select 1 from public.anfitrioes")).toHaveLength(0);
    expect(await linha("select anfitriao_id from public.cupons_anfitriao")).toEqual({ anfitriao_id: null });
    expect(await linha("select removido_em is not null as removido from public.contatos where id = 'ana'")).toEqual({ removido: true });
  });

  it("dono do time ou numa saída do funil não é mexido", async () => {
    await criarContato(db, "ana", "Ana Paula", "Interessado em parceria");
    await criarContato(db, "rui", "Rui Costa", "Interessado em parceria");
    const ca = await criar("ana");
    const cr = await criar("rui");
    await db.query("update public.contatos set do_time = true where id = 'ana'");
    await db.query("update public.contatos set status = 'Não tem interesse' where id = 'rui'");
    expect(await ativar(ca.codigo)).toEqual({ situacao: "dono_do_time" });
    expect(await ativar(cr.codigo)).toEqual({ situacao: "dono_em_saida" });
    expect(await statusDe(db, "rui")).toBe("Não tem interesse");
  });
});

describe("telas: cupom do card e pendência do cadastro", () => {
  const contato = (id: string, extra: Record<string, unknown> = {}) =>
    ({ id, nome: "Ana Paula", empresa: "", cupom: null, ponto_contato: "Rai Firmo", status: "Interessado em parceria", ...extra });
  const cupom = { codigo: "Convidados_Ana_Paula", anfitriao_id: null, contato_id: "ana", desconto: 100, max_usos: null, stripe_criado_em: null, stripe_erro: null, criado_em: "" };
  const nomeDe = (id: string) => (id === "ana" ? "Ana Paula" : id);

  it("o cupom do card conta como da dona antes do primeiro uso (não vai para Anfitriões não identificados)", () => {
    const origem = origemDoCodigo([contato("ana")], [], [], nomeDe, [], [cupom]);
    expect(origem("CONVIDADOS_ANA_PAULA")).toMatchObject({ tipo: "pacote", quem: "Ana Paula" });
  });

  it("dona excluída: o código fica de fora, com o aviso 'dono excluído'", () => {
    const ex = contato("ana", { removido_em: "2026-10-21" });
    expect(origemDoCodigo([ex], [], [], nomeDe, [], [cupom])("Convidados_Ana_Paula").tipo).toBe("fora");
    expect(avisoDoCupomPendente(cupom, new Map([["ana", ex]]))).toBe("dono excluído");
    expect(avisoDoCupomPendente(cupom, new Map([["ana", contato("ana")]]))).toBeNull();
  });

  it("cadastro criado sozinho aparece nas Pendências como 'completar cadastro do parceiro'", () => {
    const a = { contato_id: "ana", programa: "parceiro", situacao: "ativo", motivo_parceria: "Cadastro automático: o cupom foi usado.", retribuicao: null, cadastro_pendente: true } as unknown as Anfitriao;
    expect(faltasDoCadastro(a)).toEqual(["por que é parceiro", "regra da parceria", "retribuição"]);
    const p = pendencias([a], [], [], [], [], [], nomeDe, "2026-10-21").filter((x) => x.tipo === "Cadastro");
    expect(p).toEqual([expect.objectContaining({ texto: "Completar cadastro do parceiro Ana Paula: falta por que é parceiro, regra da parceria e retribuição" })]);
    expect(faltasDoCadastro({ ...a, cadastro_pendente: false })).toEqual([]);
  });
});

describe("arrastar para \"Anfitrião ativo\" sem cadastro completo (ativar_parceiro)", () => {
  const mover = async (id: string) => {
    await db.query("select public.mudar_status($1, 'Anfitrião ativo')", [id]);
    return linha<{ situacao: string; cadastro_pendente: boolean }>("select * from public.ativar_parceiro($1)", [id]);
  };

  it("sem cadastro: entra na etapa, o parceiro nasce Ativo e com pendência", async () => {
    await criarContato(db, "ana", "Ana Paula", "Interessado em parceria");
    expect(await mover("ana")).toMatchObject({ situacao: "ativo", cadastro_pendente: true });
    expect(await statusDe(db, "ana")).toBe("Anfitrião ativo");
  });

  it("Candidato já cadastrado passa a Ativo; com tudo preenchido, sem pendência", async () => {
    await criarContato(db, "ana", "Ana Paula", "Interessado em parceria");
    await db.query("insert into public.anfitrioes (contato_id, programa, situacao, base_codigo, motivo_parceria, retribuicao) values ('ana', 'parceiro', 'candidato', 'AnaPaula', 'Indica clientes', 'reconhecimento')");
    expect(await mover("ana")).toMatchObject({ situacao: "ativo", cadastro_pendente: false });
    expect(await statusDe(db, "ana")).toBe("Anfitrião ativo");
  });
});
