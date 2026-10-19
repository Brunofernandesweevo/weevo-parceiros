// Casamento de nomes, telefone, dados do site e duplicados, com os exemplos reais do Bruno (19/10/2026).
import { describe, expect, it } from "vitest";
import {
  candidatosDoCodigo, empresaParecida, motivoCandidato, palavrasDoCodigo, pareceDoTime, porQueParceiro, possiveisDuplicados,
  previaJuntar, quemFica, registrosDoSite, resumoDoCodigo, rotuloCandidato, seloDono, sugerirDados, validarTelefone,
  type ContatoCandidato, type ContatoDuplicado,
} from "./ligar-dados";

const contato = (id: string, nome: string, empresa = "", tipo = "Cliente", extra: Partial<ContatoCandidato> = {}): ContatoCandidato =>
  ({ id, nome, empresa, tipo, ...extra });
const ctx = (contatos: ContatoCandidato[], extra: { anfitrioes?: string[]; responsaveis?: string[] } = {}) =>
  ({ contatos, anfitrioes: new Set(extra.anfitrioes || []), responsaveis: extra.responsaveis || ["Igor Freire", "Rai Firmo", "Walter Danilo"] });

describe("palavras do código", () => {
  it("tira prefixo, números e acento", () => {
    expect(palavrasDoCodigo("CONVIDADO_CAIO_TAG")).toEqual(["caio", "tag"]);
    expect(palavrasDoCodigo("CONVIDADA_CAROLINE_ABREU")).toEqual(["caroline", "abreu"]);
    expect(palavrasDoCodigo("CORTESIA_JOÃO_02")).toEqual(["joao"]);
    expect(palavrasDoCodigo("Convidados_Nelson_Pedroza_03")).toEqual(["nelson", "pedroza"]);
    expect(palavrasDoCodigo("WEEVO100")).toEqual([]);
  });
});

describe("dono provável do código", () => {
  const base = [
    contato("caio", "Caio Santos", "Tag", "Parceiro"),
    contato("caio2", "Caio Menezes", "Padaria Boa", "Cliente"),
    contato("tago", "Tago Lima", "", "Cliente"),
    contato("carol", "Carol Abreu", "Abreu Imóveis", "Parceiro"),
    contato("carla", "Caroline Dias", "Dias Advocacia", "Cliente"),
    contato("rafa1", "Rafaela Souza", "", "Cliente"),
    contato("rafa2", "Rafaella Lins", "", "Cliente"),
  ];

  it("CONVIDADO_CAIO_TAG: Caio Santos (Tag), parceiro, é o dono claro", () => {
    const r = candidatosDoCodigo("CONVIDADO_CAIO_TAG", ctx(base));
    expect(r.claro?.id).toBe("caio");
    expect(rotuloCandidato(r.claro!)).toBe("Caio Santos (Tag)");
    expect(motivoCandidato(r.claro!)).toBe("nome Caio + empresa Tag + perfil Parceiro");
    // O outro Caio tem sobrenome e não é da Tag: não entra.
    expect(r.candidatos.map((c) => c.id)).toEqual(["caio"]);
  });

  it("nome e sobrenome no código não sugerem todo mundo com o mesmo primeiro nome (casos reais de 19/10)", () => {
    const contatos = [contato("e1", "Eduardo Abbott", "Conectrom", "Parceiro"), contato("e2", "Eduardo Castro", "PREMO"), contato("e3", "Eduardo")];
    // Só quem não tem sobrenome no cadastro (pode ser ele) continua, e sem dono claro.
    const r = candidatosDoCodigo("CONVIDADO_EDUARDO_ARMSTRONG", ctx(contatos));
    expect(r.candidatos.map((c) => c.id)).toEqual(["e3"]);
    expect(r.claro).toBeNull();
    // "nova" não acha "Inova Marketing"; o primeiro nome dentro da empresa não conta como empresa.
    expect(candidatosDoCodigo("NOVA100", ctx([contato("i", "Eliezer N", "Inova Marketing"), contato("n", "Otavio Rocha", "Nova Capital")])).candidatos.map((c) => c.id)).toEqual(["n"]);
    const p = candidatosDoCodigo("CONVIDADO_PEDRO", ctx([contato("p", "Pedro Freire", "Pedro Freire Corretora")]));
    expect(p.candidatos[0].motivos).toEqual(["nome Pedro"]);
  });

  it("CONVIDADA_CAROLINE_ABREU: Carol Abreu (Abreu Imóveis), pelo apelido e sobrenome", () => {
    const r = candidatosDoCodigo("CONVIDADA_CAROLINE_ABREU", ctx(base));
    expect(r.claro?.id).toBe("carol");
    expect(r.claro!.motivos).toEqual(["apelido Caroline/Carol", "sobrenome Abreu", "empresa Abreu Imóveis", "perfil Parceiro"]);
  });

  it("só o primeiro nome (CONVIDADA_RAFAELLA): lista para escolher, sem dono claro", () => {
    const r = candidatosDoCodigo("CONVIDADA_RAFAELLA", ctx(base));
    expect(r.claro).toBeNull();
    expect(r.candidatos.map((c) => c.id).sort()).toEqual(["rafa1", "rafa2"]);
  });

  it("Repassado por X (cupom pessoal de alguém do CRM) vira dono claro", () => {
    const contatos = [...base, contato("mat", "Matheus Soares", "Soares Contabilidade", "Parceiro"), contato("mat2", "Matheus Lima")];
    const r = candidatosDoCodigo("CONVIDADO_MATHEUS_SOARES", { ...ctx(contatos), dono: { tipo: "contato", nome: "Matheus Soares", id: "mat" } });
    expect(r.claro?.id).toBe("mat");
    expect(r.claro!.motivos[0]).toBe("repassado por Matheus");
  });

  it("Repassado por apelido (ALVINHO) que não bate com o nome do cadastro continua aparecendo", () => {
    const contatos = [...base, contato("alvaro", "Álvaro Pereira", "AP Seguros", "Parceiro")];
    const r = candidatosDoCodigo("CONVIDADO_ALVINHO", { ...ctx(contatos), dono: { tipo: "contato", nome: "Álvaro Pereira", id: "alvaro" } });
    expect(r.claro?.id).toBe("alvaro");
  });

  it("nome de ponto de contato (CONVIDADO_IGOR) sugere o ponto; repassado por ele, é claro", () => {
    expect(candidatosDoCodigo("CONVIDADO_IGOR", ctx(base)).candidatos[0]).toMatchObject({ tipo: "ponto", ponto: "Igor Freire" });
    const r = candidatosDoCodigo("CONVIDADO_IGOR", { ...ctx(base), dono: { tipo: "ponto", nome: "Igor Freire" } });
    expect(r.claro).toMatchObject({ tipo: "ponto", nome: "Igor Freire" });
  });

  it("dois candidatos fortes e parecidos: deixa escolher", () => {
    const contatos = [contato("f1", "Fernanda Barreto", "Barreto Imóveis", "Parceiro"), contato("f2", "Fernanda Barreto", "FB Consultoria", "Parceiro")];
    const r = candidatosDoCodigo("CONVIDADA_FERNANDA_BARRETO", ctx(contatos));
    expect(r.claro).toBeNull();
    expect(r.candidatos).toHaveLength(2);
  });

  it("nunca sugere quem está marcado como do time nem quem foi excluído", () => {
    const contatos = [contato("n1", "Nelson Pedroza", "", "Parceiro", { do_time: true }), contato("n2", "Nelson Pedroza", "", "Parceiro", { removido_em: "2026-10-01" })];
    expect(candidatosDoCodigo("CONVIDADO_NELSON_PEDROZA", ctx(contatos)).candidatos).toEqual([]);
  });

  it("código só com empresa (SCOPO100) acha a empresa", () => {
    const r = candidatosDoCodigo("SCOPO100", ctx([contato("s", "Marina Costa", "Scopo", "Parceiro")]));
    expect(r.candidatos[0]).toMatchObject({ id: "s", motivos: ["empresa Scopo", "perfil Parceiro"] });
  });
});

describe("quem usou o código e o texto do cadastro", () => {
  const usos = [
    { chave: "1", codigo: "CONVIDADO_CAIO_TAG", nome: "Isabelle Nascimento", whatsapp: "(84) 99111-0001", turma: "13/10", usado_em: "2026-10-10T10:00:00Z" },
    { chave: "2", codigo: "convidado_caio_tag", nome: "Gabriel Revoredo", whatsapp: "(84) 99111-0002", turma: "13/10", usado_em: "2026-10-10T11:00:00Z" },
    { chave: "3", codigo: "CONVIDADO_CAIO_TAG", nome: "Debora Arruda", whatsapp: "(84) 99111-0003", turma: "15/10", usado_em: "2026-10-12T10:00:00Z" },
    { chave: "4", codigo: "CONVIDADO_CAIO_TAG", nome: "Pedro Faltou", whatsapp: "(84) 99111-0004", turma: "15/10", usado_em: "2026-10-12T10:00:00Z" },
    { chave: "5", codigo: "CONVIDADO_CAIO_TAG", nome: "Caio Santos", whatsapp: "(84) 99999-1234", turma: "13/10", usado_em: "2026-10-09T10:00:00Z" },
  ];
  const presencas = [
    { data: "2026-10-13", nome: "Isabelle Nascimento", whatsapp: "84991110001", fonte: "acesso" as const },
    { data: "2026-10-13", nome: "Gabriel Revoredo", whatsapp: "84991110002", fonte: "acesso" as const },
    { data: "2026-10-15", nome: "Debora Arruda", whatsapp: "84991110003", fonte: "acesso" as const },
    { data: "2026-10-13", nome: "Caio Santos", whatsapp: "84999991234", fonte: "acesso" as const },
  ];

  it("conta os convidados sem o próprio dono e diz quem veio em cada dia", () => {
    const r = resumoDoCodigo("CONVIDADO_CAIO_TAG", usos, presencas, { nome: "Caio Santos", telefone: "(84) 99999-1234" });
    expect(r.total).toBe(4);
    expect(seloDono("CONVIDADO_CAIO_TAG", r)).toBe("Dono do código CONVIDADO_CAIO_TAG: 4 convidados, 3 vieram");
    expect(porQueParceiro("CONVIDADO_CAIO_TAG", r)).toBe(
      "Repassou o código CONVIDADO_CAIO_TAG: 3 convidados vieram ao workshop (Isabelle Nascimento e Gabriel Revoredo em 13/10, Debora Arruda em 15/10).");
  });

  it("ninguém veio ainda", () => {
    expect(porQueParceiro("convidado_x", { total: 2, vieram: [] })).toBe("Repassou o código CONVIDADO_X: 2 pessoas se inscreveram no workshop com ele.");
  });
});

describe("telefone", () => {
  it("aceita com DDD, 10 ou 11 números, e tira o 55 do país", () => {
    expect(validarTelefone("(84) 98836-9032")).toMatchObject({ estado: "ok", formatado: "(84) 98836-9032" });
    expect(validarTelefone("+55 84 98836-9032")).toMatchObject({ estado: "ok", formatado: "(84) 98836-9032" });
    expect(validarTelefone("5584988369032").formatado).toBe("(84) 98836-9032");
    expect(validarTelefone("(84) 3211-4455")).toMatchObject({ estado: "ok", formatado: "(84) 3211-4455" });
  });
  it("(55) 84991-3457 é telefone incompleto", () => {
    expect(validarTelefone("(55) 84991-3457")).toMatchObject({ estado: "incompleto", motivo: "falta um número" });
  });
  it("sem DDD, curto, de teste ou vazio", () => {
    expect(validarTelefone("98836-9032").estado).toBe("incompleto");
    expect(validarTelefone("(84) 9883").estado).toBe("incompleto");
    expect(validarTelefone("(84) 99999-9999").estado).toBe("incompleto");
    expect(validarTelefone("").estado).toBe("vazio");
  });
});

describe("dado que falta, achado no admin ou no questionário", () => {
  const usos = [
    { nome: "Francisco Queiroz Neto", email: "chico@ecomp.com", whatsapp: "(84) 98836-9032", empresa: "Grupo Ecomp · Diretor" },
    { nome: "Outra Pessoa", email: "x@y.com", whatsapp: "(84) 99000-0000", empresa: "Nada" },
    { nome: "Ana Lima", email: "", whatsapp: "(84) 3211-0000", empresa: "", whatsapp_questionario: "(84) 98111-2222" },
  ];
  const regs = registrosDoSite(usos);

  it("sem telefone no CRM: acha o WhatsApp pelo nome e sobrenome", () => {
    const s = sugerirDados({ nome: "Francisco Queiroz", telefone: "", email: "", empresa: "Grupo Ecomp", cargo: "" }, regs);
    expect(s.find((x) => x.campo === "telefone")).toMatchObject({ valor: "(84) 98836-9032", texto: "WhatsApp encontrado no admin: (84) 98836-9032" });
    expect(s.map((x) => x.campo).sort()).toEqual(["cargo", "email", "telefone"]);
  });

  it("apelido com a mesma empresa (Chico / E Comp) também casa", () => {
    const s = sugerirDados({ nome: "Chico", telefone: "Sem telefone", email: "", empresa: "E Comp", cargo: "" }, regs);
    expect(s.find((x) => x.campo === "telefone")?.valor).toBe("(84) 98836-9032");
    expect(s.find((x) => x.campo === "nome")?.valor).toBe("Francisco Queiroz Neto");
  });

  it("telefone incompleto também recebe sugestão; o WhatsApp do questionário conta", () => {
    const s = sugerirDados({ nome: "Ana Lima", telefone: "(55) 84991-3457", email: "", empresa: "", cargo: "" }, regs);
    const tels = s.filter((x) => x.campo === "telefone");
    // Dois números diferentes (admin e questionário): não sugere nenhum.
    expect(tels).toEqual([]);
  });

  it("só o primeiro nome igual, sem sobrenome nem empresa: não sugere", () => {
    expect(sugerirDados({ nome: "Francisco Lopes", telefone: "", email: "", empresa: "Padaria", cargo: "" }, regs)).toEqual([]);
  });
});

describe("quem é do time", () => {
  it("empresa Weevo, Grupo SB ou teste, no CRM ou no admin", () => {
    expect(pareceDoTime({ nome: "Igor Freire", telefone: "", email: "", empresa: "Weevo", cargo: "" })).toBe("empresa Weevo");
    const regs = registrosDoSite([{ nome: "Vinicius Godoy", email: "", whatsapp: "(84) 98000-1111", empresa: "Grupo SB · Dev" }]);
    expect(pareceDoTime({ nome: "Vinicius Godoy", telefone: "", email: "", empresa: "", cargo: "" }, regs)).toBe("empresa Grupo SB no admin");
    expect(pareceDoTime({ nome: "Ana", telefone: "", email: "ana@weevoedu.com", empresa: "", cargo: "" })).toBe("e-mail weevoedu.com");
    expect(pareceDoTime({ nome: "Ana", telefone: "", email: "", empresa: "Sebrae", cargo: "" })).toBeNull();
  });
});

describe("cadastros duplicados", () => {
  const dup = (id: string, nome: string, empresa: string, extra: Partial<ContatoDuplicado> = {}): ContatoDuplicado =>
    ({ id, nome, empresa, telefone: "", email: "", cargo: "", status: "Foi ao workshop", ...extra });

  it("empresa parecida", () => {
    expect(empresaParecida("Fly Sales", "FlySales")).toBe(true);
    expect(empresaParecida("E Comp", "Grupo Ecomp")).toBe(true);
    expect(empresaParecida("Srtart Clean", "ChatClean")).toBe(true);
    expect(empresaParecida("Tag", "Padaria Boa")).toBe(false);
  });

  it("os casos reais: Rilayne/Rila Alves, Chico/Francisco, Albert/Albert Vale", () => {
    const lista = [
      dup("r1", "Rilayne", "Fly Sales"), dup("r2", "Rila Alves", "FlySales"), dup("r3", "Rilayne", "Fly Sales"),
      dup("c1", "Chico", "E Comp"), dup("c2", "Francisco Queiroz Neto", "Grupo Ecomp"),
      dup("a1", "Albert", "Srtart Clean"), dup("a2", "Albert Vale", "ChatClean"),
      dup("x1", "Francisco Lopes", "Padaria"), dup("x2", "Rita Sales", "Fly Sales"),
    ];
    const m = possiveisDuplicados(lista);
    expect(m.get("r1")!.map((d) => d.outro).sort()).toEqual(["r2", "r3"]);
    expect(m.get("r2")!.map((d) => d.outro).sort()).toEqual(["r1", "r3"]);
    expect(m.get("c1")).toEqual([{ outro: "c2", motivo: "apelido do mesmo nome e empresa parecida" }]);
    expect(m.get("a1")).toEqual([{ outro: "a2", motivo: "mesmo primeiro nome e empresa parecida" }]);
    // Mesmo apelido sem empresa parecida não é duplicado; nem nome diferente com a mesma empresa.
    expect(m.has("x1")).toBe(false);
    expect(m.has("x2")).toBe(false);
  });

  it("mesmo telefone (8 últimos dígitos), menos número usado por muita gente; par ignorado sai", () => {
    const lista = [dup("t1", "Chico", "", { telefone: "84988369032" }), dup("t2", "Francisco Neto", "", { telefone: "(84) 98836-9032" })];
    expect(possiveisDuplicados(lista).get("t1")).toEqual([{ outro: "t2", motivo: "mesmo telefone" }]);
    expect(possiveisDuplicados(lista, new Set(["t1|t2"])).size).toBe(0);
    const muitos = ["a", "b", "c", "d"].map((id) => dup(id, `Pessoa ${id}`, "", { telefone: "(84) 99999-9993" }));
    expect(possiveisDuplicados(muitos).size).toBe(0);
  });

  it("fica quem tem mais dados; o outro passa o que falta", () => {
    const a = dup("c1", "Chico", "E Comp", { status: "Se inscreveu no workshop" });
    const b = dup("c2", "Francisco Queiroz Neto", "Grupo Ecomp", { telefone: "(84) 98836-9032", email: "chico@ecomp.com", ponto_contato: "Walter Danilo" });
    const [fica, sai] = quemFica(a, b);
    expect(fica.id).toBe("c2");
    expect(previaJuntar(fica, sai)).toEqual(["histórico, presenças e indicados"]);
    expect(previaJuntar(a, b)).toEqual(["WhatsApp (84) 98836-9032", "nome completo Francisco Queiroz Neto", "e-mail chico@ecomp.com", "ponto de contato Walter Danilo", "etapa \"Foi ao workshop\"", "histórico, presenças e indicados"]);
    // Anfitrião cadastrado sempre fica.
    expect(quemFica(a, b, new Set(["c1"]))[0].id).toBe("c1");
  });

  it("nunca leva para frente quem está numa saída do funil", () => {
    const fica = dup("f", "Ana Lima", "X", { status: "Não tem interesse", telefone: "(84) 98836-9032" });
    const sai = dup("s", "Ana Lima", "X", { status: "Já indicou pessoas" });
    expect(previaJuntar(fica, sai).some((t) => t.startsWith("etapa"))).toBe(false);
  });
});
