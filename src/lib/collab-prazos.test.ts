import { beforeAll, describe, expect, it } from "vitest";
import { agruparPorEtapa, alertas, comAlertaDoFunil, MINIMO_INSCRITOS, ORDEM, type Parceiro } from "./collab";
import {
  ATIVIDADES_FECHADOS, ROTINA, SEM_PASSO, aAbordarDoGantt, agendaDoDia, chaveDoItem, horaCurta, minutosDaHora, segundaDaSemana, temOQueConferir, diasUteisAte, ehDiaUtil, fechadosDoGantt, ordenarHoje, piorStatus,
  prazosAAbordar, prazosFechado, rotuloRelativo, somarDias, somarDiasUteis, statusDoPrazo,
} from "./collab-prazos";
import { FERIADOS } from "./feriados";
import { novoBanco } from "./banco-teste";

function parceiro(extra: Partial<Parceiro> = {}): Parceiro {
  return {
    id: "1", nome: "Carlos Lima", empresa: "NTW", whatsapp: "", segmento: "", motivacao: "A descobrir",
    quem_aborda: "Bruno", forma_abordagem: "", etapa: "kit", etapa_desde: "2026-12-04T10:00:00Z", resposta: "",
    abordado_em: null, data_collab: null, hora_collab: "", contrapartida: "", cupom: "", lp_url: "", inscritos: null,
    presentes: null, observacao: "", por_que: "", nota: null, checklist: {}, motivo_saida: "", origem: "sistema",
    criado_em: "2026-12-01T10:00:00Z", atualizado_em: "", atualizado_por: "", ...extra,
  };
}

describe("teste de referência do pedido", () => {
  it("D0 = 16/12/2026 gera os prazos do POP em dias corridos", () => {
    const f = prazosFechado(parceiro({ data_collab: "2026-12-16", contrapartida: "10% de comissão" }), "2026-12-01");
    const prazo = (id: string) => f.grupos.flatMap((g) => g.atividades).find((a) => a.id === id)!.prazo;
    expect(prazo("convites")).toBe("2026-12-06"); // D-10
    expect(prazo("plano_b")).toBe("2026-12-09"); // D-7
    expect(prazo("regua_d7")).toBe("2026-12-09");
    expect(prazo("roteiro_palco")).toBe("2026-12-11"); // D-5
    expect(prazo("regua_d1")).toBe("2026-12-15"); // D-1
    expect(prazo("etiqueta")).toBe("2026-12-15");
    expect(prazo("workshop")).toBe("2026-12-16"); // D0
    expect(prazo("relatorio")).toBe("2026-12-17"); // D+1
    expect(prazo("ligacao")).toBe("2026-12-18"); // D+2
    expect(prazo("post_agradecimento")).toBe("2026-12-19"); // D+3
    expect(prazo("sessoes")).toBe("2026-12-23"); // D+7
    expect(prazo("relatorio_final")).toBe("2027-01-15"); // D+30
    expect(prazo("podcast")).toBe("2027-01-15");
    expect(prazo("comissao")).toBe("2027-02-14"); // D+60
  });

  it("acordo na sexta 04/12/2026 gera kit entregue na terça 08/12/2026", () => {
    expect(somarDiasUteis("2026-12-04", 2)).toBe("2026-12-08");
    const f = prazosFechado(parceiro({ acordo_em: "2026-12-04", data_collab: "2026-12-30" }), "2026-12-04");
    const kit = f.grupos.find((g) => g.id === "kit")!.atividades;
    expect(kit.find((a) => a.id === "kit_entregue")!.prazo).toBe("2026-12-08");
    expect(kit.find((a) => a.id === "lp")!.prazo).toBe("2026-12-08");
    expect(kit.find((a) => a.id === "flyer")!.prazo).toBe("2026-12-08");
  });
});

describe("dias úteis e feriados", () => {
  it("segunda a sexta, sem os feriados do arquivo", () => {
    expect(FERIADOS).toEqual(expect.arrayContaining(["2026-12-25", "2027-01-01"]));
    expect(ehDiaUtil("2026-12-24")).toBe(true); // quinta
    expect(ehDiaUtil("2026-12-25")).toBe(false); // Natal, sexta
    expect(ehDiaUtil("2026-12-26")).toBe(false); // sábado
    // Quinta 24/12 + 2 dias úteis: pula Natal e fim de semana → terça 29/12.
    expect(somarDiasUteis("2026-12-24", 2)).toBe("2026-12-29");
    // Quinta 31/12 + 1: pula 01/01 e fim de semana → segunda 04/01/2027.
    expect(somarDiasUteis("2026-12-31", 1)).toBe("2027-01-04");
    expect(somarDiasUteis("2026-12-24", 2, [])).toBe("2026-12-28"); // sem feriado
  });
  it("conta dias úteis até o prazo e escreve D-n e D+n", () => {
    expect(diasUteisAte("2026-12-04", "2026-12-08")).toBe(2); // seg e ter
    expect(diasUteisAte("2026-12-08", "2026-12-08")).toBe(0);
    expect(rotuloRelativo("2026-12-16", "2026-12-06")).toBe("D-10");
    expect(rotuloRelativo("2026-12-16", "2026-12-16")).toBe("D0");
    expect(rotuloRelativo("2026-12-16", somarDias("2026-12-16", 30))).toBe("D+30");
  });
});

describe("status", () => {
  const hoje = "2026-12-10"; // quinta
  it("concluída, atrasada, vence em até 2 dias úteis, em dia, sem data e sem registro", () => {
    expect(statusDoPrazo("2026-12-01", true, hoje)).toBe("concluida");
    expect(statusDoPrazo("2026-12-09", false, hoje)).toBe("atrasada");
    expect(statusDoPrazo("2026-12-10", false, hoje)).toBe("vence"); // vence hoje
    expect(statusDoPrazo("2026-12-14", false, hoje)).toBe("vence"); // sex e seg
    expect(statusDoPrazo("2026-12-15", false, hoje)).toBe("em_dia");
    expect(statusDoPrazo(null, false, hoje)).toBe("sem_data");
    expect(statusDoPrazo("2026-12-01", null, hoje)).toBe("sem_registro"); // sem passo: nunca atrasada nem concluída
  });
  it("a barra pega o pior status", () => {
    expect(piorStatus(["concluida", "em_dia", "atrasada"])).toBe("atrasada");
    expect(piorStatus(["concluida", "vence"])).toBe("vence");
    expect(piorStatus(["concluida", "sem_registro"])).toBe("sem_registro");
    expect(piorStatus(["concluida"])).toBe("concluida");
  });
});

describe("gráfico Fechados", () => {
  const hoje = "2026-12-10";
  it("só dá como concluída a atividade que tem o passo marcado no card", () => {
    const f = prazosFechado(parceiro({ data_collab: "2026-12-16", checklist: { kit_entregue: "2026-12-05T10:00:00Z", d7: "2026-12-09T10:00:00Z" } }), hoje);
    const todas = f.grupos.flatMap((g) => g.atividades);
    for (const a of todas) {
      const modelo = ATIVIDADES_FECHADOS.find((m) => m.id === a.id)!;
      if (!modelo.passo) expect(a.status).toBe("sem_registro");
      if (a.status === "concluida") expect(modelo.passo && f.p.checklist[modelo.passo]).toBeTruthy();
    }
    expect(todas.find((a) => a.id === "kit_entregue")!.status).toBe("concluida");
    expect(todas.find((a) => a.id === "kit_entregue")!.feitaEm).toBe("2026-12-05");
    expect(todas.find((a) => a.id === "plano_b")!.status).toBe("concluida");
    expect(todas.find((a) => a.id === "regua_d7")!.status).toBe("atrasada"); // D-7 = 09/12, sem passo marcado
    expect(todas.find((a) => a.id === "flyer")!.status).toBe("sem_registro");
  });

  it("sem data do acordo, o prazo do kit fica sem registro (nada inventado)", () => {
    const f = prazosFechado(parceiro({ data_collab: "2026-12-30" }), hoje);
    const kit = f.grupos.find((g) => g.id === "kit")!.atividades.find((a) => a.id === "kit_entregue")!;
    expect(kit.prazo).toBeNull();
    expect(kit.status).toBe("sem_registro");
    expect(kit.rotulo).toBe("data do acordo sem registro");
    expect(f.acordo).toBeNull();
  });

  it("sem D0, o card aparece cinza com prazos sem data", () => {
    const f = prazosFechado(parceiro({ etapa: "acordo" }), hoje);
    expect(f.d0).toBeNull();
    expect(f.pendente).toBe(true);
    expect(f.grupos.find((g) => g.id === "workshop")!.status).toBe("sem_data");
  });

  it("prazos que se sobrepõem e D0 a menos de 15 dias do acordo", () => {
    // Acordo quinta 10/12 + 2 dias úteis = segunda 14/12, depois do D-10 (12/12) de um D0 em 22/12.
    const f = prazosFechado(parceiro({ acordo_em: "2026-12-10", data_collab: "2026-12-22" }), hoje);
    expect(f.sobreposicao).toEqual({ de: "2026-12-12", ate: "2026-12-14" });
    expect(f.menosDe15).toBe(true);
    const ok = prazosFechado(parceiro({ acordo_em: "2026-12-01", data_collab: "2026-12-20" }), hoje);
    expect(ok.sobreposicao).toBeNull();
    expect(ok.menosDe15).toBe(false);
  });

  it("comissão só aparece se o parceiro escolheu comissão (ou ainda não escolheu)", () => {
    const tem = (p: Parceiro) => prazosFechado(p, hoje).grupos.some((g) => g.id === "comissao");
    expect(tem(parceiro({ data_collab: "2026-12-16", contrapartida: "10% de comissão" }))).toBe(true);
    expect(tem(parceiro({ data_collab: "2026-12-16", contrapartida: "" }))).toBe(true);
    expect(tem(parceiro({ data_collab: "2026-12-16", contrapartida: "20% de desconto na Imersão" }))).toBe(false);
  });

  it("pega as colunas 04 a 09 com atividade pendente e deixa de fora o que já terminou", () => {
    const tudoFeito = Object.fromEntries(ATIVIDADES_FECHADOS.filter((m) => m.passo).map((m) => [m.passo!, "2026-12-01T10:00:00Z"]));
    const lista = [
      parceiro({ id: "a", etapa: "a_abordar" }),
      parceiro({ id: "b", etapa: "acordo", data_collab: "2026-12-20" }),
      parceiro({ id: "c", etapa: "concluido", data_collab: "2026-11-01", checklist: tudoFeito }),
      parceiro({ id: "d", etapa: "depois" }),
      parceiro({ id: "e", etapa: "pos", data_collab: "2026-12-05" }),
    ];
    expect(fechadosDoGantt(lista, hoje).map((f) => f.p.id)).toEqual(["e", "b"]);
  });

  it("passo novo da v1.11: concluído quando marcado, sem registro quando não (nunca atrasado)", () => {
    const st = (checklist: Record<string, string>) => prazosFechado(parceiro({ data_collab: "2026-12-01", checklist }), hoje).grupos.flatMap((g) => g.atividades).find((a) => a.id === "comando_ia")!.status;
    expect(st({})).toBe("sem_registro");
    expect(st({ comando_ia: "2026-11-20T10:00:00Z" })).toBe("concluida");
  });

  it("lista as atividades que o card não tem como registrar", () => {
    expect(SEM_PASSO).toEqual([
      "Flyer", "Convites enviados", "Arte da etiqueta do parceiro", "Gravação do podcast simulado", "Pagamento da comissão em dinheiro",
    ]);
  });
});

describe("gráfico A abordar", () => {
  const hoje = "2026-12-10";
  it("começa a contar na 1ª mensagem: quem ainda não recebeu fica sem contagem (o alerta do Funil continua)", () => {
    const a = prazosAAbordar(parceiro({ etapa: "a_abordar", etapa_desde: "2026-12-04T13:00:00Z" }), hoje);
    expect(a.barras).toHaveLength(1);
    expect(a.barras[0]).toMatchObject({ de: null, ate: null, prazo: null, status: "sem_data", nota: "ainda sem 1ª mensagem" });
    expect(a.alertas.some((t) => t.startsWith("Sem 1ª mensagem há"))).toBe(true);
  });
  it("a 1ª mensagem é o ponto de partida, pelo passo marcado ou pelo Abordado em", () => {
    const passo = prazosAAbordar(parceiro({ etapa: "a_abordar", checklist: { enviar: "2026-12-09T15:00:00Z" } }), hoje);
    expect(passo.barras[0]).toMatchObject({ de: "2026-12-09", ate: "2026-12-09", status: "concluida" });
  });
  it("aguardando resposta conta da 1ª mensagem e fica cinza, sem regra definida", () => {
    const a = prazosAAbordar(parceiro({ etapa: "abordado", abordado_em: "2026-12-02" }), hoje);
    expect(a.barras[0]).toMatchObject({ status: "concluida", de: "2026-12-02", ate: "2026-12-02", nota: "" });
    expect(a.barras[1]).toMatchObject({ id: "resposta", status: "sem_regra", de: "2026-12-02", ate: hoje });
  });
  it("sem a data do sim, a reunião de fechamento fica sem registro", () => {
    const a = prazosAAbordar(parceiro({ etapa: "reuniao" }), hoje);
    expect(a.barras.find((b) => b.id === "reuniao")).toMatchObject({ status: "sem_registro", prazo: null });
    expect(a.barras.find((b) => b.id === "mensagem")!.status).toBe("sem_registro");
  });
  it("com a data do sim: 7 dias para fechar a data", () => {
    const a = prazosAAbordar(parceiro({ etapa: "reuniao", sim_em: "2026-12-01" }), hoje);
    expect(a.barras.find((b) => b.id === "reuniao")).toMatchObject({ prazo: "2026-12-08", status: "atrasada" });
    const b = prazosAAbordar(parceiro({ etapa: "reuniao", sim_em: "2026-12-01", data_collab: "2027-01-10" }), hoje);
    expect(b.barras.find((x) => x.id === "reuniao")!.status).toBe("concluida");
  });
  it("só as colunas 01, 02 e 03 (sem Pediu para colocar para depois)", () => {
    const lista = ["a_abordar", "abordado", "reuniao", "acordo", "depois", "descartado"].map((e, i) => parceiro({ id: String(i), etapa: e as Parceiro["etapa"] }));
    expect(aAbordarDoGantt(lista, hoje).map((a) => a.p.etapa)).toEqual(["reuniao", "abordado", "a_abordar"]);
  });
});

describe("rotina", () => {
  const agora = new Date("2026-12-10T15:00:00Z");
  const hoje = "2026-12-10";
  const lista = [
    parceiro({ id: "1", etapa: "a_abordar", etapa_desde: "2026-12-01T10:00:00Z" }), // alerta: sem 1ª mensagem
    parceiro({ id: "2", etapa: "kit", data_collab: "2026-12-12", inscritos: 3 }), // alertas, D0 em 2 dias
    parceiro({ id: "3", etapa: "acordo", data_collab: "2027-02-01", checklist: { sala: "x" } }), // sem alerta
    parceiro({ id: "4", etapa: "pos", data_collab: "2026-12-05" }), // D+1 sem relatório, D0 passado
    parceiro({ id: "5", etapa: "descartado" }),
    parceiro({ id: "6", etapa: "depois" }),
  ];
  it("tem uma linha por coluna do Funil, na ordem de prioridade", () => {
    expect(ROTINA.map((l) => l.etapa)).toEqual(["kit", "workshop", "pos", "presenca", "acordo", "reuniao", "abordado", "a_abordar", "concluido", "depois"]);
    expect(ROTINA.map((l) => l.etapa).sort()).toEqual([...ORDEM, "depois"].sort());
  });
  it("conta os mesmos cards e alertas do Funil", () => {
    const porEtapa = agruparPorEtapa(lista, agora);
    const comAlerta = comAlertaDoFunil(lista, agora);
    expect(comAlerta.map((p) => p.id).sort()).toEqual(["1", "2", "4"]);
    for (const l of ROTINA) {
      const cards = porEtapa.get(l.etapa) || [];
      expect(cards.length).toBe(lista.filter((p) => p.etapa === l.etapa).length);
      expect(cards.filter((p) => alertas(p, agora).length).length).toBe(comAlerta.filter((p) => p.etapa === l.etapa).length);
    }
  });
  it("checklist: recomeça todo dia, e só na segunda nas colunas semanais", () => {
    const kit = ROTINA.find((l) => l.etapa === "kit")!, depois = ROTINA.find((l) => l.etapa === "depois")!;
    expect(chaveDoItem(kit, "lp", "2026-12-15")).not.toBe(chaveDoItem(kit, "lp", "2026-12-16"));
    expect(segundaDaSemana("2026-12-14")).toBe("2026-12-14"); // segunda
    expect(segundaDaSemana("2026-12-20")).toBe("2026-12-14"); // domingo
    expect(chaveDoItem(depois, "data_volta", "2026-12-14")).toBe(chaveDoItem(depois, "data_volta", "2026-12-20"));
    expect(chaveDoItem(depois, "data_volta", "2026-12-20")).not.toBe(chaveDoItem(depois, "data_volta", "2026-12-21"));
    const todas = ROTINA.flatMap((l) => l.itens.map((i) => chaveDoItem(l, i.id, "2026-12-15")));
    expect(new Set(todas).size).toBe(todas.length);
  });
  it("checklist: coluna sem card não conta, menos Parceiros a abordar", () => {
    expect(ROTINA.filter((l) => temOQueConferir(l, 0)).map((l) => l.etapa)).toEqual(["a_abordar"]);
    expect(ROTINA.every((l) => temOQueConferir(l, 1))).toBe(true);
  });
  it("Hoje: cards na prioridade das etapas e, na mesma etapa, D0 mais perto primeiro", () => {
    const ps = [["a", "a_abordar", null], ["b", "pos", "2026-12-05"], ["c", "kit", "2026-12-30"], ["d", "kit", "2026-12-20"], ["e", "presenca", "2026-12-16"]] as const;
    expect(ordenarHoje(ps.map(([id, etapa, data_collab]) => parceiro({ id, etapa, data_collab }))).map((p) => p.id)).toEqual(["d", "c", "b", "e", "a"]);
  });
  it("lê a hora como o time escreve", () => {
    expect(["14:00", "14h", "8h30", "8 h", "17", "", "a combinar", "25h", null].map(minutosDaHora)).toEqual([840, 840, 510, 480, 1020, null, null, null, null]);
    expect([510, 840, 545].map(horaCurta)).toEqual(["8h30", "14h", "9h05"]);
  });
  it("hora marcada: reuniões e workshops de hoje, por horário; sem hora no fim; fora quem saiu", () => {
    const h = "2026-12-15";
    const r = agendaDoDia([
      parceiro({ id: "sem", etapa: "reuniao", reuniao_data: h, reuniao_hora: "" }),
      parceiro({ id: "tarde", etapa: "reuniao", reuniao_data: h, reuniao_hora: "14:00" }),
      parceiro({ id: "ws", etapa: "workshop", data_collab: h, hora_collab: "8h30" }),
      parceiro({ id: "jafechou", etapa: "acordo", reuniao_data: h, reuniao_hora: "10:00" }),
      parceiro({ id: "amanha", etapa: "reuniao", reuniao_data: "2026-12-16", reuniao_hora: "09:00" }),
      parceiro({ id: "saiu", etapa: "descartado", reuniao_data: h, reuniao_hora: "09:00" }),
    ], h);
    expect(r.map((c) => [c.p.id, c.tipo])).toEqual([["ws", "workshop"], ["jafechou", "reuniao"], ["tarde", "reuniao"], ["sem", "reuniao"]]);
  });
  it("migração 0035: guarda o dia e a hora da reunião, vazios nos cards antigos", async () => {
    const db = await novoBanco();
    const { rows } = await db.query<{ id: string; reuniao_data: Date | null; reuniao_hora: string }>("insert into public.collab_parceiros (nome) values ('Ana') returning id, reuniao_data, reuniao_hora");
    expect(rows[0]).toMatchObject({ reuniao_data: null, reuniao_hora: "" });
    const r = await db.query<{ d: string; reuniao_hora: string }>("update public.collab_parceiros set reuniao_data = '2026-12-15', reuniao_hora = '14:00' where id = $1 returning reuniao_data::text as d, reuniao_hora", [rows[0].id]);
    expect(r.rows[0]).toEqual({ d: "2026-12-15", reuniao_hora: "14:00" });
  }, 120000);
  it("usa o mínimo de 20 inscritos no alerta de plano B (POP v1.11)", () => {
    expect(MINIMO_INSCRITOS).toBe(20);
    expect(alertas(parceiro({ etapa: "presenca", empresa: "Empresa X", data_collab: "2026-12-15", inscritos: 19 }), agora).map((a) => a.texto)).toContain("D-7 com menos de 20 inscritos: plano B");
    expect(alertas(parceiro({ etapa: "presenca", empresa: "Empresa X", data_collab: "2026-12-15", inscritos: 20 }), agora)).toEqual([]);
  });
});

describe("migração 0034 (datas do sim e do acordo)", () => {
  beforeAll(async () => { await novoBanco(); }, 120000);
  const ler = async (db: Awaited<ReturnType<typeof novoBanco>>, id: string) =>
    (await db.query<{ sim_em: Date | null; acordo_em: Date | null }>("select sim_em, acordo_em from public.collab_parceiros where id = $1", [id])).rows[0];

  it("preenche o dia ao entrar em Reunião de fechamento e em Acordo fechado, sem trocar uma data já escrita", async () => {
    const db = await novoBanco();
    const { rows } = await db.query<{ id: string }>("insert into public.collab_parceiros (nome) values ('Ana') returning id");
    const id = rows[0].id;
    expect(await ler(db, id)).toEqual({ sim_em: null, acordo_em: null });
    await db.query("update public.collab_parceiros set etapa = 'reuniao' where id = $1", [id]);
    expect((await ler(db, id)).sim_em).not.toBeNull();
    await db.query("update public.collab_parceiros set sim_em = '2026-12-01' where id = $1", [id]);
    await db.query("update public.collab_parceiros set etapa = 'acordo' where id = $1", [id]);
    const r = await ler(db, id);
    expect(r.sim_em!.toISOString().slice(0, 10)).toBe("2026-12-01");
    expect(r.acordo_em).not.toBeNull();
    await db.query("update public.collab_parceiros set acordo_em = '2026-12-04', etapa = 'kit' where id = $1", [id]);
    await db.query("update public.collab_parceiros set etapa = 'acordo' where id = $1", [id]);
    expect((await ler(db, id)).acordo_em!.toISOString().slice(0, 10)).toBe("2026-12-04");
  });

  it("não inventa data para card que chega da planilha nem mexe em quem não muda de etapa", async () => {
    const db = await novoBanco();
    const { rows } = await db.query<{ id: string }>("insert into public.collab_parceiros (nome, etapa, origem) values ('Bia', 'acordo', 'planilha') returning id");
    expect(await ler(db, rows[0].id)).toEqual({ sim_em: null, acordo_em: null });
    await db.query("update public.collab_parceiros set observacao = 'x' where id = $1", [rows[0].id]);
    expect(await ler(db, rows[0].id)).toEqual({ sim_em: null, acordo_em: null });
    // "Repetir" cria o card já em Reunião de fechamento: esse é o dia do sim.
    const rep = await db.query<{ id: string }>("insert into public.collab_parceiros (nome, etapa) values ('Bia', 'reuniao') returning id");
    expect((await ler(db, rep.rows[0].id)).sim_em).not.toBeNull();
  });
});
