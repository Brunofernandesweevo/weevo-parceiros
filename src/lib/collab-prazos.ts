// Prazos e status do Gantt e da Rotina do CRM novo (POP-COL-001, Workshop em Collab).
// Tudo calculado a partir do que o card já guarda: data da collab (D0), datas do sim e do acordo (migração 0034) e os
// passos marcados no card. Atividade sem passo correspondente no card fica "sem registro": nunca é dada como feita.
// Datas sempre no formato "AAAA-MM-DD". D-n e D+n contam dias corridos a partir do D0.
import { ETAPA, ORDEM, alertas, type EtapaId, type Parceiro, horaInicio } from "./collab";
import { FERIADOS } from "./feriados";

// ---------- Datas ----------
const DIA = 86400000;
const meioDia = (iso: string) => new Date(iso.slice(0, 10) + "T12:00:00Z");
const paraISO = (d: Date) => d.toISOString().slice(0, 10);

export function somarDias(iso: string, n: number) {
  return paraISO(new Date(meioDia(iso).getTime() + n * DIA));
}
export function diasEntre(de: string, ate: string) {
  return Math.round((meioDia(ate).getTime() - meioDia(de).getTime()) / DIA);
}
// Segunda a sexta, menos os feriados de src/lib/feriados.ts.
export function ehDiaUtil(iso: string, feriados: string[] = FERIADOS) {
  const s = meioDia(iso).getUTCDay();
  return s !== 0 && s !== 6 && !feriados.includes(iso.slice(0, 10));
}
// n dias úteis depois da data (o próprio dia não conta).
export function somarDiasUteis(iso: string, n: number, feriados: string[] = FERIADOS) {
  let d = iso.slice(0, 10);
  let falta = n;
  while (falta > 0) {
    d = somarDias(d, 1);
    if (ehDiaUtil(d, feriados)) falta--;
  }
  return d;
}
// Dias úteis de amanhã até a data (inclusive). Hoje ou antes: 0.
export function diasUteisAte(hoje: string, ate: string, feriados: string[] = FERIADOS) {
  let n = 0;
  for (let d = somarDias(hoje, 1); d <= ate; d = somarDias(d, 1)) if (ehDiaUtil(d, feriados)) n++;
  return n;
}
// "D-10", "D0", "D+3" de uma data em relação ao D0.
export function rotuloRelativo(d0: string, iso: string) {
  const n = diasEntre(d0, iso);
  return n === 0 ? "D0" : n > 0 ? `D+${n}` : `D${n}`;
}
export const fmtDia = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");
export const fmtDiaCurto = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
// Data de um passo marcado no card ("2026-12-01T10:00:00Z" → "2026-12-01"). Passo não marcado: null.
const diaDoPasso = (p: Parceiro, id: string) => {
  const v = p.checklist?.[id];
  return v ? String(v).slice(0, 10) : null;
};

// ---------- Status ----------
export type Status = "concluida" | "em_dia" | "vence" | "atrasada" | "sem_registro" | "sem_data" | "sem_regra";
export const STATUS: Record<Status, { rotulo: string; cor: "verde" | "azul" | "ambar" | "vermelho" | "cinza" }> = {
  concluida: { rotulo: "Concluída", cor: "verde" },
  em_dia: { rotulo: "Em dia", cor: "azul" },
  vence: { rotulo: "Vence em até 2 dias úteis", cor: "ambar" },
  atrasada: { rotulo: "Atrasada", cor: "vermelho" },
  sem_registro: { rotulo: "Sem registro", cor: "cinza" },
  sem_data: { rotulo: "Sem data", cor: "cinza" },
  sem_regra: { rotulo: "Sem regra definida", cor: "cinza" },
};
// Do pior para o melhor: a barra do grupo pega a cor do pior status entre as atividades dela.
const PESO: Record<Status, number> = { atrasada: 6, vence: 5, em_dia: 4, sem_data: 3, sem_registro: 2, sem_regra: 2, concluida: 1 };
export function piorStatus(lista: Status[]): Status {
  return lista.reduce<Status | null>((pior, s) => (!pior || PESO[s] > PESO[pior] ? s : pior), null) ?? "sem_registro";
}

// feito: true/false quando o card tem o passo; null quando não tem passo correspondente (sem registro).
// Atrasada = prazo antes de hoje sem a atividade concluída.
export function statusDoPrazo(prazo: string | null, feito: boolean | null, hoje: string, feriados: string[] = FERIADOS): Status {
  if (feito === null) return "sem_registro";
  if (feito) return "concluida";
  if (!prazo) return "sem_data";
  if (prazo < hoje) return "atrasada";
  if (diasUteisAte(hoje, prazo, feriados) <= 2) return "vence";
  return "em_dia";
}

// ---------- Gráfico "Fechados" (colunas 04 a 09) ----------
export type GrupoId = "acordo" | "kit" | "presenca" | "workshop" | "pos" | "final" | "comissao";
export const GRUPOS: { id: GrupoId; nome: string }[] = [
  { id: "acordo", nome: "Acordo" },
  { id: "kit", nome: "Kit e convites" },
  { id: "presenca", nome: "Confirmar presença" },
  { id: "workshop", nome: "Workshop" },
  { id: "pos", nome: "Pós-workshop" },
  { id: "final", nome: "Relatório final (D+30)" },
  { id: "comissao", nome: "Comissão (D+60)" },
];
// Atividade com prazo do POP. passo: id do passo do card que diz se está feita (null = o card não tem esse passo).
type Modelo = { id: string; nome: string; grupo: GrupoId; base: "acordo" | "d0"; dias: number; uteis?: boolean; passo: string | null; condicao?: string; semCobrar?: boolean };
// semCobrar: passo que entrou no card com o POP v1.11. Marcado, aparece concluído; sem marcar, fica "sem registro", para
// collabs que começaram antes não virarem atrasados nem voltarem ao gráfico.
export const ATIVIDADES_FECHADOS: Modelo[] = [
  { id: "acordo", nome: "Acordo assinado", grupo: "acordo", base: "acordo", dias: 0, passo: "assinou" },
  { id: "kit_entregue", nome: "Kit entregue", grupo: "kit", base: "acordo", dias: 2, uteis: true, passo: "kit_entregue" },
  { id: "lp", nome: "Landing page no ar", grupo: "kit", base: "acordo", dias: 2, uteis: true, passo: "lp" },
  { id: "flyer", nome: "Flyer", grupo: "kit", base: "acordo", dias: 2, uteis: true, passo: null },
  { id: "convites", nome: "Convites enviados", grupo: "kit", base: "d0", dias: -10, passo: null },
  { id: "comando_ia", nome: "Comando de IA ao parceiro", grupo: "kit", base: "d0", dias: -10, passo: "comando_ia", semCobrar: true },
  { id: "pergunta_grupo", nome: "Pergunta no grupo: qual tarefa você quer resolver com IA?", grupo: "kit", base: "d0", dias: -10, passo: "pergunta_ia", semCobrar: true },
  { id: "roteiro_palco", nome: "Roteiro de palco", grupo: "kit", base: "d0", dias: -5, passo: "roteiro_palco", semCobrar: true, condicao: "só se o palco foi combinado" },
  { id: "plano_b", nome: "Checagem de inscritos e plano B", grupo: "presenca", base: "d0", dias: -7, passo: "d7" },
  { id: "regua_d7", nome: "Régua de presença (D-7)", grupo: "presenca", base: "d0", dias: -7, passo: "regua" },
  { id: "regua_d1", nome: "Régua de presença (D-1, ligação da véspera)", grupo: "presenca", base: "d0", dias: -1, passo: "d1" },
  { id: "etiqueta", nome: "Arte da etiqueta do parceiro", grupo: "presenca", base: "d0", dias: -1, passo: null },
  { id: "workshop", nome: "Workshop (presença registrada)", grupo: "workshop", base: "d0", dias: 0, passo: "presenca" },
  { id: "relatorio", nome: "Relatório ao parceiro", grupo: "pos", base: "d0", dias: 1, passo: "relatorio" },
  { id: "ligacao", nome: "Ligação aos convidados", grupo: "pos", base: "d0", dias: 2, passo: "ligacao" },
  { id: "post_agradecimento", nome: "Post de agradecimento e etiqueta nas fotos", grupo: "pos", base: "d0", dias: 3, passo: "post_agradecimento" },
  { id: "sessoes", nome: "Sessões de 1h", grupo: "pos", base: "d0", dias: 7, passo: "sessoes" },
  { id: "relatorio_final", nome: "Relatório final", grupo: "final", base: "d0", dias: 30, passo: "d30" },
  { id: "podcast", nome: "Gravação do podcast simulado", grupo: "final", base: "d0", dias: 30, passo: null, condicao: "só se combinado" },
  { id: "comissao", nome: "Pagamento da comissão em dinheiro", grupo: "comissao", base: "d0", dias: 60, passo: null, condicao: "só se o parceiro escolheu comissão" },
];
// Atividades que o card não tem como registrar (aparecem em cinza, "sem registro").
export const SEM_PASSO = ATIVIDADES_FECHADOS.filter((a) => !a.passo).map((a) => a.nome);

export const ETAPAS_FECHADOS: EtapaId[] = ["acordo", "kit", "presenca", "workshop", "pos", "concluido"];

export type Atividade = { id: string; nome: string; grupo: GrupoId; prazo: string | null; rotulo: string; status: Status; feitaEm: string | null; condicao?: string };
export type Grupo = { id: GrupoId; nome: string; de: string | null; ate: string | null; status: Status; atividades: Atividade[] };
export type Fechado = {
  p: Parceiro; d0: string | null; acordo: string | null; grupos: Grupo[]; pendente: boolean;
  sobreposicao: { de: string; ate: string } | null; // prazo do kit (acordo + 2 dias úteis) depois do D-10
  menosDe15: boolean; // D0 a menos de 15 dias do acordo (o POP pede pelo menos 15)
  alertas: string[]; // os mesmos alertas do Funil
};

const comissaoEscolhida = (p: Parceiro) => /comiss/i.test(p.contrapartida || "");

export function prazosFechado(p: Parceiro, hoje: string, feriados: string[] = FERIADOS, agora = new Date()): Fechado {
  const d0 = p.data_collab ? p.data_collab.slice(0, 10) : null;
  const acordo = p.acordo_em ? p.acordo_em.slice(0, 10) : null;
  // Comissão só aparece se foi escolhida ou se a contrapartida ainda não foi definida.
  const modelos = ATIVIDADES_FECHADOS.filter((m) => m.id !== "comissao" || comissaoEscolhida(p) || !p.contrapartida);
  const atividades: Atividade[] = modelos.map((m) => {
    const base = m.base === "acordo" ? acordo : d0;
    const prazo = base ? (m.uteis ? somarDiasUteis(base, m.dias, feriados) : somarDias(base, m.dias)) : null;
    const feitaEm = m.passo ? diaDoPasso(p, m.passo) : null;
    const feito = m.passo && (feitaEm || !m.semCobrar) ? !!feitaEm : null;
    // Sem prazo: "sem data" quando falta o D0; "sem registro" quando falta a data do acordo (o site não tinha onde guardar).
    const rotulo = !prazo ? (m.base === "acordo" ? "data do acordo sem registro" : "sem data") : m.base === "d0" ? rotuloRelativo(d0!, prazo) : m.dias ? `acordo + ${m.dias} dias úteis` : "data do acordo";
    const condicao = m.id === "comissao" && !p.contrapartida ? "se o parceiro escolher comissão" : m.condicao;
    let status = statusDoPrazo(prazo, feito, hoje, feriados);
    if (status === "sem_data" && m.base === "acordo") status = "sem_registro";
    return { id: m.id, nome: m.nome, grupo: m.grupo, prazo, rotulo, status, feitaEm, condicao };
  });
  const faixa: Record<GrupoId, [string | null, string | null]> = {
    acordo: [acordo, acordo],
    kit: [acordo ?? (d0 && somarDias(d0, -10)), d0 && somarDias(d0, -10)],
    presenca: [d0 && somarDias(d0, -7), d0 && somarDias(d0, -1)],
    workshop: [d0, d0],
    pos: [d0 && somarDias(d0, 1), d0 && somarDias(d0, 7)],
    final: [d0 && somarDias(d0, 30), d0 && somarDias(d0, 30)],
    comissao: [d0 && somarDias(d0, 60), d0 && somarDias(d0, 60)],
  };
  const grupos: Grupo[] = GRUPOS.map((g) => {
    const lista = atividades.filter((a) => a.grupo === g.id);
    return { id: g.id, nome: g.nome, de: faixa[g.id][0], ate: faixa[g.id][1], status: piorStatus(lista.map((a) => a.status)), atividades: lista };
  }).filter((g) => g.atividades.length > 0);
  const kit = atividades.find((a) => a.id === "kit_entregue")?.prazo ?? null;
  const d10 = d0 ? somarDias(d0, -10) : null;
  return {
    p, d0, acordo, grupos,
    // Pendente: alguma atividade que o card registra ainda não foi feita (as "sem registro" não contam, ninguém marca).
    pendente: !d0 || atividades.some((a) => a.status !== "concluida" && a.status !== "sem_registro"),
    sobreposicao: kit && d10 && kit > d10 ? { de: d10, ate: kit } : null,
    menosDe15: !!(acordo && d0 && diasEntre(acordo, d0) < 15),
    alertas: alertas(p, agora).map((a) => a.texto),
  };
}

// Cards das colunas 04 a 09 com atividade pendente, do D0 mais perto ao mais longe (sem data no fim).
export function fechadosDoGantt(parceiros: Parceiro[], hoje: string, feriados: string[] = FERIADOS, agora = new Date()) {
  return parceiros
    .filter((p) => ETAPAS_FECHADOS.includes(p.etapa))
    .map((p) => prazosFechado(p, hoje, feriados, agora))
    .filter((f) => f.pendente)
    .sort((a, b) => (a.d0 || "9").localeCompare(b.d0 || "9") || a.p.nome.localeCompare(b.p.nome));
}

// ---------- Gráfico "A abordar" (colunas 01 a 03) ----------
export const ETAPAS_A_ABORDAR: EtapaId[] = ["a_abordar", "abordado", "reuniao"];
export type BarraAbordar = { id: "mensagem" | "resposta" | "reuniao"; nome: string; de: string | null; ate: string | null; prazo: string | null; status: Status; nota: string };
export type AAbordar = { p: Parceiro; barras: BarraAbordar[]; alertas: string[] };

export function prazosAAbordar(p: Parceiro, hoje: string, feriados: string[] = FERIADOS, agora = new Date()): AAbordar {
  const i = ORDEM.indexOf(p.etapa);
  // 1) A contagem de cada parceiro começa na 1ª mensagem (decisão do Márcio, 14/12/2026; antes contava da aprovação).
  //    1ª mensagem feita: passo "Enviar a 1ª mensagem" marcado ou "Abordado em" preenchido (o botão "Enviei" grava os dois).
  //    Sem 1ª mensagem ainda: nada a contar no Gantt (o alerta do Funil continua aparecendo na linha).
  const msgEm = diaDoPasso(p, "enviar") || (p.abordado_em ? p.abordado_em.slice(0, 10) : null);
  const barras: BarraAbordar[] = [{
    id: "mensagem", nome: "1ª mensagem", de: msgEm, ate: msgEm, prazo: null,
    status: msgEm ? "concluida" : p.etapa === "a_abordar" ? "sem_data" : "sem_registro",
    nota: msgEm ? "" : p.etapa === "a_abordar" ? "ainda sem 1ª mensagem" : "data da 1ª mensagem sem registro",
  }];
  // 2) Aguardando resposta: da 1ª mensagem até a resposta. O POP não define prazo.
  if (i >= ORDEM.indexOf("abordado")) {
    const resposta = (p.sim_em ? p.sim_em.slice(0, 10) : null) || diaDoPasso(p, "reuniao_aceita") || diaDoPasso(p, "respondeu");
    barras.push({
      id: "resposta", nome: "Aguardando resposta", de: msgEm, ate: resposta || (p.etapa === "abordado" ? hoje : null), prazo: null,
      status: msgEm ? "sem_regra" : "sem_registro", nota: msgEm ? "sem regra definida" : "sem registro da 1ª mensagem",
    });
  }
  // 3) Reunião de fechamento até a data fechada: 7 dias a partir do sim do parceiro.
  if (p.etapa === "reuniao") {
    const sim = p.sim_em ? p.sim_em.slice(0, 10) : null;
    const prazo = sim ? somarDias(sim, 7) : null;
    // Data fechada: passo "Parceiro escolheu a data" marcado ou a Data da collab preenchida.
    // O dia em que a data foi fechada só é conhecido pelo passo; sem ele, a barra vai até o prazo.
    const fechada = diaDoPasso(p, "escolheu");
    const feito = !!(fechada || p.data_collab);
    barras.push({
      id: "reuniao", nome: "Reunião de fechamento até a data fechada", de: sim, ate: fechada || prazo, prazo,
      status: feito ? "concluida" : sim ? statusDoPrazo(prazo, false, hoje, feriados) : "sem_registro",
      nota: sim ? "" : "data do sim sem registro",
    });
  }
  return { p, barras, alertas: alertas(p, agora).map((a) => a.texto) };
}

export function aAbordarDoGantt(parceiros: Parceiro[], hoje: string, feriados: string[] = FERIADOS, agora = new Date()) {
  return parceiros
    .filter((p) => ETAPAS_A_ABORDAR.includes(p.etapa))
    .sort((a, b) => ORDEM.indexOf(b.etapa) - ORDEM.indexOf(a.etapa) || a.nome.localeCompare(b.nome))
    .map((p) => prazosAAbordar(p, hoje, feriados, agora));
}

// ---------- Rotina ----------
// Textos fixos de cada coluna, em ordem de prioridade (pedido do Márcio, 15/12/2026): kit, workshop, pós, presença e a
// regressiva até 01; no fim, as duas colunas conferidas só na segunda. O que tem hora marcada vem antes (agendaDoDia).
// itens: o checklist da coluna. O id fica gravado junto com a marcação; mudar o texto é livre, o id não deve mudar.
// semanal: a marcação vale de segunda a domingo. Sem isso, o checklist recomeça todo dia.
export type ItemRotina = { id: string; texto: string };
export type LinhaRotina = { etapa: EtapaId; itens: ItemRotina[]; alerta: string; revisao: string; semanal?: boolean };
export const ROTINA: LinhaRotina[] = [
  { etapa: "kit", alerta: "Kit não entregue em 2 dias úteis; inscritos sem grupo ou divulgação.", revisao: "Diária", itens: [
    { id: "kit", texto: "Kit" }, { id: "lp", texto: "Landing page" }, { id: "cupom", texto: "Cupom" },
    { id: "grupo", texto: "Grupo dos inscritos" }, { id: "comando_ia", texto: "Comando de IA (D-10)" },
    { id: "roteiro", texto: "Roteiro de palco (D-5)" }] },
  { etapa: "workshop", alerta: "Nenhum definido.", revisao: "No D0", itens: [
    { id: "walter", texto: "Walter no grupo do parceiro" }, { id: "presenca", texto: "Presença registrada" },
    { id: "material", texto: "Material do post separado" }] },
  { etapa: "pos", alerta: "D+1 sem relatório.", revisao: "D+1, D+3 e D+7", itens: [
    { id: "relatorio", texto: "Relatório ao parceiro" }, { id: "post", texto: "Post de agradecimento" },
    { id: "sessoes", texto: "Sessões de 1h" }, { id: "percepcoes", texto: "Percepções do parceiro" }] },
  { etapa: "presenca", alerta: "D-7 abaixo do mínimo: acionar plano B.", revisao: "D-7 e D-1", itens: [
    { id: "regua", texto: "Régua de presença do SDR" }, { id: "minimo", texto: "Inscritos contra o mínimo" }] },
  { etapa: "acordo", alerta: "Data fechada sem sala reservada.", revisao: "Diária", itens: [
    { id: "assinado", texto: "Acordo assinado" }, { id: "sala", texto: "Sala reservada" }, { id: "data", texto: "Data registrada" }] },
  { etapa: "reuniao", alerta: "Acordo sem data há 7 dias.", revisao: "Diária", itens: [
    { id: "sala_livre", texto: "Sala livre checada" }, { id: "opcoes", texto: "2 opções de data" },
    { id: "contrapartida", texto: "Contrapartida escolhida" }] },
  { etapa: "abordado", alerta: "Sem regra definida (o POP ainda não define prazo).", revisao: "Diária", itens: [
    { id: "respondeu", texto: "Quem respondeu" }, { id: "segundo_toque", texto: "Quem precisa de um 2º toque" }] },
  { etapa: "a_abordar", alerta: "Sem 1ª mensagem há 2 dias úteis.", revisao: "Diária", itens: [
    { id: "sem_mensagem", texto: "Aprovados sem 1ª mensagem" }, { id: "novos", texto: "Descobrir e qualificar novos" }] },
  { etapa: "concluido", semanal: true, alerta: "Nenhum definido no POP.", revisao: "D+30", itens: [
    { id: "relatorio_d30", texto: "Relatório D+30" }, { id: "fechamentos", texto: "Fechamentos" },
    { id: "comissao", texto: "Comissão ou crédito" }, { id: "repete_indica", texto: "Se o parceiro repete ou indica" }] },
  { etapa: "depois", semanal: true, alerta: "Nenhum definido.", revisao: "Semanal", itens: [
    { id: "data_volta", texto: "A data de volta de cada um" }] },
];

// Marcações da Rotina: uma linha por caixinha na tabela collab_ajustes (migração 0028). A data na chave faz o checklist
// recomeçar sozinho no dia seguinte (ou na segunda, nas colunas semanais), e o que foi marcado antes fica guardado.
export const segundaDaSemana = (iso: string) => somarDias(iso, -((meioDia(iso).getUTCDay() + 6) % 7));
export const chaveDoItem = (l: LinhaRotina, item: string, hoje: string) =>
  l.semanal ? `rotina_semana_${segundaDaSemana(hoje)}_${l.etapa}_${item}` : `rotina_${hoje}_${l.etapa}_${item}`;
export const chaveDoCard = (id: string, hoje: string) => `rotina_${hoje}_card_${id}`;
// Coluna sem card não tem o que conferir. A exceção é Parceiros a abordar: descobrir novos vale sempre.
export const temOQueConferir = (l: LinhaRotina, cards: number) => cards > 0 || l.etapa === "a_abordar";
export const numeroDaColuna = (e: EtapaId) => (ORDEM.includes(e) ? String(ORDEM.indexOf(e) + 1).padStart(2, "0") : "");
export const nomeDaColuna = (e: EtapaId) => ETAPA[e]?.nome || e;

// "14:00", "14h", "8h30", "8 h" → minutos do dia. Texto sem hora válida: null.
export function minutosDaHora(texto: string | null | undefined): number | null {
  const m = /^\D*(\d{1,2})\s*(?:[h:]\s*(\d{2})?)?/i.exec((texto || "").trim());
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2] || 0);
  return h < 24 && min < 60 ? h * 60 + min : null;
}
export const horaCurta = (min: number) => `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, "0") : ""}`;

// Bloco "Hora marcada": reuniões de fechamento e workshops de hoje, por horário (sem hora preenchida vai para o fim).
// A reunião continua na lista o dia todo, mesmo que o card já tenha passado para Acordo fechado.
export type Compromisso = { tipo: "reuniao" | "workshop"; p: Parceiro; minutos: number | null; chave: string };
export function agendaDoDia(lista: Parceiro[], hoje: string): Compromisso[] {
  const out: Compromisso[] = [];
  for (const p of lista) {
    if (p.etapa === "descartado" || p.etapa === "depois") continue;
    if (p.reuniao_data?.slice(0, 10) === hoje) out.push({ tipo: "reuniao", p, minutos: minutosDaHora(p.reuniao_hora), chave: `rotina_${hoje}_reuniao_${p.id}` });
    if (p.data_collab?.slice(0, 10) === hoje) out.push({ tipo: "workshop", p, minutos: minutosDaHora(horaInicio(p)), chave: `rotina_${hoje}_workshop_${p.id}` });
  }
  return out.sort((a, b) => (a.minutos ?? 9999) - (b.minutos ?? 9999) || a.p.nome.localeCompare(b.p.nome));
}

// Bloco "Hoje": cards com alerta na mesma prioridade das etapas; na mesma etapa, D0 mais perto primeiro.
export function ordenarHoje(lista: Parceiro[]) {
  const posTela = (p: Parceiro) => { const i = ROTINA.findIndex((l) => l.etapa === p.etapa); return i < 0 ? 99 : i; };
  return [...lista].sort((a, b) => {
    return posTela(a) - posTela(b) || (a.data_collab || "9").localeCompare(b.data_collab || "9") || a.nome.localeCompare(b.nome);
  });
}
