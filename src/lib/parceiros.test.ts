import { describe, expect, it } from "vitest";
import {
  Anfitriao, Codigo, Comissao, Convidado, Edicao, demonstrativo, farol, gatilhoComparecimento, icpPontos, indicadores,
  kitDoMes, listaD2, pendencias, ranking, relatorioD1, sugerirBase, toqueConvidado, vagasSocio, diasEntre, somarDias, agradecimentoAnfitriao, linhasPontos, ultimoPresente, codigoParecido, verificarConsistencia, anfitrioesDaLista, agradecimentoPendente, type CupomPonto, type UsoPonto,
} from "./parceiros";

const anf = (p: Partial<Anfitriao>): Anfitriao => ({
  contato_id: "a1", programa: "parceiro", situacao: "ativo", base_codigo: "Scopo", motivacao: null, retribuicao: "comissao",
  onda: "1", icp_relacao: true, icp_carteira: true, icp_ganha_ia: true, icp_nao_vende_ia: true, icp_viu_workshop: false,
  treino_em: "2026-09-28", nomes_treino: "", responsavel: "", acordos: "", notas: "",
  periodicidade: "mensal", quantidade: 5, desconto: 100, desconto_extra: 50, usos_por_codigo: 1, motivo_parceria: "", ...p,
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

describe("regra e catálogo", () => {
  it("regra padrão de cada programa", async () => {
    const { regraPadrao, descRegra } = await import("./parceiros");
    expect(regraPadrao("parceiro")).toMatchObject({ periodicidade: "mensal", quantidade: 5, desconto: 100, desconto_extra: 50 });
    expect(regraPadrao("cliente")).toMatchObject({ periodicidade: "unica", quantidade: 3, desconto: 50 });
    expect(descRegra({ ...anf({}) })).toBe("5 por mês com 100%; passou disso, 50%");
  });
  it("catálogo junta os 3 tipos e mostra a situação na landing page", async () => {
    const { catalogoCupons, rotuloNaLP } = await import("./parceiros");
    const l = catalogoCupons(
      [{ id: "c1", nome: "Ana", empresa: "", cupom: "Convidado_Ana", cupom_criado_em: null, status: "A contatar" }, { id: "c2", nome: "Sem", empresa: "", cupom: null, status: "A contatar" }],
      [cod({ stripe_criado_em: "x" }), cod({ codigo: "Convidados_Scopo_06", situacao: "expirado", extra: true, desconto: 50 })],
      [{ codigo: "Cortesia_Joao", nome: "João", empresa: "", whatsapp: "", tipo_desconto: "valor", valor: 300, max_usos: null, expira_em: null, codigo_livre: false, motivo: "", stripe_criado_em: null, stripe_erro: "x", criado_em: "" }],
      () => "Scopo",
    );
    expect(l.map((x) => [x.tipo, x.lp])).toEqual([["convite_parceiro", "pendente"], ["pacote", "criado"], ["pacote", "expirado"], ["cortesia", "erro"]]);
    expect(l[2].desconto).toBe("50% (extra)");
    expect(l[3].desconto).toBe("R$ 300");
    expect(rotuloNaLP("cortesia", "João")).toBe("Cortesia Weevo · João");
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
    expect(t).toContain("consigo códigos com 50% de desconto");
    expect(t).toContain("um dos 2 convites");
    regras(t);
  });
  it("kit do cliente fala em 50% e não pede indicação", () => {
    const t = kitDoMes("Ana Lima", anf({ programa: "cliente", desconto: 50, periodicidade: "unica", quantidade: 3 }), [cod({ codigo: "Convidados_Ana_01", desconto: 50 })], ed({}), "2026-10-02");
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

describe("agradecimento ao anfitrião", () => {
  const ed: Edicao = { id: 1, data: "2026-10-14", horario: "16h", local: "Natal", capacidade: 40, observacoes: "" };
  it("conta os convidados que foram, a nota média e os códigos livres", () => {
    const cv = [
      conv({ id: "c1", nome: "Ana Lima", empresa: "Loja A", etapa: "Presente", nps: 10 }),
      conv({ id: "c2", nome: "Bia", etapa: "Comprou a imersão", nps: 9 }),
      conv({ id: "c3", nome: "Caio", etapa: "Ausente" }),
      conv({ id: "c4", nome: "Duda", anfitriao_id: "a2", etapa: "Presente" }),
    ];
    const m = agradecimentoAnfitriao("Marcos Pereira", cv[0], cv, ed, 2);
    expect(m.startsWith("Oi, Marcos! Passando para agradecer: Ana, da Loja A, esteve no nosso workshop")).toBe(true);
    expect(m).toContain("do dia 14/10");
    expect(m).toContain("já são 2 convidados seus que vieram ao workshop (Bia também foi)");
    expect(m).toContain("nota média 9,5 de 10");
    expect(m).toContain("Você ainda tem 2 códigos disponíveis para convidar. Assim que tivermos mais cupons disponíveis, te enviamos.");
    expect(m).not.toContain("—");
  });

  it("primeiro convidado: sem total e sem códigos livres", () => {
    const c = conv({ id: "c1", nome: "Ana", etapa: "Presente" });
    const m = agradecimentoAnfitriao("Marcos", c, [c], undefined, 0);
    expect(m).not.toContain("já são");
    expect(m).not.toContain("Você ainda tem");
  });
});

describe("aba Parceiros: pontos de contato", () => {
  const ct = (id: string, ponto: string, status: string, cupom: string | null = null, extra = {}) =>
    ({ id, nome: `Pessoa ${id}`, empresa: "", telefone: "", status, ponto_contato: ponto, cupom, status_atualizado_em: "2026-09-01T10:00:00Z", removido_em: null, ...extra });
  const cp = (codigo: string, ponto: string, numero: number, contato_id: string | null = null): CupomPonto =>
    ({ codigo, ponto_contato: ponto, numero, desconto: 100, max_usos: 1, contato_id, usado_em: null, stripe_criado_em: null, stripe_erro: null, criado_em: "" });

  it("o ponto de contato que levou alguém ao workshop mais recente fica no topo", () => {
    const contatos = [
      ct("a", "Igor", "Foi ao workshop", "Convidado_A"),
      ct("b", "Raí", "Foi ao workshop", "Convidado_B"),
      ct("c", "Raí", "A contatar"),
    ];
    const turma = new Map([["convidado_a", "2026-08-15"], ["convidado_b", "2026-10-07"]]);
    const l = linhasPontos(contatos, [], ["Pedro"], turma, new Map());
    expect(l.map((x) => x.ponto)).toEqual(["Raí", "Igor", "Pedro"]);
    expect(l[0].ultimo).toBe("2026-10-07");
    expect(l[0].convidados.map((c) => c.id)).toEqual(["b"]); // "A contatar" sem cupom não é convidado
  });

  it("conta quem usou o cupom e quem foi; sem turma, usa a data do histórico", () => {
    const contatos = [ct("a", "Igor", "Foi ao workshop", "Convidado_A"), ct("b", "Igor", "Se inscreveu no workshop", "Convidado_B"), ct("c", "Igor", "Aceitou o convite")];
    const [l] = linhasPontos(contatos, [], [], new Map(), new Map([["a", "2026-09-20T12:00:00Z"]]));
    expect(l.inscritos).toBe(2);
    expect(l.foram).toBe(1);
    expect(l.ultimo).toBe("2026-09-20");
  });

  it("quem usou cupom numerado do ponto entra como convidado dele, mesmo sendo de outra carteira", () => {
    const contatos = [ct("x", "Emerson", "Se inscreveu no workshop")];
    const l = linhasPontos(contatos, [cp("Convidados_Igor_Freire_01", "Igor Freire", 1, "x"), cp("Convidados_Igor_Freire_02", "Igor Freire", 2)], [], new Map(), new Map());
    const igor = l.find((x) => x.ponto === "Igor Freire")!;
    expect(igor.convidados.map((c) => c.cupom)).toEqual(["Convidados_Igor_Freire_01"]);
    expect(igor.cupons).toHaveLength(2);
    expect(l.find((x) => x.ponto === "Emerson")!.convidados[0].cupom).toBe("Convidados_Igor_Freire_01");
  });

  it("anfitrião: data do último convidado presente", () => {
    const ed = [{ id: 1, data: "2026-09-10" }, { id: 2, data: "2026-10-07" }] as Edicao[];
    const cv = [{ anfitriao_id: "t", etapa: "Presente", edicao_id: 1 }, { anfitriao_id: "t", etapa: "Ausente", edicao_id: 2 }] as Convidado[];
    expect(ultimoPresente("t", cv, ed)).toBe("2026-09-10");
    expect(ultimoPresente("z", cv, ed)).toBeNull();
  });

  it("anfitrião: agradecimento semanal (linha amarela)", () => {
    const ed = [{ id: 1, data: "2026-09-10" }, { id: 2, data: "2026-10-14" }, { id: 3, data: "2026-10-21" }] as Edicao[];
    const cv = [
      { id: "v1", anfitriao_id: "t", etapa: "Presente", edicao_id: 1 },
      { id: "v2", anfitriao_id: "t", etapa: "Presente", edicao_id: 2 },
      { id: "v3", anfitriao_id: "t", etapa: "Ausente", edicao_id: 2 },
      { id: "v4", anfitriao_id: "t", etapa: "Inscrito", edicao_id: 3 },
    ] as Convidado[];
    // Nunca agradecido: só conta quem foi na última semana.
    const nunca = agradecimentoPendente({ contato_id: "t", agradecido_em: null }, cv, ed, "2026-10-16");
    expect(nunca.pendente).toBe(true);
    expect(nunca.novos.map((c) => c.id)).toEqual(["v2"]);
    // Agradecido hoje: some do amarelo.
    expect(agradecimentoPendente({ contato_id: "t", agradecido_em: "2026-10-16" }, cv, ed, "2026-10-16").pendente).toBe(false);
    // Outro convidado foi 5 dias depois: só volta a ficar amarelo quando completar 7 dias do agradecimento.
    const cv2 = [...cv, { id: "v5", anfitriao_id: "t", etapa: "Comprou a imersão", edicao_id: 3 } as Convidado];
    expect(agradecimentoPendente({ contato_id: "t", agradecido_em: "2026-10-16" }, cv2, ed, "2026-10-21").pendente).toBe(false);
    const depois = agradecimentoPendente({ contato_id: "t", agradecido_em: "2026-10-16" }, cv2, ed, "2026-10-23");
    expect(depois.pendente).toBe(true);
    expect(depois.novos.map((c) => c.id)).toEqual(["v5"]);
    expect(depois.proximo).toBe("2026-10-23");
    // 7 dias depois sem convidado novo: não fica amarelo.
    expect(agradecimentoPendente({ contato_id: "t", agradecido_em: "2026-10-16" }, cv, ed, "2026-10-30").pendente).toBe(false);
  });
});

describe("aba Parceiros: cupom único do ponto de contato", () => {
  const ct = (id: string, ponto: string, status: string, telefone = "") =>
    ({ id, nome: `Pessoa ${id}`, empresa: "", telefone, status, ponto_contato: ponto, cupom: null, status_atualizado_em: null, removido_em: null });
  const cupom: CupomPonto = { codigo: "Convidados_Rai_Firmo", ponto_contato: "Rai Firmo", numero: 3, desconto: 100, max_usos: null, contato_id: null, usado_em: null, stripe_criado_em: null, stripe_erro: null, criado_em: "" };
  const uso = (chave: string, codigo: string, turma: string, whatsapp = ""): UsoPonto =>
    ({ chave, codigo, nome: `Usou ${chave}`, empresa: "", whatsapp, situacao: "Pago", turma, usado_em: "2026-10-01T10:00:00Z" });

  it("várias pessoas no mesmo cupom, cada uma com a data dela; quem já está na base é achado pelo telefone", () => {
    const contatos = [ct("a", "Emerson", "Foi ao workshop", "(84) 99999-1111")];
    const usos = [uso("1", "CONVIDADOS_RAI_FIRMO", "07/10", "84999991111"), uso("2", "convidados_rai_firmo", "2026-10-21")];
    const rai = linhasPontos(contatos, [cupom], [], new Map(), new Map(), usos).find((l) => l.ponto === "Rai Firmo")!;
    expect(rai.usosCupom).toBe(2);
    expect(rai.convidados.map((c) => [c.id, c.data])).toEqual([["a", "2026-10-07"], ["uso:2", "2026-10-21"]]);
    expect(rai.convidados.every((c) => !c.alerta)).toBe(true);
  });

  it("código parecido com o nome entra com alerta; código com dono no sistema não", () => {
    const usos = [uso("1", "Convidados_Rai_Firmo_01", "07/10"), uso("2", "RAIFIRMO", "08/10"), uso("3", "Convidado_Rai_Firmo_Silva", "09/10")];
    const rai = linhasPontos([], [cupom], [], new Map(), new Map(), usos, new Set(["convidado_rai_firmo_silva"])).find((l) => l.ponto === "Rai Firmo")!;
    expect(rai.convidados.map((c) => c.cupom)).toEqual(["RAIFIRMO", "Convidados_Rai_Firmo_01"]);
    expect(rai.convidados[0].alerta).toContain("diferente do cupom Convidados_Rai_Firmo");
    expect(codigoParecido("Convidados_Alvaro_02", "Álvaro")).toBe(true);
    expect(codigoParecido("Convidados_Ana_02", "Ana")).toBe(false); // nome curto demais para comparar
  });

  it("filtro de período conta só quem tem data dentro dele e esconde quem ficou sem ninguém", () => {
    const usos = [uso("1", "Convidados_Rai_Firmo", "2026-09-10"), uso("2", "Convidados_Rai_Firmo", "2026-10-07")];
    const l = linhasPontos([ct("x", "Igor", "Aceitou o convite")], [cupom], ["Pedro"], new Map(), new Map(), usos, new Set(), { de: "2026-10-01", ate: "2026-10-31" });
    expect(l.map((x) => x.ponto)).toEqual(["Rai Firmo"]);
    expect(l[0].convidados).toHaveLength(1);
    expect(l[0].usosCupom).toBe(1);
  });
});

describe("consistência dos anfitriões", () => {
  const ct = (id: string, status: string, removido_em: string | null = null) => ({ id, nome: id, status, removido_em });
  it("lista quem está em etapa de anfitrião sem cadastro, anfitrião ativo sem cupom e quem indicou sem indicado ligado", () => {
    const r = verificarConsistencia(
      [ct("ricardo", "Já indicou pessoas"), ct("ana", "Foi ao workshop"), ct("bia", "Anfitrião ativo"), ct("caio", "Já indicou pessoas"), ct("sai", "Já indicou pessoas", "2026-10-10")],
      [anf({ contato_id: "bia" }), anf({ contato_id: "caio" }), anf({ contato_id: "dudu", situacao: "candidato" })],
      [cod({ anfitriao_id: "caio" }), cod({ anfitriao_id: "bia", extra: true })],
      [conv({ anfitriao_id: "caio", etapa: "Desistiu" })],
    );
    expect(r.semCadastro.map((c) => c.id)).toEqual(["ricardo"]);
    expect(r.semCupom.map((a) => a.contato_id)).toEqual(["bia"]);
    expect(r.semIndicado.map((c) => c.id)).toEqual(["ricardo", "caio"]);
  });
  it("fica vazia quando tudo está certo", () => {
    const r = verificarConsistencia([ct("caio", "Já indicou pessoas")], [anf({ contato_id: "caio" })], [cod({ anfitriao_id: "caio" })], [conv({ anfitriao_id: "caio" })]);
    expect([r.semCadastro, r.semCupom, r.semIndicado].every((l) => l.length === 0)).toBe(true);
  });
  it("o contador usa a mesma lista da aba", () => {
    const porId = new Map([["a1", { removido_em: null }], ["a2", { removido_em: "2026-10-10" }]]);
    expect(anfitrioesDaLista([anf({ contato_id: "a1" }), anf({ contato_id: "a2" })], porId).map((a) => a.contato_id)).toEqual(["a1"]);
  });
});
