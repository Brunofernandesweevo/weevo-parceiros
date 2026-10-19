import { describe, expect, it } from "vitest";
import { chaveUso, dataDaTurma, dataDoDash, dataDoLead, ehCodigo, inscricaoDoLead, lerCSV, origemDoCodigo, possiveisDonos, resumoPorQuem, usosDoCSV, usosDosLeads } from "./usos-cupom";
import type { Codigo, CupomAvulso } from "./parceiros";

const CAB = '"tipo","criado_em","nome","email","whatsapp","empresa_cargo","situacao","valor_pago","cupom","turma"';
const linha = (criado: string, nome: string, email: string, cupom: string, situacao = "Pago", valor = "0.00") =>
  `"Workshop presencial","${criado}","${nome}","${email}","(84) 99999-0000","Empresa · Sócio / Dono","${situacao}","${valor}","${cupom}","07/10"`;

describe("leitura do CSV do admin/dash", () => {
  it("lê aspas, aspas dobradas, vírgula dentro do campo e quebra de linha do Windows", () => {
    expect(lerCSV('a,"b, c","d ""e"""\r\n1,2,3\r\n')).toEqual([["a", "b, c", 'd "e"'], ["1", "2", "3"]]);
  });

  it("aceita ponto e vírgula", () => {
    expect(lerCSV("a;b\n1;2")).toEqual([["a", "b"], ["1", "2"]]);
  });

  it("converte a data do dash para o horário de Brasília", () => {
    expect(dataDoDash("05/10/2026, 17:00:01")).toBe("2026-10-05T17:00:01-03:00");
    expect(dataDoDash("")).toBeNull();
  });

  it("ignora quem não usou cupom", () => {
    expect(ehCodigo("Pagamento não concluído")).toBe(false);
    expect(ehCodigo("Sem cupom")).toBe(false);
    expect(ehCodigo("Histórico indisponível")).toBe(false);
    expect(ehCodigo("CONVIDADO_LUCAS_TRINDADE")).toBe(true);
  });

  it("pega só os usos de cupom e junta repetições da mesma pessoa", () => {
    const csv = [CAB,
      linha("05/10/2026, 16:00:00", "Ana", "ana@x.com", "CONVIDADA_ANA_LIMA"),
      linha("04/10/2026, 10:00:00", "Ana", "ANA@x.com", "Convidada_Ana_Lima", "Inscrito direto"),
      linha("05/10/2026, 12:00:00", "Beto", "beto@x.com", "Pagamento não concluído", "Checkout abandonado", ""),
      linha("03/10/2026, 09:00:00", "Caio", "caio@x.com", "SCOPO100", "Pago", "197.00"),
    ].join("\n");
    const { usos } = usosDoCSV(csv);
    expect(usos).toHaveLength(2);
    const ana = usos.find((u) => u.nome === "Ana")!;
    expect(ana.situacao).toBe("Pago"); // ficou a mais recente
    expect(ana.chave).toBe(chaveUso("convidada_ana_lima", "ana@x.com", ""));
    expect(usos.find((u) => u.nome === "Caio")!.valor_pago).toBe(197);
  });

  it("avisa quando o arquivo não tem a coluna cupom", () => {
    expect(usosDoCSV('"nome","email"\n"Ana","a@x.com"').erro).toBe("sem_coluna_cupom");
  });
});

describe("leads da busca automática no weevoedu.com", () => {
  it("aceita data ISO e valor em número", () => {
    expect(dataDoLead("2026-10-05T20:00:01.000Z")).toBe("2026-10-05T20:00:01.000Z");
    expect(dataDoLead("05/10/2026, 17:00:01")).toBe("2026-10-05T17:00:01-03:00");
    expect(dataDoLead("ontem")).toBeNull();
    const [u] = usosDosLeads([{ cupom: "SCOPO100", nome: "Caio", email: "CAIO@x.com", whatsapp: null, valor_pago: 197, criado_em: "2026-10-03T12:00:00Z" }]);
    expect(u).toMatchObject({ codigo: "SCOPO100", email: "caio@x.com", whatsapp: "", valor_pago: 197, usado_em: "2026-10-03T12:00:00.000Z" });
  });

  it("ignora quem não usou cupom e junta repetições", () => {
    const usos = usosDosLeads([
      { cupom: "Convidada_Ana_Lima", email: "ana@x.com", situacao: "Inscrito", criado_em: "2026-10-04T10:00:00Z" },
      { cupom: "CONVIDADA_ANA_LIMA", email: "ana@x.com", situacao: "Pago", criado_em: "2026-10-05T10:00:00Z" },
      { cupom: "Sem cupom", email: "beto@x.com" },
      { cupom: null, email: "rui@x.com" },
    ]);
    expect(usos).toHaveLength(1);
    expect(usos[0].situacao).toBe("Pago");
  });

  it("descobre a data do workshop pela turma do dash", () => {
    expect(dataDaTurma("2026-10-07", "", null)).toBe("2026-10-07");
    expect(dataDaTurma("", "07/10", "2026-10-05T17:00:01-03:00")).toBe("2026-10-07");
    expect(dataDaTurma("", "14/01", "2026-12-20T10:00:00Z")).toBe("2027-01-14");
    expect(dataDaTurma("", "", "2026-10-05T17:00:01-03:00")).toBe("");
  });

  it("separa empresa e cargo para criar o convidado do anfitrião", () => {
    expect(inscricaoDoLead({ cupom: "Convidados_Scopo_03", nome: "Fulano", email: "F@x.com", empresa_cargo: "Empresa X · Sócio / Dono", turma: "07/10", criado_em: "05/10/2026, 17:00:01" }))
      .toEqual({ codigo: "Convidados_Scopo_03", nome: "Fulano", whatsapp: "", email: "f@x.com", empresa: "Empresa X", cargo: "Sócio / Dono", funcionarios: "", data_evento: "2026-10-07" });
  });
});

describe("resumo por quem convidou", () => {
  const contatos = [
    { id: "c1", nome: "Lucas", empresa: "", cupom: "Convidado_Lucas_Trindade", ponto_contato: "Igor" },
    { id: "c2", nome: "Ana", empresa: "", cupom: "Convidada_Ana_Lima", ponto_contato: "Igor" },
    { id: "c3", nome: "Rui", empresa: "", cupom: "Convidado_Rui", ponto_contato: "Tuanne" },
  ];
  const codigos = [{ codigo: "Convidados_Scopo_01", anfitriao_id: "c9" } as Codigo];
  const avulsos = [{ codigo: "Cortesia_Nelson_Pedroza", nome: "Nelson", empresa: "" } as CupomAvulso];
  const origem = origemDoCodigo(contatos, codigos, avulsos, (id) => (id === "c9" ? "Thereza (Grupo Scopo)" : id));

  it("atribui cada código a quem convidou, sem diferenciar maiúscula", () => {
    expect(origem("CONVIDADO_LUCAS_TRINDADE")).toMatchObject({ tipo: "convite_parceiro", quem: "Igor" });
    expect(origem("convidados_scopo_01")).toMatchObject({ tipo: "pacote", quem: "Thereza (Grupo Scopo)" });
    expect(origem("CORTESIA_NELSON_PEDROZA")).toMatchObject({ tipo: "cortesia" });
    expect(origem("WEEVO100").tipo).toBe("fora");
  });

  it("conta por quem convidou e deixa os códigos de fora por último", () => {
    const r = resumoPorQuem(
      [{ codigo: "CONVIDADO_LUCAS_TRINDADE" }, { codigo: "CONVIDADA_ANA_LIMA" }, { codigo: "CONVIDADO_RUI" },
        { codigo: "WEEVO100" }, { codigo: "weevo100" }, { codigo: "WEEVO100" }, { codigo: "CONVIDADOS_SCOPO_01" }],
      origem);
    expect(r.map((l) => [l.quem, l.usos])).toEqual([["Igor", 2], ["Thereza (Grupo Scopo)", 1], ["Tuanne", 1], ["WEEVO100", 3]]);
  });
});

describe("anfitriões não identificados", () => {
  it("sugere o nome pelo código", async () => {
    const { nomeDoCodigo } = await import("./usos-cupom");
    expect(nomeDoCodigo("SCOPO100")).toBe("Scopo");
    expect(nomeDoCodigo("CONVIDADO_NELSON_PEDROZA")).toBe("Nelson Pedroza");
    expect(nomeDoCodigo("RAYANE02")).toBe("Rayane");
  });
  it("lista só códigos de fora do sistema, pendentes primeiro", async () => {
    const { codigosNaoIdentificados } = await import("./usos-cupom");
    const u = (codigo: string, nome: string, usado_em = "2026-10-01") => ({ codigo, nome, empresa: "", whatsapp: "", situacao: "Pago", turma: "07/10", usado_em });
    const origem = (c: string) => (c.toLowerCase() === "convidados_x_01" ? { tipo: "pacote" as const, quem: "X", dono: "X" } : { tipo: "fora" as const, quem: "", dono: "" });
    const l = codigosNaoIdentificados(
      [u("SCOPO100", "A"), u("scopo100", "B"), u("Convidados_X_01", "C"), u("WEEVO100", "D", "2026-10-05"), u("COLINA50", "E")],
      origem,
      [{ codigo: "weevo100", situacao: "ignorado", anfitriao_id: null, motivo: "genérico", resolvido_em: "", resolvido_por: null }],
    );
    expect(l.map((x) => [x.codigo, x.usos.length, !!x.resolvido])).toEqual([["SCOPO100", 2, false], ["COLINA50", 1, false], ["WEEVO100", 1, true]]);
  });
});

describe("quem indicou", () => {
  const mk = async () => {
    const { quemIndicou } = await import("./usos-cupom");
    const origem = (c: string) => {
      const k = c.toLowerCase();
      if (k === "convidados_scopo_01") return { tipo: "pacote" as const, quem: "Grupo Scopo", dono: "" };
      if (k === "convidado_ana_lima") return { tipo: "convite_parceiro" as const, quem: "Igor Freire", dono: "" };
      return { tipo: "fora" as const, quem: "", dono: "" };
    };
    const usosPorTel = new Map([
      ["99991234", [{ codigo: "CONVIDADO_IGOR", whatsapp: "84999991234" }]],
      ["88887777", [{ codigo: "Convidados_Scopo_01", whatsapp: "84988887777" }]],
      ["77776666", [{ codigo: "CARBONE100", whatsapp: "x" }]],
      ["66665555", [{ codigo: "SCOPO100", whatsapp: "x" }]],
    ]);
    const ctx = { usosPorTel, origem, pontoDoContato: new Map([["p", "Cassio Maia"]]), externos: new Map([["scopo100", "anf1"]]),
      responsaveis: ["Igor Freire", "Cassio Maia", "Pedro Galvão"], nomeDe: (id: string) => (id === "anf1" ? "Grupo Scopo" : id) };
    return (c: { id: string; telefone?: string; cupom?: string | null; ponto_contato?: string; origem?: string }) =>
      quemIndicou({ telefone: "", cupom: null, ponto_contato: "", origem: "workshop", ...c }, ctx);
  };
  it("pelo cupom usado", async () => {
    const q = await mk();
    expect(q({ id: "a", telefone: "(84) 99999-1234" })).toEqual({ quem: "Igor Freire", como: "cupom CONVIDADO_IGOR" });
    expect(q({ id: "b", telefone: "84988887777" })).toEqual({ quem: "Grupo Scopo", como: "cupom do anfitrião CONVIDADOS_SCOPO_01" });
    // Código de fora sem dono: nunca aparece como se fosse uma pessoa.
    expect(q({ id: "c", telefone: "84977776666" })).toBeNull();
    expect(q({ id: "d", telefone: "84966665555" })).toEqual({ quem: "Grupo Scopo", como: "cupom SCOPO100" });
  });
  it("cupom do ponto, convite ao parceiro e carteira", async () => {
    const q = await mk();
    expect(q({ id: "p" })?.quem).toBe("Cassio Maia");
    expect(q({ id: "e", cupom: "Convidado_Ana_Lima", ponto_contato: "Igor Freire", origem: "planilha" })?.quem).toBe("Igor Freire");
    expect(q({ id: "f", ponto_contato: "Pedro Galvão", origem: "planilha" })).toEqual({ quem: "Pedro Galvão", como: "ponto de contato" });
    expect(q({ id: "g", ponto_contato: "Walter Danilo", origem: "workshop" })).toBeNull();
  });
});

describe("uso próprio x convite repassado (cupons com nome de pessoa)", () => {
  const mk = async () => {
    const m = await import("./usos-cupom");
    const contatos = [
      { id: "nelson", nome: "Nelson Pedroza Magalhães Alves Viana", telefone: "84998360868", cupom: null },
      { id: "matheus", nome: "Matheus Soares", telefone: "(84) 99810-9278", cupom: "Convidado_Matheus_Soares" },
      { id: "antonny", nome: "Antonny G S Souza", telefone: "(84) 99911-1342", cupom: null },
      { id: "alisson", nome: "Alisson Sampaio de Lima", telefone: "84999393119", cupom: null },
      { id: "daniel", nome: "Daniel Roger", telefone: "84 9919-8489", cupom: "Cortesias_Daniel_Roger" },
      { id: "eduarda", nome: "Maria Eduarda Fernandes Camboim", telefone: "84996739460", cupom: null },
      { id: "miguel", nome: "miguel medeiros de bulhoes", telefone: "84994229898", cupom: null },
      { id: "fernanda", nome: "Fernanda Barreto", telefone: "(84) 99998-7054", cupom: "Convidado_Fernanda_Barreto" },
    ];
    const origem = m.origemDoCodigo(contatos.map((c) => ({ ...c, empresa: "", ponto_contato: "Rai Firmo", removido_em: null })), [], [], (id) => id);
    const cl = m.criarClassificador({ contatos, anfitrioes: new Set(["fernanda"]), responsaveis: ["Igor Freire", "Rai Firmo"], origem });
    return { m, cl, origem, contatos };
  };
  const uso = (codigo: string, nome: string, whatsapp = "") => ({ codigo, nome, whatsapp });

  it("uso próprio: mesmo WhatsApp ou, sem telefone para comparar, o nome", async () => {
    const { cl } = await mk();
    expect(cl(uso("CORTESIA_NELSON_PEDROZA", "Nelson Pedroza Magalhães Alves Viana", "(84) 99836-0868"))).toMatchObject({ tipo: "proprio", dono: { id: "nelson" } });
    expect(cl(uso("CONVIDADO_ALISSON_SAMPAIO", "Alisson Sampaio de Lima", "(84) 99939-3119"))?.tipo).toBe("proprio");
    expect(cl(uso("CONVIDADO_DANIEL_ROGER", "Daniel Roger de Andrade Bezerra Freire", "(84) 99919-8489"))?.tipo).toBe("proprio");
    expect(cl(uso("CONVIDADA_EDUARDA_CAMBOIM", "Maria Eduarda Fernandes Camboim", "(84) 99673-9460"))?.tipo).toBe("proprio");
    expect(cl(uso("MIGUEL_BULHOES", "miguel medeiros de bulhoes", "(84) 99422-9898"))?.tipo).toBe("proprio");
    // Dono fora do CRM: apelido no código ("Pri") e sobrenome batendo.
    expect(cl(uso("CONVITE_PRI_PORCINO", "Priscilla Porcino", "(84) 99925-3752"))).toEqual({ tipo: "proprio", dono: null });
  });

  it("convite repassado: outra pessoa usou e o dono está no CRM", async () => {
    const { cl } = await mk();
    expect(cl(uso("CONVIDADO_NELSON_PEDROZA", "Álvaro Bruno Fernandes de Lima Cruz", "(84) 99847-5421")))
      .toEqual({ tipo: "repassado", dono: { tipo: "contato", nome: "Nelson Pedroza Magalhães Alves Viana", id: "nelson" } });
    expect(cl(uso("CONVIDADO_MATHEUS_SOARES", "Antonny G S Souza", "(84) 99911-1342"))).toMatchObject({ tipo: "repassado", dono: { id: "matheus" } });
    expect(cl(uso("CORTESIA_FERNANDA_BARRETO", "Polyxena Gurgel", "(84) 99912-9817"))).toMatchObject({ tipo: "repassado", dono: { tipo: "anfitriao", id: "fernanda" } });
    expect(cl(uso("CONVIDADO_IGOR", "Fulano", "84911112222"))).toEqual({ tipo: "repassado", dono: { tipo: "ponto", nome: "Igor Freire" } });
  });

  it("dono desconhecido e cupons genéricos da Weevo ficam como estão", async () => {
    const { cl } = await mk();
    expect(cl(uso("RAYANE01", "Roberto Oziel Rodrigues", "(81) 99672-8302"))).toEqual({ tipo: "desconhecido" });
    expect(cl(uso("WEEVO100", "Gladson", "84999974675"))).toEqual({ tipo: "desconhecido" });
    expect(cl(uso("CARBONE100", "Joab", "84994184438"))).toEqual({ tipo: "desconhecido" });
  });

  it("lista: uso próprio vem marcado, repassado traz o dono sugerido e o cupom pessoal repassado entra", async () => {
    const { m, cl, origem } = await mk();
    const u = (codigo: string, nome: string, whatsapp: string) => ({ codigo, nome, whatsapp, empresa: "", situacao: "Pago", turma: "07/10", usado_em: "2026-10-07" });
    const l = m.codigosNaoIdentificados([
      u("CORTESIA_NELSON_PEDROZA", "Nelson Pedroza Magalhães Alves Viana", "(84) 99836-0868"),
      u("CONVIDADO_NELSON_PEDROZA", "Álvaro Bruno Fernandes de Lima Cruz", "(84) 99847-5421"),
      u("CONVIDADO_MATHEUS_SOARES", "Antonny G S Souza", "(84) 99911-1342"),
      u("Convidado_Fernanda_Barreto", "Fernanda Barreto", "(84) 99998-7054"),
      u("WEEVO100", "Gladson", "84999974675"),
    ], origem, [], cl);
    const r = Object.fromEntries(l.map((x) => [x.codigo, [m.soUsoProprio(x), x.dono?.id ?? null, m.rotuloClasse(x.usos[0].classe ?? null)]]));
    expect(r).toEqual({
      CONVIDADO_NELSON_PEDROZA: [false, "nelson", "Repassado por Nelson Pedroza Magalhães Alves Viana"],
      CONVIDADO_MATHEUS_SOARES: [false, "matheus", "Repassado por Matheus Soares"],
      WEEVO100: [false, null, "Dono desconhecido"],
      CORTESIA_NELSON_PEDROZA: [true, null, "Uso próprio (cupom antigo)"],
    });
    // Uso próprio por último.
    expect(l[l.length - 1].codigo).toBe("CORTESIA_NELSON_PEDROZA");
  });

  it("cupom de convite cujo dono não está no CRM aparece como dono desconhecido, com todos os usos", async () => {
    const m = await import("./usos-cupom");
    // Contatos parecidos que existem no CRM (mesmo primeiro nome, mesmo sobrenome, nomes de quem usou).
    const contatos = [
      { id: "pedro-2828", nome: "Pedro", telefone: "", cupom: "Convidado_Pedro" },
      { id: "pedro-henrique", nome: "Pedro Henrique", telefone: "", cupom: "Convidado_Pedro_Henrique" },
      { id: "roniereson", nome: "Roniereson Holanda", telefone: "(84) 98602-4483", cupom: "Convidado_Roniereson_Holanda" },
      { id: "olinto", nome: "Olinto", telefone: "", cupom: "Convidado_Olinto" },
      { id: "renato", nome: "Renato Estevam", telefone: "", cupom: "Convidado_Renato_Estevam" },
    ];
    const origem = m.origemDoCodigo(contatos.map((c) => ({ ...c, empresa: "", ponto_contato: "Rai Firmo", removido_em: null })), [], [], (id) => id);
    const cl = m.criarClassificador({ contatos, anfitrioes: new Set(), responsaveis: ["Igor Freire", "Rai Firmo"], origem });
    const u = (nome: string, turma: string, usado_em: string) => ({ codigo: "CONVIDADO_PEDRO_HOLANDA", nome, whatsapp: "", empresa: "", situacao: "Pago", turma, usado_em });
    const l = m.codigosNaoIdentificados([
      u("Daniel Lucas Olinto Mendes", "13/10", "2026-10-10"),
      u("Rick Alisson Freitas Estevam", "13/10", "2026-10-11"),
      u("João Vitor Queiroz Arrais", "15/10", "2026-10-13"),
    ], origem, [], cl);
    expect(origem("CONVIDADO_PEDRO_HOLANDA").tipo).toBe("fora");
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ codigo: "CONVIDADO_PEDRO_HOLANDA", dono: null, turmas: ["13/10", "15/10"], sugestao: "Pedro Holanda" });
    expect(l[0].usos.map((x) => x.nome)).toEqual(["Daniel Lucas Olinto Mendes", "Rick Alisson Freitas Estevam", "João Vitor Queiroz Arrais"]);
    expect(l[0].usos.map((x) => m.rotuloClasse(x.classe ?? null))).toEqual(Array(3).fill("Dono desconhecido"));
    expect(m.soUsoProprio(l[0])).toBe(false);
  });

  it("Indicado por: nome do dono no convite repassado e nada no uso próprio", async () => {
    const { m, cl, origem, contatos } = await mk();
    const usosPorTel = new Map([
      ["98360868", [{ codigo: "CORTESIA_NELSON_PEDROZA", whatsapp: "(84) 99836-0868" }]],
      ["99111342", [{ codigo: "CONVIDADO_MATHEUS_SOARES", whatsapp: "(84) 99911-1342" }]],
    ]);
    const ctx = { usosPorTel, origem, pontoDoContato: new Map(), externos: new Map(), responsaveis: [], nomeDe: (id: string) => id, classificar: cl };
    const q = (id: string) => { const c = contatos.find((x) => x.id === id)!; return m.quemIndicou({ ...c, ponto_contato: "Walter Danilo", origem: "workshop" }, ctx); };
    expect(q("nelson")).toBeNull();
    expect(q("antonny")).toEqual({ quem: "Matheus Soares", como: "convite repassado (CONVIDADO_MATHEUS_SOARES)" });
  });
});

describe("possiveisDonos", () => {
  const contatos = [
    { id: "1", nome: "Rafaela Souza", empresa: "Loja X", status: "Foi ao workshop" },
    { id: "2", nome: "Rafael Lima", empresa: "", status: "" },
    { id: "3", nome: "Ana Rafaela", empresa: "", status: "" },
    { id: "4", nome: "Eduardo Armstrong", empresa: "Arm", status: "" },
    { id: "5", nome: "Eduardo Silva", empresa: "", status: "" },
    { id: "6", nome: "Igor Freire", empresa: "Weevo", status: "" },
    { id: "7", nome: "Rafaella Morta", empresa: "", status: "", removido_em: "2026-01-01" },
  ];
  const ctx = { contatos, anfitrioes: new Set(["4"]), responsaveis: ["Igor Freire", "Cassio Maia"] };

  it("acha nome com letra dobrada diferente e deixa de fora o só parecido (Rafael)", () => {
    const r = possiveisDonos("CONVIDADO_RAFAELLA", ctx);
    expect(r.map((x) => x.id)).toEqual(["3", "1"]);
  });
  it("código com sobrenome exige o sobrenome, e marca quem já é parceiro", () => {
    const r = possiveisDonos("CONVIDADO_EDUARDO_ARMSTRONG", ctx);
    expect(r[0]).toMatchObject({ id: "4", anfitriao: true });
    expect(r.map((x) => x.id)).toEqual(["4"]);
  });
  it("contato que é do time vem com o ponto de contato; ponto sem contato também aparece", () => {
    expect(possiveisDonos("CONVIDADO_IGOR", ctx)[0]).toMatchObject({ id: "6", ponto: "Igor Freire" });
    expect(possiveisDonos("CONVIDADO_CASSIO", ctx)).toEqual([{ tipo: "ponto", nome: "Cassio Maia", detalhe: "ponto de contato", anfitriao: false, ponto: "Cassio Maia", nota: expect.any(Number), forte: true }]);
  });
  it("código genérico não sugere ninguém", () => {
    expect(possiveisDonos("WEEVO100", ctx)).toEqual([]);
  });
});

it("possiveisDonos: sem o nome certo, mostra os parecidos", () => {
  const r = possiveisDonos("CONVIDADO_RAFAELLA", { contatos: [{ id: "2", nome: "Rafael Lima", empresa: "", status: "" }], anfitrioes: new Set(), responsaveis: [] });
  expect(r.map((x) => x.id)).toEqual(["2"]);
});
