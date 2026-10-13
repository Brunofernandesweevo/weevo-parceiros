import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import {
  Contato, DEFAULT_TPL1, DEFAULT_TPL2, SEMP, TODOS, contadores, contagemPontos, filtrar, firstName,
  genCupom, linhasExport, opcoesPonto, paraCSV, paraTSV, phoneDigits, renderMsg, telefoneRepetido, waHtml,
  cleanEmpresa, idIndicacao, listaResponsaveis, noSistema, fmtWhen, STATUSES, converterStatus, SEM_PERFIL, rotuloPerfil, msgPedidoCupom, tabelaEtapas, msgAgradecimento, msgAgradecimentoVarios, juntarNomes,
} from "./regras";

const cfg = {
  tpl1: DEFAULT_TPL1,
  tpl2: DEFAULT_TPL2,
  data_evento: "07/10 (quarta-feira), às 16h",
  local: "Weevo, R. Lafayete Lamartine, 1945, Candelária, Natal/RN",
  link: "weevoedu.com",
};

function contato(p: Partial<Contato>): Contato {
  return {
    id: "x", nome: "Fulano de Tal", empresa: "", telefone: "", segmento: "", tipo: "Parceiro", nota: null,
    ponto_contato_original: "", ponto_contato: "", veio_workshop: false, status: "A contatar",
    status_atualizado_em: null, cupom: null, origem: "planilha", removido_em: null, ...p,
  };
}

const arnaud = contato({ id: "arnaud-silva-8525", nome: "Arnaud Silva", empresa: "ELITE Consultores", telefone: "(84) 99108-8525", cupom: "Convidado_Arnaud_Silva" });

describe("mensagens", () => {
  it("critério 3: convite do Arnaud sai igual ao modelo, sem linha em branco duplicada", () => {
    const m = renderMsg(arnaud, 1, cfg);
    expect(m.startsWith("Oi, Arnaud! Tudo bem?\n\nSeparei")).toBe(true);
    expect(m).toContain("da Weevo, a escola de IA para negócios do Grupo SB.");
    expect(m).toContain("algumas pessoas. Mais pra frente quero conversar com você sobre uma possível parceria, mas antes faço questão que você conheça nosso trabalho de perto.\n\nTopa vir?");
    expect(m).not.toContain("[[");
    expect(m).not.toMatch(/\n\s*\n\s*\n/);
  });

  it("quem não é Parceiro recebe o convite sem a frase da parceria", () => {
    for (const tipo of ["Cliente", ""]) {
      const m = renderMsg({ ...arnaud, tipo }, 1, cfg);
      expect(m).not.toContain("parceria");
      expect(m).not.toContain("[[");
      expect(m).toContain("estou convidando pessoalmente algumas pessoas.\n\nTopa vir?");
    }
  });

  it("[[parceiro:]] funciona com ou sem espaço e ignora maiúsculas", () => {
    const t = { ...cfg, tpl1: "Oi.[[parceiro:Parceria.]]\n[[PARCEIRO: Linha]]\nFim" };
    expect(renderMsg(arnaud, 1, t)).toBe("Oi. Parceria.\n Linha\nFim");
    expect(renderMsg({ ...arnaud, tipo: "Cliente" }, 1, t)).toBe("Oi.\n\nFim");
  });

  it("critério 4: detalhes sem cupom escondem a frase de inscrição", () => {
    const m = renderMsg({ ...arnaud, cupom: null }, 2, cfg);
    expect(m).not.toContain("inscrição");
    expect(m).not.toContain("[[");
    expect(m).not.toMatch(/\n\s*\n\s*\n/);
    expect(m).toBe("Que bom, Arnaud! Seguem os detalhes:\n\n*Data:* 07/10 (quarta-feira), às 16h\n*Local:* Weevo, R. Lafayete Lamartine, 1945, Candelária, Natal/RN\n\nTe espero lá!");
  });

  it("detalhes com cupom mostram link e cupom", () => {
    expect(renderMsg(arnaud, 2, cfg)).toContain("Faça sua inscrição em weevoedu.com e use o cupom *Convidado_Arnaud_Silva*. Ele zera o valor do ingresso.");
  });

  it("data vazia vira 'a definir' e variável desconhecida fica como está", () => {
    const m = renderMsg(arnaud, 1, { ...cfg, data_evento: " ", tpl1: "{data} {xyz} {empresa}" });
    expect(m).toBe("a definir {xyz} ELITE Consultores");
  });

  it("primeiro nome normaliza tudo maiúsculo ou minúsculo", () => {
    expect(firstName("JOÃO DA SILVA")).toBe("João");
    expect(firstName("maria clara")).toBe("Maria");
    expect(firstName("McDonald Silva")).toBe("McDonald");
  });

  it("empresa vazia, None, - e travessão somem", () => {
    for (const e of ["", "None", "-", "—"]) expect(cleanEmpresa(e)).toBe("");
  });

  it("prévia converte *negrito* e escapa HTML", () => {
    expect(waHtml("*oi* <b>")).toBe("<b>oi</b> &lt;b&gt;");
  });
});

describe("WhatsApp", () => {
  it("normaliza número", () => {
    expect(phoneDigits("(84) 99108-8525")).toBe("5584991088525");
    expect(phoneDigits("+55 84 99108-8525")).toBe("5584991088525");
    expect(phoneDigits("8432221111")).toBe("558432221111");
    expect(phoneDigits("99108-8525")).toBe("991088525");
    expect(phoneDigits("")).toBe("");
  });
});

describe("cupom e indicação", () => {
  it("critério 8: Maria Teste Souza gera Convidado_Maria_Souza", () => {
    expect(genCupom("Maria Teste Souza", new Set())).toBe("Convidado_Maria_Souza");
  });
  it("sufixos de família usam o penúltimo nome", () => {
    expect(genCupom("José Carlos Filho", new Set())).toBe("Convidado_Jose_Carlos");
    expect(genCupom("José Filho", new Set())).toBe("Convidado_Jose_Filho");
  });
  it("nome de uma palavra e repetidos", () => {
    expect(genCupom("Cleiner", new Set())).toBe("Convidado_Cleiner");
    expect(genCupom("Ana Lima", new Set(["Convidado_Ana_Lima", "Convidado_Ana_Lima_2"]))).toBe("Convidado_Ana_Lima_3");
  });
  it("critério 8: telefone repetido é bloqueado pelos 8 últimos dígitos", () => {
    expect(telefoneRepetido("84 9 9108-8525", [arnaud])).toBe(true);
    expect(telefoneRepetido("(84) 99999-0000", [arnaud])).toBe(false);
    expect(telefoneRepetido("", [arnaud])).toBe(false);
    expect(telefoneRepetido("99108-8525", [{ ...arnaud, removido_em: "2026-10-01" }])).toBe(false);
  });
  it("prefixo do código pessoal (Cortesia Weevo)", () => {
    expect(genCupom("João da Silva Lima", new Set(), "Cortesia")).toBe("Cortesia_Joao_Lima");
    expect(genCupom("Maria Souza", new Set(["Cortesia_Maria_Souza"]), "Cortesia")).toBe("Cortesia_Maria_Souza_2");
  });
  it("id de indicação", () => {
    expect(idIndicacao("Maria Teste Souza", 36)).toBe("novo-mariatestesouza-10");
  });
});

describe("lista", () => {
  const base = [
    contato({ id: "a", nome: "Bruno", nota: 3, telefone: "1" }),
    contato({ id: "b", nome: "Ana", nota: 5 }),
    contato({ id: "c", nome: "Carla", nota: 5, telefone: "1", status: SEMP, status_atualizado_em: "2026-10-01T10:00:00Z" }),
    contato({ id: "d", nome: "Davi", tipo: "Cliente", nota: 5, telefone: "1" }),
    contato({ id: "e", nome: "Edu", tipo: "Cliente", status: "Foi ao workshop", status_atualizado_em: "2026-10-01T10:00:00Z" }),
    contato({ id: "f", nome: "Fabi", nota: 5, telefone: "1", veio_workshop: true }),
    contato({ id: "g", nome: "Gil", tipo: "", origem: "indicacao" }),
    contato({ id: "h", nome: "Hugo", removido_em: "2026-10-01T10:00:00Z" }),
  ];
  const f = { ponto: TODOS, status: "", nota: 0, busca: "", workshop: "", soComTelefone: false };

  it("quem aparece (noSistema) e ordenação", () => {
    expect(base.filter(noSistema).map((c) => c.id)).toEqual(["a", "b", "c", "d", "e", "f", "g"]);
    expect(filtrar(base, f).map((c) => c.id)).toEqual(["f", "b", "a", "d", "e", "g", "c"]);
  });

  it("ocultar quem veio, só com telefone, nota e busca", () => {
    expect(filtrar(base, { ...f, workshop: "nao" }).map((c) => c.id)).not.toContain("f");
    expect(filtrar(base, { ...f, workshop: "sim" }).map((c) => c.id)).toEqual(["f"]);
    expect(filtrar(base, { ...f, soComTelefone: true }).map((c) => c.id)).toEqual(["f", "a", "d", "c"]);
    expect(filtrar(base, { ...f, nota: 5 }).map((c) => c.id)).toEqual(["f", "b", "d", "c"]);
    expect(filtrar(base, { ...f, busca: "CARL" }).map((c) => c.id)).toEqual(["c"]);
  });

  it("busca: sem acento, por empresa e telefone, ignorando os outros filtros", () => {
    const l = [
      contato({ id: "1", nome: "Érika Santos", empresa: "Luza Joias", telefone: "(84) 99108-8525", ponto_contato: "Ana", veio_workshop: true }),
      contato({ id: "2", nome: "Erik Lima", empresa: "Clínica Sorriso", status: SEMP }),
      contato({ id: "3", nome: "Hugo", removido_em: "2026-10-02" }),
    ];
    const g = { ...f, ponto: "Bia", status: "Topou", workshop: "nao", soComTelefone: true, nota: 5 };
    expect(filtrar(l, { ...g, busca: "erika" }).map((c) => c.id)).toEqual(["1"]);
    expect(filtrar(l, { ...g, busca: "ERIK" }).map((c) => c.id)).toEqual(["1", "2"]);
    expect(filtrar(l, { ...g, busca: "clinica" }).map((c) => c.id)).toEqual(["2"]);
    expect(filtrar(l, { ...g, busca: "99108-8525" }).map((c) => c.id)).toEqual(["1"]);
    expect(filtrar(l, { ...g, busca: "8525" }).map((c) => c.id)).toEqual(["1"]);
    expect(filtrar(l, { ...g, busca: "hugo" })).toEqual([]);
    expect(filtrar(l, { ...g, busca: "123" })).toEqual([]);
  });

  it("filtro de perfil", () => {
    expect(filtrar(base, { ...f, perfil: "Cliente" }).map((c) => c.id)).toEqual(["d", "e"]);
    expect(filtrar(base, { ...f, perfil: SEM_PERFIL }).map((c) => c.id)).toEqual(["g"]);
    expect(filtrar(base, { ...f, perfil: "Parceiro" }).length).toBe(4);
    expect(rotuloPerfil("Cliente")).toBe("Potencial cliente");
    expect(rotuloPerfil("")).toBe("Nenhum perfil");
  });

  it("contadores", () => {
    expect(contadores(filtrar(base, f))).toEqual({ contatos: 7, contatados: 1, interessados: 1, inscritos: 1, vieram: 1, indicaram: 0, semPerfil: 1 });
  });

  it("critério 7: trocar o ponto move o card e atualiza as contagens", () => {
    const l = base.map((c) => ({ ...c, ponto_contato: "Rai Firmo" }));
    l[0] = { ...l[0], ponto_contato: "Pedro Galvão" };
    expect(contagemPontos(l)).toEqual({ total: 7, opcoes: [["Rai Firmo", 6], ["Pedro Galvão", 1]] });
    expect(filtrar(l, { ...f, ponto: "Pedro Galvão" }).map((c) => c.id)).toEqual(["a"]);
    l[0] = { ...l[0], ponto_contato: "" };
    expect(contagemPontos(l).opcoes).toEqual([["Rai Firmo", 6], ["Sem ponto de contato", 1]]);
  });

  it("responsáveis: ignora Verificar e Outros, mas mostra valor atual fora da lista", () => {
    const l = [contato({ ponto_contato: "Verificar" }), contato({ ponto_contato: "Zé" })];
    const r = listaResponsaveis(["Rai Firmo", "Álvaro"], l);
    expect(r).toEqual(["Álvaro", "Rai Firmo", "Zé"]);
    expect(opcoesPonto("Verificar", r)[0]).toBe("Verificar");
  });
});

describe("tabela de etapas por ponto de contato", () => {
  const l = [
    contato({ id: "1", ponto_contato: "Ana", status: "A contatar" }),
    contato({ id: "2", ponto_contato: "Ana", status: "Foi ao workshop" }),
    contato({ id: "3", ponto_contato: "Bia", status: "Foi ao workshop", tipo: "Cliente" }),
    contato({ id: "4", ponto_contato: "", status: "A contatar" }),
    contato({ id: "5", ponto_contato: "", status: "A contatar" }),
    contato({ id: "6", ponto_contato: "", status: "A contatar" }),
    contato({ id: "7", ponto_contato: "Ana", status: "Topou", removido_em: "2026-10-02" }),
  ];
  it("conta por ponto e etapa, com total geral e sem ponto por último", () => {
    const { linhas, geral } = tabelaEtapas(l);
    expect(linhas.map((x) => [x.ponto, x.total])).toEqual([["Ana", 2], ["Bia", 1], ["Sem ponto de contato", 3]]);
    expect(linhas[0].porEtapa).toEqual({ "A contatar": 1, "Foi ao workshop": 1 });
    expect(geral).toEqual({ ponto: "Total", total: 6, porEtapa: { "A contatar": 4, "Foi ao workshop": 2 } });
  });
  it("filtra por perfil", () => {
    expect(tabelaEtapas(l, "Cliente").linhas.map((x) => x.ponto)).toEqual(["Bia"]);
  });
});

describe("pedido de cupom", () => {
  it("monta a mensagem para o Raí sem linhas vazias", () => {
    const m = msgPedidoCupom(contato({ nome: "Maria Teste Souza", telefone: "(84) 98888-7777", tipo: "Parceiro", nota: 4, ponto_contato: "Tuanne Mariz", cupom: "Convidado_Maria_Souza", empresa: "-" }));
    expect(m).toBe([
      "Oi, Raí! Cadastrei uma nova indicação no sistema de convites. Pode criar o cupom?",
      "",
      "*Nome:* Maria Teste Souza",
      "*Telefone:* (84) 98888-7777",
      "*Perfil:* Parceiro",
      "*Possibilidade:* 4 de 5",
      "*Ponto de contato:* Tuanne Mariz",
      "*Cupom sugerido:* Convidado_Maria_Souza",
    ].join("\n"));
  });
});

describe("etapas", () => {
  it("lista de etapas na ordem pedida (funil v2)", () => {
    expect(STATUSES).toEqual([
      "A contatar", "Primeira mensagem enviada", "Aceitou o convite", "Se inscreveu no workshop", "Foi ao workshop",
      "Interessado em parceria", "Anfitrião ativo", "Já indicou pessoas", "Indicado comprou a imersão",
      "Faltou ao workshop", "Não tem interesse", "Não tem perfil para parceria nem para cliente",
    ]);
  });
  it("funil: cada contador inclui as etapas seguintes, mas não as saídas", () => {
    const l = STATUSES.map((st, i) => contato({ id: String(i), status: st }));
    expect(contadores(l)).toEqual({ contatos: 12, contatados: 10, interessados: 7, inscritos: 6, vieram: 5, indicaram: 2, semPerfil: 1 });
  });
  it("converte as etapas antigas", () => {
    expect(converterStatus("Mensagem enviada")).toBe("Primeira mensagem enviada");
    expect(converterStatus("Topou")).toBe("Aceitou o convite");
    expect(converterStatus("Demonstrou interesse")).toBe("Aceitou o convite");
    expect(converterStatus("Continuou indicando")).toBe("Já indicou pessoas");
    expect(converterStatus("Não topou")).toBe("Não tem interesse");
    expect(converterStatus("Sem potencial de parceria")).toBe(SEMP);
    expect(converterStatus("A contatar")).toBe("A contatar");
    expect(converterStatus("")).toBe("A contatar");
    for (const st of Object.values({ a: converterStatus("Respondeu"), b: converterStatus("Reunião marcada") })) expect(STATUSES).toContain(st);
  });
});

describe("exportação", () => {
  it("critério 10: 9 colunas na ordem", () => {
    const rows = [
      contato({ nome: "Ana", status: "Se inscreveu no workshop", status_atualizado_em: "2026-10-01T18:20:00Z", cupom: "C1" }),
      contato({ nome: "Bia", ponto_contato_original: "X", ponto_contato: "Y" }),
      contato({ nome: "Caio" }),
    ];
    const tsv = paraTSV(linhasExport(rows)).split("\n");
    expect(tsv[0]).toBe("Nome\tEmpresa\tTelefone\tPonto de contato\tCupom\tStatus\tData\tNova indicação\tPonto alterado");
    expect(tsv.length).toBe(3);
    expect(tsv[1].split("\t")).toEqual(["Ana", "", "", "", "C1", "Se inscreveu no workshop", "01/10 15:20", "", ""]);
    expect(tsv[2].split("\t")[8]).toBe("Sim");
    expect(paraCSV(linhasExport(rows)).startsWith("﻿Nome;Empresa")).toBe(true);
  });
  it("datas no fuso de São Paulo", () => {
    expect(fmtWhen("2026-10-01T02:30:00Z")).toBe("30/09 23:30");
  });
});

// Confere os números da carga (item 9.5 do PRD) direto no arquivo de seed, quando ele existir.
const SEED = "seed/contatos.json";
describe.runIf(existsSync(SEED))("seed", () => {
  const dados: Contato[] = existsSync(SEED) ? JSON.parse(readFileSync(SEED, "utf8")) : [];
  it("números de conferência", () => {
    expect(dados.length).toBe(1051);
    expect(dados.filter((c) => c.tipo === "Parceiro").length).toBe(196);
    expect(dados.filter((c) => c.veio_workshop).length).toBe(167);
    expect(dados.filter((c) => !c.cupom).length).toBe(8);
  });
  it("critério 2: Pedro Galvão sem quem veio ao workshop", () => {
    const rows = filtrar(dados, { ponto: "Pedro Galvão", status: "", nota: 0, busca: "", workshop: "nao", soComTelefone: false });
    console.log("Pedro Galvão:", contadores(rows), rows.slice(0, 3).map((c) => c.nome));
    expect(rows.length).toBeGreaterThan(0);
  });
});

describe("agradecimento a quem convidou", () => {
  it("agradece o ponto de contato e lista quem mais ele levou ao workshop", () => {
    const lista = [
      contato({ id: "1", nome: "Ana Lima", empresa: "Loja A", ponto_contato: "Rai Firmo", status: "Foi ao workshop" }),
      contato({ id: "2", nome: "Bia Souza", ponto_contato: "Rai Firmo", status: "Anfitrião ativo" }),
      contato({ id: "3", nome: "Caio", ponto_contato: "Rai Firmo", status: "Aceitou o convite" }),
      contato({ id: "4", nome: "Duda", ponto_contato: "Igor Freire", status: "Foi ao workshop" }),
    ];
    const m = msgAgradecimento(lista[0], lista);
    expect(m.startsWith("Oi, Rai! Passando para agradecer: Ana, da Loja A, esteve no workshop")).toBe(true);
    expect(m).toContain("já são 2 pessoas que você levou ao workshop (Bia também foi)");
    expect(m).toContain("Assim que tivermos mais cupons disponíveis, te enviamos.");
    expect(m).not.toContain("nome da pessoa");
    expect(m).not.toContain("—");
  });

  it("sem outras pessoas, não fala em total", () => {
    const c = contato({ id: "1", nome: "Ana", ponto_contato: "Igor Freire", status: "Foi ao workshop" });
    expect(msgAgradecimento(c, [c])).not.toContain("já são");
  });

  it("junta nomes em português", () => {
    expect(juntarNomes(["Ana"])).toBe("Ana");
    expect(juntarNomes(["Ana", "Bia", "Caio"])).toBe("Ana, Bia e Caio");
  });
});

describe("agradecimento por vários convidados", () => {
  it("um convidado: mesmo jeito do agradecimento individual", () => {
    const m = msgAgradecimentoVarios("Igor Freire", [{ nome: "Ana Souza", empresa: "Contábil X" }]);
    expect(m).toContain("Oi, Igor! Passando para agradecer: Ana, da Contábil X, esteve no workshop");
    expect(m).not.toContain("Ao todo");
  });
  it("até 4 convidados vão na mesma frase, com a empresa", () => {
    const m = msgAgradecimentoVarios("Igor", [{ nome: "Ana Souza", empresa: "X" }, { nome: "Bia Lima", empresa: "" }, { nome: "Caio", empresa: "Y" }], 5);
    expect(m).toContain("Ana (X), Bia e Caio (Y) estiveram no workshop");
    expect(m).toContain("Ao todo, já são 5 pessoas");
  });
  it("5 ou mais viram lista e o anfitrião vê os códigos livres", () => {
    const pessoas = ["Ana", "Bia", "Caio", "Davi", "Eva"].map((nome) => ({ nome, empresa: "" }));
    const m = msgAgradecimentoVarios("Thereza", pessoas, 5, 2);
    expect(m).toContain("5 pessoas que você convidou estiveram no workshop");
    expect(m).toContain("• Eva");
    expect(m).toContain("Você ainda tem 2 códigos disponíveis");
    expect(m).not.toMatch(/—|gratuit/i);
  });
});
