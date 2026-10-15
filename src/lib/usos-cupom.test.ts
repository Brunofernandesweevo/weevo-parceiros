import { describe, expect, it } from "vitest";
import { chaveUso, dataDaTurma, dataDoDash, dataDoLead, ehCodigo, inscricaoDoLead, lerCSV, origemDoCodigo, resumoPorQuem, usosDoCSV, usosDosLeads } from "./usos-cupom";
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
    expect(q({ id: "c", telefone: "84977776666" })).toEqual({ quem: "CARBONE100", como: "cupom de fora do sistema" });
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
