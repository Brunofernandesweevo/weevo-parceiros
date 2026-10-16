import { describe, expect, it } from "vitest";
import {
  convidadosInforma, datasDaMensagem, lerListaColada, linhasDePresenca, mensagemInforma, mesmoTelefone, nomeCurto, podeEnviar, proximasAbertas, quandoTurma,
  statusDaTurma, leadDeConvidado, leadsDoPonto, conflitosDeCarteira, contagemInforma, filtrarPorTurmas, turmaPadrao, turmasDoFiltro, type Lead, type Presenca, type Turma,
} from "./turmas";

const agora = new Date("2026-10-16T15:00:00-03:00");
const turmas: Turma[] = [
  { data: "2026-10-07", inicio: "16:00", status: "aberta" },
  { data: "2026-10-13", inicio: "17:00", status: "aberta" },
  { data: "2026-10-15", inicio: "17:00", status: "aberta" },
  { data: "2026-10-16", inicio: "17:00", status: "aberta" },
  { data: "2026-10-21", inicio: "17:00", status: "aberta" },
  { data: "2026-10-24", inicio: "09:00", status: "aberta" },
];
let n = 0;
const lead = (nome: string, whatsapp: string, turma: string, extra: Partial<Lead> = {}): Lead =>
  ({ chave: `k${++n}`, codigo: "Convidados_Rai_Firmo", nome, whatsapp, turma, usado_em: "2026-10-05T10:00:00-03:00", ...extra });
const acesso = (data: string, nome: string, whatsapp: string): Presenca => ({ data, nome, whatsapp, fonte: "acesso" });
const ponto = { nome: "Rai Firmo", telefone: "(84) 99999-1111" };
const status = (leads: Lead[], presencas: Presenca[], quando = agora) =>
  Object.fromEntries(convidadosInforma(ponto, leads, presencas, turmas, quando).map((c) => [c.nome, [c.status, c.dataPresenca]]));

describe("turmas", () => {
  it("encerra sozinha 4 horas depois do início", () => {
    const t = turmas[3];
    expect(statusDaTurma(t, new Date("2026-10-16T20:59:00-03:00"))).toBe("aberta");
    expect(statusDaTurma(t, new Date("2026-10-16T21:00:00-03:00"))).toBe("encerrada");
    expect(statusDaTurma({ ...t, status: "cancelada" }, new Date("2026-10-20T10:00:00-03:00"))).toBe("cancelada");
  });

  it("horário sem minutos quando é hora cheia", () => {
    expect(quandoTurma({ data: "2026-10-21", inicio: "17:00:00" })).toBe("21/10 às 17h");
    expect(quandoTurma({ data: "2026-10-21", inicio: "17:30" })).toBe("21/10 às 17h30");
    expect(datasDaMensagem([{ data: "2026-10-21", inicio: "17:00" }])).toBe("dia 21/10 às 17h");
  });

  it("próximas abertas: 21/10 17h e 24/10 9h", () => {
    const p = proximasAbertas(turmas, agora).filter((t) => t.data > "2026-10-16");
    expect(datasDaMensagem(p)).toBe("dia 21/10 às 17h e dia 24/10 às 9h");
    expect(proximasAbertas([{ data: "2026-10-21", inicio: "17:00", status: "lotada" }], agora)).toEqual([]);
  });
});

describe("presença dos convidados", () => {
  it("telefone casa pelos 8 últimos dígitos", () => {
    expect(mesmoTelefone("(84) 99138-8330", "5584991388330")).toBe(true);
    expect(mesmoTelefone("(84) 99138-8330", "84 9138-8330")).toBe(true);
    expect(mesmoTelefone("(84) 99138-8331", "5584991388330")).toBe(false);
  });

  it("marcou 13/10 e foi em 15/10: veio em outro dia", () => {
    const s = status([lead("Rick Alisson Freitas Estevam", "(84) 98630-3277", "13/10")], [acesso("2026-10-15", "Rick Estevam", "5584986303277")]);
    expect(s["Rick Alisson Freitas Estevam"]).toEqual(["Veio em outro dia", "2026-10-15"]);
  });

  it("casa pelo WhatsApp do questionário e, sem telefone, pelo nome", () => {
    const s = status([
      lead("Ana Paula Souza", "(84) 90000-0001", "13/10", { whatsapp_questionario: "84 98111-2222" }),
      lead("João Vitor Queiroz Arrais", "", "15/10"),
      lead("João Pedro Lima", "", "15/10"),
    ], [acesso("2026-10-13", "Ana", "5584981112222"), acesso("2026-10-15", "joao vitor arrais", "")]);
    expect(s["Ana Paula Souza"][0]).toBe("Veio");
    expect(s["João Vitor Queiroz Arrais"][0]).toBe("Veio");
    expect(s["João Pedro Lima"][0]).toBe("Não veio");
  });

  it("turma antes do registro de acessos: a confirmar até marcar à mão", () => {
    const l = [lead("Maria Clara Dias", "(84) 98888-7777", "07/10")];
    expect(status(l, [])["Maria Clara Dias"][0]).toBe("A confirmar");
    expect(status(l, [{ data: "2026-10-07", nome: "Maria Clara Dias", whatsapp: "", fonte: "manual" }])["Maria Clara Dias"][0]).toBe("Veio");
  });

  it("turma que não encerrou fica a confirmar; encerrada sem presença vira não veio", () => {
    const l = [lead("Pedro Gondim", "(84) 97777-6666", "16/10")];
    expect(status(l, [])["Pedro Gondim"][0]).toBe("A confirmar");
    expect(status(l, [], new Date("2026-10-16T21:30:00-03:00"))["Pedro Gondim"][0]).toBe("Não veio");
  });

  it("lead duplicado com dois e-mails e o mesmo telefone conta uma vez", () => {
    const c = convidadosInforma(ponto, [
      lead("Carlos Melo", "(84) 99138-8330", "13/10", { email: "carlos@a.com" }),
      lead("Carlos Melo", "5584991388330", "13/10", { email: "carlos@b.com" }),
    ], [], turmas, agora);
    expect(c).toHaveLength(1);
  });

  it("lista colada vira presença manual, uma por pessoa", () => {
    const l = lerListaColada("Maria Clara Dias, (84) 98888-7777\nJoão Lima\n84 99138-8330\n\nMaria Clara Dias; 5584988887777", "2026-10-07");
    expect(l.map((x) => [x.nome, x.whatsapp])).toEqual([["Maria Clara Dias", "(84) 98888-7777"], ["João Lima", ""], ["", "84 99138-8330"], ["Maria Clara Dias", "5584988887777"]]);
    const linhas = linhasDePresenca(l, "manual", "2026-10-16");
    expect(linhas).toHaveLength(3);
    expect(linhas[0]).toMatchObject({ chave: "2026-10-07|manual|88887777", data: "2026-10-07", fonte: "manual" });
  });

  it("reconhece o próprio ponto de contato", () => {
    const c = convidadosInforma(ponto, [lead("Raí Firmo", "84999991111", "13/10")], [acesso("2026-10-13", "Rai", "84999991111")], turmas, agora);
    expect(c[0]).toMatchObject({ proprioPonto: true, status: "Veio" });
  });
});

describe("mensagem Agradecer / Informar", () => {
  const prox = [{ data: "2026-10-21", inicio: "17:00" }, { data: "2026-10-24", inicio: "09:00" }];

  it("alguns vieram e alguns não", () => {
    const t = mensagemInforma({ ponto: "Rai Firmo", vieram: ["Daniel Lucas Olinto Mendes", "rick alisson freitas estevam"], faltaram: ["Manoel Souza", "Joana Lima"], turmas: prox });
    expect(t).toBe([
      "Fala, Rai! Passando pra te dar o retorno dos seus convidados no workshop Gestão com IA. Valeu demais pela indicação!",
      "Vieram (2): Daniel Mendes e Rick Estevam.",
      "Não conseguiram ir (2): Manoel Souza e Joana Lima.",
      "Quem não conseguiu ir ainda dá tempo: as próximas turmas são dia 21/10 às 17h e dia 24/10 às 9h. Se puder dar um toque neles, ajuda demais. Convite vindo de você pesa bem mais que o nosso.",
    ].join("\n\n"));
  });

  it("singular: veio um, faltou um, e o ponto de contato que foi começa a lista com você", () => {
    const t = mensagemInforma({ ponto: "Rai Firmo", vieram: ["Daniel Mendes"], faltaram: ["Manoel Souza"], turmas: prox });
    expect(t).toContain("Veio: Daniel Mendes.");
    expect(t).toContain("Não conseguiu ir: Manoel Souza.");
    expect(t).toContain("Se puder dar um toque no Manoel, ajuda demais.");
    expect(mensagemInforma({ ponto: "Rai", vieram: ["Daniel Mendes"], faltaram: ["Joana Lima"], turmas: prox })).toContain("toque na Joana");
    expect(mensagemInforma({ ponto: "Rai", vieram: ["Daniel Mendes"], faltaram: ["Joana Lima"], pontoVeio: true, turmas: prox }))
      .toContain("Vieram (2): você e Daniel Mendes.");
  });

  it("todos vieram e ninguém veio", () => {
    const todos = mensagemInforma({ ponto: "Rai Firmo", vieram: ["Daniel Mendes", "Rick Estevam"], faltaram: [], turmas: prox });
    expect(todos).toBe([
      "Fala, Rai! Retorno dos seus convidados no workshop Gestão com IA: 100% de presença!",
      "Vieram: Daniel Mendes e Rick Estevam.",
      "Se tiver mais gente na sua rede com esse perfil, tem vaga nas próximas turmas: dia 21/10 às 17h e dia 24/10 às 9h. Valeu demais!",
    ].join("\n\n"));
    const ninguem = mensagemInforma({ ponto: "Rai Firmo", vieram: [], faltaram: ["Manoel Souza", "Joana Lima"], turmas: prox.slice(0, 1) });
    expect(ninguem).toContain("Infelizmente nenhum deles conseguiu ir: Manoel Souza e Joana Lima.");
    expect(ninguem).toContain("Ainda dá tempo: a próxima turma é dia 21/10 às 17h. Será que rola você dar um toque neles?");
  });

  it("nenhuma mensagem tem travessão ou colchetes", () => {
    const nomes = ["Ana [teste] Silva", "José — Lima", "Bia_Costa"];
    for (const [v, f] of [[nomes, []], [[], nomes], [nomes.slice(0, 1), nomes.slice(1)]] as [string[], string[]][]) {
      const t = mensagemInforma({ ponto: "Rai — Firmo", vieram: v, faltaram: f, turmas: prox });
      expect(t).not.toMatch(/[—[\]]/);
      expect(t.length).toBeGreaterThan(50);
    }
    expect(nomeCurto("Ana [teste] Silva")).toBe("Ana Silva");
  });

  it("sem turma aberta o envio fica bloqueado", () => {
    expect(podeEnviar(0, 0, "Fala, Rai!")).toBe(false);
    expect(podeEnviar(2, 0, "Fala, Rai!")).toBe(false);
    expect(podeEnviar(2, 2, "Fala, Rai!")).toBe(true);
  });
});

describe("filtro por turma no Agradecer / Informar", () => {
  const conv = () => convidadosInforma(ponto, [
    lead("Leonardo Teixeira da Cunha", "(84) 99600-3221", "13/10"),
    lead("Víctor Oliveira Lemos de Farias", "(84) 99918-9964", "13/10"),
    lead("Manoel Lopes Neto", "(84) 99938-0686", "15/10"),
    lead("Thelma Freire", "(84) 98643-6254", "15/10"),
  ], [
    acesso("2026-10-13", "Leonardo Cunha", "84996003221"),
    acesso("2026-10-15", "Manoel Lopes", "84999380686"),
    acesso("2026-10-15", "Victor Farias", "84999189964"),
  ], turmas, agora);

  it("lista as turmas com quem veio; a mais recente com presença vem marcada", () => {
    const c = conv();
    expect(turmasDoFiltro(c)).toEqual([{ data: "2026-10-15", vieram: 2, total: 3 }, { data: "2026-10-13", vieram: 1, total: 1 }]);
    expect(turmaPadrao(c, "2026-10-16")).toBe("2026-10-15");
    expect(contagemInforma(c, "2026-10-16")).toEqual({ vieram: 2, total: 3, turma: "2026-10-15" });
  });

  it("filtrar só 13/10 mostra só quem esteve nessa data", () => {
    const so13 = filtrarPorTurmas(conv(), new Set(["2026-10-13"]));
    expect(so13.map((x) => x.nome)).toEqual(["Leonardo Teixeira da Cunha"]);
    expect(filtrarPorTurmas(conv(), new Set(["2026-10-13", "2026-10-15"]))).toHaveLength(4);
  });
});

describe("código de fora ligado a ponto de contato", () => {
  it("passa sozinho quem o workshop pôs com o Walter; pede decisão para outro ponto de contato", () => {
    const usos = [
      { codigo: "CONVIDADO_CASSIO_MAIA", nome: "Leonardo Teixeira da Cunha", whatsapp: "(84) 99600-3221" },
      { codigo: "CONVIDADO_CASSIO_MAIA", nome: "Thelma Freire", whatsapp: "(84) 98643-6254" },
      { codigo: "CONVIDADO_CASSIO_MAIA", nome: "Ana Sem Telefone", whatsapp: "" },
      { codigo: "CONVIDADO_CASSIO_MAIA", nome: "Novo Fulano", whatsapp: "(84) 91111-2222" },
      { codigo: "OUTRO", nome: "Zé", whatsapp: "(84) 93333-4444" },
    ];
    const contatos = [
      { id: "leo", nome: "Leonardo Teixeira da Cunha", telefone: "84996003221", ponto_contato: "Cassio Maia" },
      { id: "thelma", nome: "Thelma Freire", telefone: "84986436254", ponto_contato: "Walter Danilo", origem: "workshop" },
      { id: "ana", nome: "Ana Sem Telefone", telefone: "", ponto_contato: "Rai Firmo" },
      { id: "ze", nome: "Zé", telefone: "84933334444", ponto_contato: "Igor Freire" },
    ];
    expect(conflitosDeCarteira(usos, "convidado_cassio_maia", "Cassio Maia", contatos)).toEqual({
      passar: [{ contato_id: "thelma", nome: "Thelma Freire", atual: "Walter Danilo" }],
      decidir: [{ contato_id: "ana", nome: "Ana Sem Telefone", atual: "Rai Firmo" }],
    });
    // Na carteira do Walter por escolha (não veio da rotina do workshop): pergunta.
    const manual = contatos.map((c) => (c.id === "thelma" ? { ...c, origem: "planilha" } : c));
    expect(conflitosDeCarteira(usos, "convidado_cassio_maia", "Cassio Maia", manual).decidir.map((c) => c.contato_id)).toEqual(["ana", "thelma"]);
  });
});

describe("Agradecer / Informar do anfitrião", () => {
  it("indicado marcado no Funil entra com a turma dele e não duplica quem usou o cupom", () => {
    const indicado = leadDeConvidado({ id: "1", nome: "Polyxena Gurgel", whatsapp: "(84) 99912-9817", codigo: null, criado_em: "2026-10-10T10:00:00Z" }, "2026-10-13");
    expect(indicado).toMatchObject({ chave: "convidado:1", turma: "13/10/2026", codigo: "" });
    const c = convidadosInforma({ nome: "Fernanda Barreto", telefone: "(84) 99998-7054" }, [
      indicado, lead("Polyxena Gurgel", "5584999129817", "13/10", { codigo: "Convidados_Fernanda_Barreto" }),
    ], [acesso("2026-10-13", "Polyxena", "84999129817")], turmas, agora);
    expect(c).toHaveLength(1);
    expect(c[0].status).toBe("Veio");
  });
});

describe("Agradecer / Informar do ponto de contato sem cupom único", () => {
  it("conta a carteira com cupom pessoal (convite ao parceiro), só quem se inscreveu", () => {
    const leads = leadsDoPonto([
      { id: "rafael", nome: "Rafael Rego", telefone: "84988887777", empresa: "Garbos", cupom: "Convidado_Rafael_Rego", inscrito: true, data: "2026-10-15", quando: "2026-10-15" },
      { id: "lara", nome: "Lara Aguiar", telefone: "84977776666", empresa: "", cupom: "Convidado_Lara_Aguiar", inscrito: true, data: "2026-10-13", quando: "2026-10-13" },
      { id: "so-cupom", nome: "Fulano Recebeu", telefone: "84966665555", empresa: "", cupom: "Convidado_Fulano", inscrito: false, data: null, quando: null },
    ]);
    expect(leads.map((l) => [l.nome, l.turma])).toEqual([["Rafael Rego", "15/10/2026"], ["Lara Aguiar", "13/10/2026"]]);
    const c = convidadosInforma({ nome: "Tuanne Mariz" }, leads, [acesso("2026-10-15", "Rafael Rego", "84988887777"), acesso("2026-10-13", "Lara", "84977776666")], turmas, agora);
    expect(contagemInforma(c, "2026-10-16")).toEqual({ vieram: 1, total: 1, turma: "2026-10-15" });
    expect(turmasDoFiltro(c)).toEqual([{ data: "2026-10-15", vieram: 1, total: 1 }, { data: "2026-10-13", vieram: 1, total: 1 }]);
  });
});
