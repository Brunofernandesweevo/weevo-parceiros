import { describe, expect, it } from "vitest";
import {
  Anfitriao, Codigo, Comissao, Convidado, Edicao, demonstrativo, farol, gatilhoComparecimento, icpPontos, indicadores,
  kitDoMes, listaD2, pendencias, ranking, relatorioD1, sugerirBase, toqueConvidado, vagasSocio, diasEntre, somarDias,
} from "./parceiros";

const anf = (p: Partial<Anfitriao>): Anfitriao => ({
  contato_id: "a1", programa: "parceiro", situacao: "ativo", base_codigo: "Scopo", motivacao: null, retribuicao: "comissao",
  onda: "1", icp_relacao: true, icp_carteira: true, icp_ganha_ia: true, icp_nao_vende_ia: true, icp_viu_workshop: false,
  treino_em: "2026-09-28", nomes_treino: "", responsavel: "", acordos: "", notas: "", ...p,
});
const conv = (p: Partial<Convidado>): Convidado => ({
  id: Math.random().toString(36), anfitriao_id: "a1", codigo: null, edicao_id: 1, nome: "Fulano Silva", whatsapp: "", email: "",
  empresa: "", cargo: "", funcionarios: "", dono: true, etapa: "Inscrito", inscrito_em: "2026-10-01", confirmado_em: null,
  toque_d5_em: null, toque_d3_em: null, toque_d2_em: null, ligacao_d1_em: null, toque_d0_em: null, closer_em: null,
  nps: null, comprou_em: null, valor_imersao: null, observacoes: "", ...p,
});
const cod = (p: Partial<Codigo>): Codigo => ({
  codigo: "Convidados_Scopo_01", anfitriao_id: "a1", numero: 1, mes: "2026-10-01", desconto: 100, situacao: "livre",
  stripe_criado_em: null, stripe_desativado_em: null, stripe_erro: null, ...p,
});
const ed = (p: Partial<Edicao>): Edicao => ({ id: 1, data: "2026-10-07", horario: "16h", local: "Weevo", capacidade: 40, observacoes: "", ...p });

describe("datas", () => {
  it("conta dias e soma", () => {
    expect(diasEntre("2026-10-02", "2026-10-07")).toBe(5);
    expect(somarDias("2026-10-07", -2)).toBe("2026-10-05");
  });
});

describe("anfitrião", () => {
  it("ICP conta os critérios marcados", () => expect(icpPontos(anf({}))).toBe(4));
  it("sugere a base do código pela empresa, sem repetir", () => {
    expect(sugerirBase("Thereza Lucena", "Grupo Scopo", new Set())).toBe("Scopo");
    expect(sugerirBase("Thereza Lucena", "Grupo Scopo", new Set(["scopo"]))).toBe("Scopo2");
    expect(sugerirBase("Arnaud Silva", "", new Set())).toBe("ArnaudS");
  });
  it("vaga do sócio: 1 a cada 3 donos presentes", () => {
    const l = [1, 2, 3, 4].map(() => conv({ etapa: "Presente", dono: true }));
    expect(vagasSocio(anf({}), l)).toBe(1);
    expect(vagasSocio(anf({}), l.slice(0, 2))).toBe(0);
  });
  it("farol", () => {
    const e = [ed({ data: "2026-09-20" })];
    expect(farol(anf({ situacao: "pausado" }), [], [], e, "2026-10-02")).toBe("cinza");
    expect(farol(anf({}), [conv({ etapa: "Presente" })], [], e, "2026-10-02")).toBe("verde");
    expect(farol(anf({}), [], [cod({ situacao: "enviado" })], e, "2026-10-02")).toBe("ambar");
    expect(farol(anf({}), [], [cod({})], e, "2026-10-02")).toBe("vermelho");
  });
});

describe("indicadores", () => {
  const e = [ed({ id: 1, data: "2026-09-20" }), ed({ id: 2, data: "2026-10-30" })];
  const lista = [
    conv({ etapa: "Presente", confirmado_em: "x", nps: 10, dono: true }),
    conv({ etapa: "Comprou a imersão", confirmado_em: "x", nps: 9, dono: true }),
    conv({ etapa: "Ausente", confirmado_em: "x" }),
    conv({ etapa: "Inscrito", edicao_id: 2 }),
  ];
  const ind = Object.fromEntries(indicadores([anf({})], lista, e, "2026-10-02").map((i) => [i.chave, i]));
  it("comparecimento só conta edições realizadas", () => expect(ind.comparecimento.valor).toBeCloseTo(2 / 3));
  it("fechamento quente = compras ÷ presentes", () => expect(ind.fechamento.valor).toBe(0.5));
  it("CONFIRMADO = confirmados ÷ inscritos", () => expect(ind.confirmado.valor).toBe(0.75));
  it("NPS = promotores menos detratores", () => expect(ind.nps.valor).toBe(100));
  it("ativação = treinados com presente em 90 dias", () => expect(ind.ativacao.valor).toBe(1));
  it("sem dados fica neutro", () => expect(ind.formulario.ok).toBeNull());
  it("gatilho: 2 edições seguidas abaixo de 70%", () => {
    const eds = [ed({ id: 1, data: "2026-09-10" }), ed({ id: 2, data: "2026-09-20" })];
    const ruim = [conv({ edicao_id: 1, etapa: "Ausente" }), conv({ edicao_id: 2, etapa: "Ausente" }), conv({ edicao_id: 2, etapa: "Presente" })];
    expect(gatilhoComparecimento(ruim, eds, "2026-10-02")).toBe(true);
    expect(gatilhoComparecimento([...ruim, conv({ edicao_id: 1, etapa: "Presente" }), conv({ edicao_id: 1, etapa: "Presente" }), conv({ edicao_id: 1, etapa: "Presente" })], eds, "2026-10-02")).toBe(false);
  });
  it("ranking por presentes", () => {
    const r = ranking([anf({}), anf({ contato_id: "a2" })], [...lista, conv({ anfitriao_id: "a2", etapa: "Inscrito" })]);
    expect(r.map((x) => [x.anfitriao.contato_id, x.presentes])).toEqual([["a1", 2], ["a2", 0]]);
  });
});

describe("pendências", () => {
  const nome = (id: string) => (id === "a1" ? "Thereza" : id);
  it("gera códigos do mês e cobra lembrete único depois do dia 3", () => {
    expect(pendencias([anf({})], [], [], [], [], [], nome, "2026-10-02").map((p) => p.texto)).toContain("Gerar os códigos de outubro de Thereza");
    const p = pendencias([anf({})], [], [], [cod({ stripe_criado_em: "x" })], [], [], nome, "2026-10-04");
    expect(p[0]).toMatchObject({ tipo: "Lembrete", quando: "atrasada" });
  });
  it("régua: D-2 cobra toques atrasados e a lista do anfitrião", () => {
    const p = pendencias([anf({})], [conv({ dono: true, confirmado_em: "x" })], [ed({})], [], [], [], nome, "2026-10-05");
    const textos = p.map((x) => x.texto);
    expect(textos).toContain("Toque D-5 (aquecimento): Fulano Silva (07/10)");
    expect(textos).toContain("Toque D-2 (logística): Fulano Silva (07/10)");
    expect(textos).not.toContain("Ligação D-1: Fulano Silva (07/10)");
    expect(textos).toContain("Mandar a lista D-2 para Thereza (07/10, até 12h)");
  });
  it("depois da edição: check-in, relatório e closer", () => {
    const p = pendencias([anf({})], [conv({ etapa: "Confirmado" }), conv({ nome: "Bia", etapa: "Presente" })], [ed({})], [], [], [], nome, "2026-10-09");
    const textos = p.map((x) => x.texto);
    expect(textos).toContain("Marcar presença de Fulano Silva (07/10)");
    expect(textos).toContain("Mandar o relatório D+1 para Thereza (07/10)");
    expect(textos).toContain("Closer: ligar para Bia (presente em 07/10)");
  });
  it("cargo não conferido e comissões", () => {
    const com: Comissao[] = [{ id: 1, convidado_id: "c", anfitriao_id: "a1", base: 3997, percentual: 20, valor: 799, competencia: "2026-09-01", status: "aprovada", aprovada_em: null, paga_em: null, observacao: "" }];
    const p = pendencias([], [conv({ dono: null, cargo: "Gerente" })], [], [], [], com, nome, "2026-10-11");
    expect(p.map((x) => x.texto)).toContain("Conferir se Fulano Silva é dono ou sócio (cargo: Gerente)");
    expect(p.find((x) => x.tipo === "Comissão")).toMatchObject({ quando: "atrasada" });
  });
});

describe("textos prontos", () => {
  const regras = (t: string) => {
    expect(t).not.toMatch(/—/);
    expect(t).not.toMatch(/gratuit/i);
    expect(t).not.toMatch(/\p{Extended_Pictographic}/u);
  };
  it("kit do parceiro lista os códigos e traz a mensagem ao cliente", () => {
    const t = kitDoMes("Thereza Lucena", anf({}), [cod({}), cod({ codigo: "Convidados_Scopo_02" })], ed({}), "2026-10-02");
    expect(t).toContain("Oi, Thereza! Seus convites de outubro chegaram.");
    expect(t).toContain("1. *Convidados_Scopo_01*");
    expect(t).toContain("dia 07/10");
    expect(t).toContain("Lembrei de você porque [motivo].");
    regras(t);
  });
  it("kit do cliente fala em 50% e não pede indicação", () => {
    const t = kitDoMes("Ana Lima", anf({ programa: "cliente" }), [cod({ codigo: "Amigos_Ana_01", desconto: 50 })], ed({}), "2026-10-02");
    expect(t).toContain("50% de desconto");
    expect(t).not.toMatch(/indique|indicar/i);
    regras(t);
  });
  it("lista D-2, relatório D+1, demonstrativo e toques", () => {
    const e = ed({});
    regras(listaD2("Thereza", e, [conv({ empresa: "Loja X" })]));
    const rel = relatorioD1("Thereza", e, [conv({ etapa: "Presente", nps: 10 }), conv({ nome: "Bia", etapa: "Ausente" })], 2);
    expect(rel).toContain("Fulano Silva, nota 10");
    expect(rel).toContain("*Não puderam ir:*\nBia");
    expect(rel).toContain("Você ainda tem 2 convite(s) este mês.");
    const dem = demonstrativo("Thereza", "2026-10-01", [{ convidado: "Fulano", valor: 799, data: "2026-10-20" }]);
    expect(dem).toContain("*Total:* R$");
    expect(dem).toContain("799");
    for (const t of ["d5", "d3", "d2", "d0", "ausente"] as const) regras(toqueConvidado(t, conv({}), e, "Scopo", 31));
    expect(toqueConvidado("d3", conv({}), e, "Scopo", 31)).toContain("31 dos 40 lugares");
  });
});
