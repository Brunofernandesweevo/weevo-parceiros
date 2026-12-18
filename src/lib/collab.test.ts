import { describe, expect, it } from "vitest";
import {
  ETAPAS, ORDEM, alertas, chavePessoa, dataISO, diasUteisDesde, etapaDaPlanilha, linkWhats, mensagensDaEtapa, mesclarLinha,
  montarMensagem, proximaEtapa, rotuloD, type Mensagem, type Parceiro, lerMeta, META_PADRAO, dadosDaRepeticao, mesmaPessoa, possiveisRepetidos, passosPorPop, ETAPA, mudarItens, passosDoCard, progresso, inscritosNoCard, mesDe, mudarMes, rotuloMes, resumoDoMes, vieramNoTotal, serieMensal, ultimosMeses, usosDoParceiro, mesDoUso, donoDoCupom, codigoValido, linhaVazia, contrapartidaAntiga, minimoDoCard, faltaNoAcordo, horaInicio, normalizarInstagram, normalizarSite } from "./collab";

const agora = new Date("2026-11-27T15:00:00Z"); // sexta-feira

function parceiro(extra: Partial<Parceiro> = {}): Parceiro {
  return {
    id: "1", nome: "Carlos Lima", empresa: "NTW", whatsapp: "(84) 99107-3249", segmento: "", motivacao: "A descobrir",
    quem_aborda: "Bruno", forma_abordagem: "", etapa: "a_abordar", etapa_desde: "2026-11-27T10:00:00Z", resposta: "",
    abordado_em: null, data_collab: null, hora_collab: "", contrapartida: "", cupom: "", lp_url: "", inscritos: null,
    presentes: null, observacao: "", por_que: "", nota: null, checklist: {}, motivo_saida: "", origem: "sistema",
    criado_em: "2026-11-27T10:00:00Z", atualizado_em: "", atualizado_por: "", ...extra,
  };
}

describe("etapas do POP", () => {
  it("tem as etapas na ordem do funil, de a abordar ao concluído", () => {
    expect(ORDEM[0]).toBe("a_abordar");
    expect(ORDEM.at(-1)).toBe("concluido");
    expect(proximaEtapa("kit")).toBe("presenca");
    expect(proximaEtapa("concluido")).toBeNull();
    for (const e of ETAPAS) expect(new Set(e.passos.map((p) => p.id)).size).toBe(e.passos.length);
  });
});

describe("mensagens", () => {
  it("troca {nome} pelo primeiro nome e {remetente} por quem aborda, como na planilha", () => {
    expect(montarMensagem("Oi, {nome}! Aqui é o {remetente}.", { nome: "CARLOS MEDEIROS", quem_aborda: "Raí" })).toBe("Oi, Carlos! Aqui é o Raí.");
  });
  it("põe a escolhida no card primeiro, depois a padrão", () => {
    const m = (forma: string, padrao = false, etapa = "a_abordar"): Mensagem => ({ id: 1, forma, etapa, texto: "", padrao, ordem: 0 });
    const lista = [m("B"), m("A", true), m("C", false, "abordado")];
    expect(mensagensDaEtapa(lista, "a_abordar").map((x) => x.forma)).toEqual(["A", "B"]);
    expect(mensagensDaEtapa(lista, "a_abordar", "B").map((x) => x.forma)).toEqual(["B", "A"]);
  });
  it("monta o link do WhatsApp com DDI 55", () => {
    expect(linkWhats("(84) 99107-3249", "oi")).toBe("https://wa.me/5584991073249?text=oi");
    expect(linkWhats("", "oi")).toBe("");
  });
});

describe("prazos e alertas (POP, seção 09)", () => {
  it("conta só dias úteis", () => {
    expect(diasUteisDesde("2026-11-25", agora)).toBe(2); // qua → sex
    expect(diasUteisDesde("2026-11-21", agora)).toBe(5); // sáb → sex
  });
  it("mostra D-n, D0 e D+n", () => {
    expect(rotuloD("2026-12-07", agora)).toBe("D-10");
    expect(rotuloD("2026-11-27", agora)).toBe("D0 (hoje)");
    expect(rotuloD("2026-11-26", agora)).toBe("D+1");
  });
  it("avisa a 1ª mensagem atrasada depois de 2 dias úteis", () => {
    expect(alertas(parceiro({ etapa_desde: "2026-11-26T10:00:00Z" }), agora)).toEqual([]);
    expect(alertas(parceiro({ etapa_desde: "2026-11-25T10:00:00Z" }), agora)[0].texto).toMatch(/1ª mensagem/);
  });
  it("avisa grupo, divulgação e D-7 abaixo do mínimo no kit (v1.11: sem o alerta do post no D-10)", () => {
    const p = parceiro({ etapa: "kit", data_collab: "2026-12-04", inscritos: 9, checklist: { kit_entregue: "x" } });
    expect(alertas(p, agora).map((a) => a.texto)).toEqual(["Inscritos sem grupo no WhatsApp", "D-7 com menos de 15 inscritos: plano B"]);
    const outro = { ...p, empresa: "Empresa X", inscritos: 19, checklist: { kit_entregue: "x", grupo_inscritos: "x" } };
    expect(alertas(outro, agora).map((a) => a.texto)).toEqual(["Grupo dos inscritos sem a divulgação", "D-7 com menos de 20 inscritos: plano B"]);
    expect(alertas({ ...outro, inscritos: 20, checklist: { ...outro.checklist, divulgacao: "x" } }, agora)).toEqual([]);
  });
  it("mínimo 20; NTW e Braga e Dantas seguem com 15 só na 1ª collab, até a decisão", () => {
    expect(minimoDoCard(parceiro({ empresa: "Empresa X" }))).toBe(20);
    expect(minimoDoCard(parceiro({ empresa: "Braga & Dantas" }))).toBe(15);
    expect(minimoDoCard(parceiro())).toBe(15);
    expect(minimoDoCard(parceiro({ rodada: 2 }))).toBe(20);
  });
  it("avisa data fechada sem sala e D+1 sem relatório", () => {
    expect(alertas(parceiro({ etapa: "acordo", data_collab: "2026-12-20" }), agora)[0].texto).toBe("Data fechada sem sala reservada");
    expect(alertas(parceiro({ etapa: "pos", data_collab: "2026-11-26" }), agora)[0].texto).toBe("D+1 sem relatório ao parceiro");
    expect(alertas(parceiro({ etapa: "pos", data_collab: "2026-11-26", checklist: { relatorio: "x" } }), agora)).toEqual([]);
  });
  it("avisa reunião aceita há 7 dias sem data", () => {
    expect(alertas(parceiro({ etapa: "reuniao", etapa_desde: "2026-11-19T10:00:00Z" }), agora)[0].texto).toMatch(/sem data/);
    expect(alertas(parceiro({ etapa: "reuniao", etapa_desde: "2026-11-24T10:00:00Z" }), agora)).toEqual([]);
  });
});

describe("planilha → sistema", () => {
  it("reconhece datas da planilha", () => {
    expect(dataISO("24/11/2026")).toBe("2026-11-24");
    expect(dataISO("2026-11-24T03:00:00.000Z")).toBe("2026-11-24");
    expect(dataISO("")).toBe("");
  });
  it("usa os 8 últimos dígitos ou o nome como chave", () => {
    expect(chavePessoa("Carlos", "(84) 99107-3249")).toBe("91073249");
    expect(chavePessoa("Rafaela  Salés", "")).toBe("n:rafaela sales");
  });
  it("define a etapa pela linha: data da collab > abordado > a abordar", () => {
    expect(etapaDaPlanilha({ nome: "x" })).toBe("a_abordar");
    expect(etapaDaPlanilha({ nome: "x", abordado: "TRUE" })).toBe("abordado");
    expect(etapaDaPlanilha({ nome: "x", abordado: true, data_collab: "12/12/2026" })).toBe("acordo");
  });
  it("linha nova entra com todos os campos", () => {
    const p = mesclarLinha(null, { nome: "Carlos Lima", empresa: "NTW", whatsapp: "84991073249", abordado: "TRUE", abordado_em: "24/11/2026" });
    expect(p).toMatchObject({ nome: "Carlos Lima", empresa: "NTW", whatsapp: "84991073249", etapa: "abordado", abordado_em: "2026-11-24" });
  });
  it("não desfaz o que foi editado no sistema quando a planilha não mudou", () => {
    const primeira = mesclarLinha(null, { nome: "Carlos Lima", empresa: "NTW" });
    const atual = { etapa: "kit" as const, empresa: "NTW Contabilidade", planilha_ultimo: primeira.planilha_ultimo as Record<string, string> };
    const p = mesclarLinha(atual, { nome: "Carlos Lima", empresa: "NTW", observacao: "novo" });
    expect(p.empresa).toBeUndefined();
    expect(p.observacao).toBe("novo");
    expect(p.etapa).toBeUndefined(); // kit está à frente de a abordar: não volta
  });
  it("anda a etapa para a frente quando a planilha avança", () => {
    const p = mesclarLinha({ etapa: "abordado", planilha_ultimo: {} }, { nome: "x", abordado: true, data_collab: "12/12/2026" });
    expect(p.etapa).toBe("acordo");
    expect(mesclarLinha({ etapa: "descartado", planilha_ultimo: {} }, { nome: "x", abordado: true }).etapa).toBeUndefined();
  });
  it("não tira da planilha quem pediu para colocar para depois", () => {
    expect(mesclarLinha({ etapa: "depois", planilha_ultimo: {} }, { nome: "x", abordado: true, data_collab: "12/12/2026" }).etapa).toBeUndefined();
    expect(ORDEM).not.toContain("depois");
  });
});

describe("meta do topo do funil", () => {
  it("lê a meta guardada e cai na padrão quando falta ou vem errada", () => {
    expect(lerMeta({ quantidade: 5, ate: "2027-01-31" })).toEqual({ quantidade: 5, ate: "2027-01-31" });
    expect(lerMeta(null)).toEqual(META_PADRAO);
    expect(lerMeta({ quantidade: 0, ate: "31/01/2027" })).toEqual(META_PADRAO);
  });
});

describe("repetir a collab", () => {
  it("cria a próxima rodada na reunião de fechamento, com o contato e sem a data e o passo a passo", () => {
    const p = { id: "a1", nome: "Carlos Lima", empresa: "NTW", whatsapp: "(84) 99107-3249", segmento: "Contabilidade", motivacao: "Dinheiro",
      quem_aborda: "Bruno", forma_abordagem: "Workshop em Collab", contrapartida: "10% de comissão", cupom: "CONVIDADO_NTW", lp_url: "",
      nota: 4, por_que: "", data_collab: "2026-12-12", inscritos: 20, checklist: { sala: "x" }, observacao: "obs", rodada: 1 } as unknown as Parceiro;
    const r = dadosDaRepeticao(p);
    expect(r).toMatchObject({ nome: "Carlos Lima", whatsapp: "(84) 99107-3249", cupom: "CONVIDADO_NTW", etapa: "reuniao", rodada: 2, repete_de: "a1" });
    expect(r).not.toHaveProperty("data_collab");
    expect(r).not.toHaveProperty("checklist");
    expect(r).not.toHaveProperty("observacao");
    expect(dadosDaRepeticao({ ...p, id: "a2", rodada: 2 }).rodada).toBe(3);
    expect(r.contrapartida).toBe("10% de comissão");
    expect(contrapartidaAntiga("20% de desconto na Imersão")).toBe(true);
    expect(dadosDaRepeticao({ ...p, contrapartida: "20% de desconto na Imersão" }).contrapartida).toBe("");
  });
});

describe("mesma pessoa em dois cards", () => {
  it("pega o caso real Rilayne · Fly Sales e Rila Alves · FlySales", () => {
    expect(mesmaPessoa({ nome: "Rilayne", empresa: "Fly Sales" }, { nome: "Rila Alves", empresa: "FlySales", whatsapp: "(84) 99921-8458" }))
      .toBe("mesma empresa e nome parecido");
  });
  it("pega WhatsApp igual com formato diferente e nome igual sem acento", () => {
    expect(mesmaPessoa({ nome: "A", whatsapp: "5584999218458" }, { nome: "B", whatsapp: "(84) 99921-8458" })).toBe("mesmo WhatsApp");
    expect(mesmaPessoa({ nome: "José  Araújo" }, { nome: "jose araujo" })).toBe("mesmo nome");
  });
  it("não confunde sócios diferentes da mesma empresa", () => {
    expect(mesmaPessoa({ nome: "Wagner Melo", empresa: "Mansur Advogados" }, { nome: "Murilo Oliveira", empresa: "Mansur Advogados" })).toBeNull();
  });
  it("não conta a 2ª e a 3ª collab da mesma pessoa como repetido", () => {
    const lista = [
      { id: "1", nome: "Ana", whatsapp: "84999990000" },
      { id: "2", nome: "Ana", whatsapp: "84999990000", repete_de: "1" },
      { id: "3", nome: "Ana", whatsapp: "84999990000", repete_de: "2" },
      { id: "4", nome: "Ana Souza", whatsapp: "84999990000" },
    ];
    expect(possiveisRepetidos(lista[2], lista).map((x) => x.p.id)).toEqual(["4"]);
    expect(possiveisRepetidos({ nome: "Ana", whatsapp: "84 99999-0000" }, lista).map((x) => x.p.id)).toEqual(["1", "2", "3", "4"]);
  });
});

describe("passo a passo no formato do POP", () => {
  it("agrupa os passos de Parceiros a abordar nas etapas 1, 2 e 3 do POP", () => {
    expect(passosPorPop("a_abordar").map((g) => [g.n, g.passos.map((p) => p.id)])).toEqual([
      [1, ["motivacao"]], [2, ["icp"]], [3, ["forma", "enviar"]],
    ]);
  });
  it("toda coluna do POP tem pelo menos um passo em cada etapa e nenhum passo some", () => {
    for (const id of ["a_abordar", "abordado", "reuniao", "acordo", "kit", "presenca", "workshop", "pos"] as const) {
      const g = passosPorPop(id);
      for (const x of g) expect(x.passos.length).toBeGreaterThan(0);
      expect(g.flatMap((x) => x.passos).length).toBe(ETAPA[id].passos.length);
    }
    expect(passosPorPop("depois")).toEqual([]);
  });
});

describe("checklist editável em cada card", () => {
  const id = () => "novo1";

  it("adiciona item só na etapa do POP escolhida, começando da lista padrão", () => {
    const itens = mudarItens({}, "a_abordar", 3, { tipo: "adicionar", texto: "  Mandar áudio  " }, id);
    expect(itens["a_abordar:3"].map((s) => s.id)).toEqual(["forma", "enviar", "novo1"]);
    expect(itens["a_abordar:3"][2].texto).toBe("Mandar áudio");
    const grupos = passosPorPop("a_abordar", itens);
    expect(grupos.map((g) => g.editado)).toEqual([false, false, true]);
    expect(grupos[0].passos.map((s) => s.id)).toEqual(["motivacao"]);
  });

  it("edita mantendo o id (o que estava marcado continua marcado) e remove", () => {
    let itens = mudarItens(null, "abordado", 3, { tipo: "editar", id: "deck", texto: "Usar o deck certo" });
    expect(itens["abordado:3"].find((s) => s.id === "deck")?.texto).toBe("Usar o deck certo");
    itens = mudarItens(itens, "abordado", 3, { tipo: "remover", id: "respondeu" });
    const p = parceiro({ etapa: "abordado", checklist_itens: itens, checklist: { deck: "2026-11-27", respondeu: "2026-11-27" } });
    expect(passosDoCard(p).map((s) => s.id)).toEqual(["deck", "como_funciona", "reuniao_aceita"]);
    expect(progresso(p)).toEqual({ feitos: 1, total: 3 });
  });

  it("cópia da v1.10 guardada no card mostra o texto novo, mantém o que a pessoa escreveu e não repete o grupo", () => {
    const copia = { "kit:5": [
      { id: "cupom", texto: "Meu cupom", dono: "Bruno" }, { id: "post", texto: "Marketing publicou o post de divulgação (até D-10)", dono: "Marketing" },
      { id: "grupo_inscritos", texto: "Criar o grupo do WhatsApp com os inscritos", dono: "Márcio" }, { id: "x_1", texto: "Item meu" }] };
    const g = passosPorPop("kit", copia);
    expect(g[0].passos.map((s) => [s.id, s.texto, s.dono])).toEqual([
      ["cupom", "Meu cupom", "Márcio"], ["grupo_inscritos", "Criar o grupo do WhatsApp com o parceiro e os inscritos", "Márcio"], ["x_1", "Item meu", undefined]]);
    expect(g[1].passos.map((s) => s.id)).toEqual(["divulgacao", "pergunta_ia", "envios_grupo"]);
    const r = passosPorPop("reuniao", { "reuniao:4": [{ id: "escolheu", texto: "Parceiro escolheu a data e a contrapartida financeira (10% de comissão ou 20% de desconto na Imersão)" }] });
    expect(r[0].passos[0].texto).toContain("20% de crédito");
  });
  it("texto vazio não muda nada; voltar ao igual ao POP não guarda nada", () => {
    expect(mudarItens({}, "abordado", 3, { tipo: "adicionar", texto: "   " })).toEqual({});
    const um = mudarItens({}, "abordado", 3, { tipo: "adicionar", texto: "Extra" }, id);
    expect(mudarItens(um, "abordado", 3, { tipo: "remover", id: "novo1" })).toEqual({});
    expect(mudarItens(um, "abordado", 3, { tipo: "padrao" })).toEqual({});
  });

  it("não mexe nos itens de outra etapa nem no objeto original", () => {
    const antes = mudarItens({}, "reuniao", 4, { tipo: "adicionar", texto: "A" }, id);
    const copia = JSON.parse(JSON.stringify(antes));
    const depois = mudarItens(antes, "kit", 5, { tipo: "adicionar", texto: "B" }, () => "novo2");
    expect(antes).toEqual(copia);
    expect(Object.keys(depois).sort()).toEqual(["kit:5", "reuniao:4"]);
  });

  it("card sem nada editado segue o POP", () => {
    expect(passosDoCard(parceiro({ etapa: "abordado" })).map((s) => s.id)).toEqual(ETAPA.abordado.passos.map((s) => s.id));
  });
});

describe("inscritos no card", () => {
  it("mostra inscritos sobre as 25 vagas quando já faz sentido", () => {
    expect(inscritosNoCard(parceiro({ etapa: "kit", inscritos: 3 }))).toBe("3/25");
    expect(inscritosNoCard(parceiro({ etapa: "presenca" }))).toBe("0/25");
    expect(inscritosNoCard(parceiro({ etapa: "acordo", data_collab: "2026-12-20" }))).toBe("0/25");
    expect(inscritosNoCard(parceiro({ etapa: "abordado", inscritos: 2 }))).toBe("2/25");
  });
  it("não aparece antes de ter data ou inscritos", () => {
    expect(inscritosNoCard(parceiro({ etapa: "a_abordar" }))).toBeNull();
    expect(inscritosNoCard(parceiro({ etapa: "reuniao" }))).toBeNull();
  });
});

describe("parceiro padrão: controle do mês", () => {
  it("navega entre os meses, virando o ano", () => {
    expect(mesDe(new Date(2026, 11, 2))).toBe("2026-12");
    expect(mudarMes("2026-12", 1)).toBe("2027-01");
    expect(mudarMes("2027-01", -1)).toBe("2026-12");
    expect(rotuloMes("2026-03")).toBe("março de 2026");
  });

  it("soma oferecidos, convidados e quem veio só do mês escolhido", () => {
    const a = parceiro({ id: "a", padrao_desde: "2026-11-01T12:00:00Z" });
    const b = parceiro({ id: "b", padrao_desde: "2026-12-01T12:00:00Z" });
    const linhas = [
      { ...linhaVazia("a", "2026-12"), oferecido: true, convidados: 8, vieram: 5 },
      { ...linhaVazia("b", "2026-12"), convidados: 3 },
      { ...linhaVazia("a", "2026-11"), oferecido: true, convidados: 10, vieram: 7 },
    ];
    expect(resumoDoMes([a, b], linhas, "2026-12")).toEqual({ parceiros: 2, oferecidos: 1, convidados: 11, vieram: 5 });
    expect(vieramNoTotal("a", linhas)).toBe(12);
    expect(vieramNoTotal("b", linhas)).toBe(0);
  });

  it("monta os gráficos por mês, separando internos, externos e sem tipo", () => {
    expect(ultimosMeses("2027-02", 4)).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
    const a = parceiro({ id: "a", padrao_desde: "2026-11-01T12:00:00Z", padrao_tipo: "interno" });
    const b = parceiro({ id: "b", padrao_desde: "2026-11-01T12:00:00Z", padrao_tipo: "externo" });
    const c = parceiro({ id: "c", padrao_desde: null, padrao_tipo: "externo" }); // deixou de ser padrão
    const d = parceiro({ id: "d", padrao_desde: "2026-12-01T12:00:00Z" }); // sem tipo
    const linhas = [
      { ...linhaVazia("a", "2026-12"), convidados: 8, vieram: 5 },
      { ...linhaVazia("b", "2026-12"), convidados: 3, vieram: 1 },
      { ...linhaVazia("c", "2026-11"), convidados: 4, vieram: 4 },
      { ...linhaVazia("d", "2026-12"), convidados: 2 },
      { ...linhaVazia("apagado", "2026-12"), convidados: 99 },
    ];
    const [nov, dez] = serieMensal([a, b, c, d], linhas, ["2026-11", "2026-12"]);
    expect(nov.externo).toEqual({ convidados: 4, vieram: 4 });
    expect(nov.interno).toEqual({ convidados: 0, vieram: 0 });
    expect(dez.interno).toEqual({ convidados: 8, vieram: 5 });
    expect(dez.externo).toEqual({ convidados: 3, vieram: 1 });
    expect(dez.sem).toEqual({ convidados: 2, vieram: 0 });
  });
});

describe("cupons do parceiro", () => {
  it("acha os usos dos cupons do parceiro sem diferença de maiúscula, do mais novo ao mais velho", () => {
    const uso = (codigo: string, nome: string, usado_em: string | null, registrado_em = "2026-11-01T12:00:00Z") =>
      ({ codigo, nome, email: "", whatsapp: "", empresa: "", situacao: "", turma: "", usado_em, registrado_em });
    const p = parceiro({ id: "a", cupons: ["Convidados_Ana", "ANA10"] });
    const usos = [uso("convidados_ana", "Bia", "2026-11-10T12:00:00Z"), uso("ana10", "Caio", null, "2026-12-03T12:00:00Z"), uso("OUTRO", "Duda", "2026-12-01T12:00:00Z")];
    const meus = usosDoParceiro(p, usos);
    expect(meus.map((u) => u.nome)).toEqual(["Caio", "Bia"]);
    expect(meus.map(mesDoUso)).toEqual(["2026-12", "2026-11"]);
    expect(donoDoCupom("ana10", [p])?.id).toBe("a");
    expect(donoDoCupom("ana10", [p], "a")).toBeNull();
    expect(codigoValido("Convidados_Ana-2")).toBe(true);
    expect(codigoValido("tem espaço")).toBe(false);
  });
});

describe("dados das imagens de divulgação (migração 0036)", () => {
  it("lista o que falta na etapa 04 e usa a hora antiga enquanto a nova está vazia", () => {
    expect(faltaNoAcordo(parceiro({ empresa: "" }))).toEqual(["empresa", "artigo", "data", "hora de início", "hora de fim", "cupom", "landing page", "logo"]);
    const cheio = parceiro({ artigo: "A", data_collab: "2026-12-20", hora_collab: "14h", hora_fim: "18h", cupom: "CONVIDADO_NTW", lp_url: "weevoedu.com/ntw", logo_url: "https://x/logo.png" });
    expect(faltaNoAcordo(cheio)).toEqual([]);
    expect(horaInicio(cheio)).toBe("14h");
    expect(horaInicio({ ...cheio, hora_inicio: "15h" })).toBe("15h");
  });
  it("guarda o Instagram só com o @ e o site com https", () => {
    for (const t of ["https://www.instagram.com/ntw.contabil/?igsh=abc", "instagram.com/ntw.contabil", "@ntw.contabil", "ntw.contabil"]) expect(normalizarInstagram(t)).toBe("@ntw.contabil");
    expect(normalizarInstagram("  ")).toBe("");
    expect(normalizarSite("ntw.com.br")).toBe("https://ntw.com.br");
    expect(normalizarSite("http://ntw.com.br")).toBe("http://ntw.com.br");
  });
});
