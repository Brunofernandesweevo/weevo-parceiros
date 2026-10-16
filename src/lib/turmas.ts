// Turmas do workshop, presença dos convidados e mensagem "Agradecer / Informar" ao ponto de contato.
// Pedido do Bruno em 16/10/2026. Funções puras, testadas em turmas.test.ts.
//
// Presença vem só de duas fontes: entrada na sala ("Acessos ao workshop", desde 09/10/2026) ou marcada à mão no CRM.
// O questionário prévio nunca conta como presença. A pessoa pode marcar uma turma e ir em outra.

import { cap, firstName, juntarNomes, semAcento } from "./regras";
import { dataDaTurma } from "./usos-cupom";
import { PONTO_WORKSHOP, dataDaTurmaWorkshop, telefoneValido } from "./workshop";

// ---------- turmas ----------

export type StatusTurma = "aberta" | "lotada" | "encerrada" | "cancelada";
export const STATUS_TURMA: StatusTurma[] = ["aberta", "lotada", "encerrada", "cancelada"];

export type Turma = {
  id?: number; data: string; inicio: string | null; status: StatusTurma;
  modalidade?: "presencial" | "online"; local?: string; capacidade?: number | null;
};

// Linha da tabela edicoes como turma (antes da migração 0021 não há início nem status).
export const turmaDaEdicao = (e: { id: number; data: string; inicio?: string | null; status?: StatusTurma; modalidade?: "presencial" | "online"; local: string; capacidade: number | null }): Turma =>
  ({ id: e.id, data: e.data, inicio: e.inicio ?? null, status: e.status || "aberta", modalidade: e.modalidade || "presencial", local: e.local, capacidade: e.capacidade });

// O registro de quem entrou na sala começou nesta data. Antes dela, só vale a presença marcada à mão.
export const INICIO_ACESSOS = "2026-10-09";
// A turma é dada como encerrada 4 horas depois do horário de início.
export const HORAS_TURMA = 4;

const hojeSP = (agora: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);

// Início da turma no horário de Brasília (sem horário de verão desde 2019).
export function inicioDaTurma(t: Pick<Turma, "data" | "inicio">): Date | null {
  const h = /^(\d{1,2}):(\d{2})/.exec(t.inicio || "");
  return h ? new Date(`${t.data}T${h[1].padStart(2, "0")}:${h[2]}:00-03:00`) : null;
}

// Status valendo agora: cancelada fica cancelada; depois de início + 4h, encerrada; antes disso, o que foi cadastrado.
export function statusDaTurma(t: Turma, agora = new Date()): StatusTurma {
  if (t.status === "cancelada") return "cancelada";
  const ini = inicioDaTurma(t);
  if (ini ? agora.getTime() >= ini.getTime() + HORAS_TURMA * 36e5 : t.data < hojeSP(agora)) return "encerrada";
  return t.status;
}

// A turma do dia já encerrou. Sem turma cadastrada nesse dia, encerrou se o dia já passou.
export function turmaEncerrou(data: string, turmas: Turma[], agora = new Date()) {
  const t = turmas.find((x) => x.data === data);
  return t ? statusDaTurma(t, agora) === "encerrada" : data < hojeSP(agora);
}

// "17:00" -> "17h"; "17:30:00" -> "17h30".
export function horaTexto(inicio: string | null) {
  const h = /^(\d{1,2}):(\d{2})/.exec(inicio || "");
  return h ? `${Number(h[1])}h${h[2] === "00" ? "" : h[2]}` : "";
}
export const diaMes = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;
// "21/10 às 17h"
export const quandoTurma = (t: Pick<Turma, "data" | "inicio">) => `${diaMes(t.data)}${t.inicio ? ` às ${horaTexto(t.inicio)}` : ""}`;

// Próximas turmas abertas, da mais próxima para a mais distante. Turma sem horário de início não entra.
export function proximasAbertas(turmas: Turma[], agora = new Date()) {
  return turmas
    .filter((t) => statusDaTurma(t, agora) === "aberta" && (inicioDaTurma(t)?.getTime() ?? 0) > agora.getTime())
    .sort((a, b) => `${a.data}${a.inicio || ""}`.localeCompare(`${b.data}${b.inicio || ""}`));
}

// "dia 21/10 às 17h e dia 24/10 às 9h"
export const datasDaMensagem = (turmas: Pick<Turma, "data" | "inicio">[]) => juntarNomes(turmas.map((t) => `dia ${quandoTurma(t)}`));

// ---------- presença ----------

export type Presenca = { data: string; nome: string; whatsapp: string; email?: string; fonte: "acesso" | "manual" };

// Inscrição de alguém com o cupom (tabela usos_cupom).
export type Lead = {
  chave: string; codigo: string; nome: string; email?: string; whatsapp: string; whatsapp_questionario?: string;
  empresa?: string; turma: string; usado_em: string | null;
};

export type StatusConvidado = "Veio" | "Veio em outro dia" | "Não veio" | "A confirmar";
export const VEIO: StatusConvidado[] = ["Veio", "Veio em outro dia"];

export type ConvidadoInforma = {
  id: string; nome: string; empresa: string; codigo: string;
  turma: string | null;        // turma marcada (AAAA-MM-DD)
  status: StatusConvidado;
  dataPresenca: string | null; // dia em que esteve na sala (ou marcado à mão)
  telefones: string[];         // 8 últimos dígitos, do lead e do questionário
  proprioPonto: boolean;       // o próprio ponto de contato usou o cupom
};

const LIGACOES = new Set(["de", "da", "do", "das", "dos", "e"]);
const palavrasNome = (n: string) => semAcento(n).split(/[^a-z0-9]+/).filter((w) => w && !LIGACOES.has(w));
const oito = (t: string | null | undefined) => (telefoneValido(t) ? (t || "").replace(/\D/g, "").slice(-8) : "");

// Mesmo nome: primeiro nome igual e pelo menos 2 palavras em comum (sem acento, minúsculo).
export function mesmoNome(a: string, b: string) {
  const pa = palavrasNome(a), pb = palavrasNome(b);
  if (!pa.length || !pb.length || pa[0] !== pb[0]) return false;
  return new Set(pa.filter((w) => pb.includes(w))).size >= 2;
}

// O WhatsApp casa pelos 8 últimos dígitos: ignora DDI, DDD e o 9 extra.
export const mesmoTelefone = (a: string, b: string) => !!oito(a) && oito(a) === oito(b);

const telefonesDo = (l: Lead) => [...new Set([oito(l.whatsapp), oito(l.whatsapp_questionario)].filter(Boolean))];

// Presenças da pessoa: primeiro pelo WhatsApp; sem nenhuma pelo WhatsApp, pelo nome.
export function presencasDe<P extends Presenca>(p: { nome: string; telefones: string[] }, presencas: P[]): P[] {
  const porTel = presencas.filter((x) => oito(x.whatsapp) && p.telefones.includes(oito(x.whatsapp)));
  return porTel.length ? porTel : presencas.filter((x) => mesmoNome(p.nome, x.nome));
}

// Linhas para a tabela presencas, uma por pessoa por dia e fonte (repetir não duplica).
// dia: "15/10" ou "2026-10-15". Sem dia válido ou sem nome e telefone, a linha é ignorada.
export type PresencaRecebida = { dia: string; nome?: string; whatsapp?: string; email?: string };
export function linhasDePresenca(lista: PresencaRecebida[], fonte: Presenca["fonte"], hoje: string, quem = "") {
  const out = new Map<string, Presenca & { chave: string; registrado_por: string }>();
  for (const p of lista) {
    if (!p || typeof p.dia !== "string") continue;
    const data = dataDaTurmaWorkshop(p.dia, hoje);
    const nome = (p.nome || "").trim().replace(/\s+/g, " "), whatsapp = (p.whatsapp || "").trim(), email = (p.email || "").trim().toLowerCase();
    const quemE = oito(whatsapp) || email || palavrasNome(nome).join(" ");
    if (!data || !quemE) continue;
    const chave = `${data}|${fonte}|${quemE}`;
    out.set(chave, { chave, data, nome, whatsapp, email, fonte, registrado_por: quem });
  }
  return [...out.values()];
}

// Lista colada na tela de turmas (presença manual): uma pessoa por linha, com nome, WhatsApp ou os dois
// ("Maria Clara Dias, (84) 98888-7777", "Maria Clara Dias" ou "84988887777").
export function lerListaColada(texto: string, dia: string): PresencaRecebida[] {
  return texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const tel = (l.match(/[+(]?\d[\d\s().-]{8,}\d/) || [""])[0];
    const nome = l.replace(tel, " ").replace(/[,;\t|]+/g, " ").replace(/\s+/g, " ").trim();
    return { dia, nome, whatsapp: tel.trim() };
  });
}

type Grupo = { lead: Lead; nome: string; telefones: string[]; turma: string | null };

// Mesma pessoa inscrita mais de uma vez (mesmo telefone ou mesmo nome) conta uma vez; fica a inscrição mais recente.
export function semDuplicados(leads: Lead[]): Grupo[] {
  const grupos: Grupo[] = [];
  const recentes = [...leads].sort((a, b) => (b.usado_em || "").localeCompare(a.usado_em || ""));
  for (const l of recentes) {
    const tels = telefonesDo(l);
    const g = grupos.find((x) => tels.some((t) => x.telefones.includes(t)) || mesmoNome(x.nome, l.nome));
    if (g) { for (const t of tels) if (!g.telefones.includes(t)) g.telefones.push(t); continue; }
    grupos.push({ lead: l, nome: l.nome, telefones: tels, turma: dataDaTurma("", l.turma, l.usado_em || `${new Date().getFullYear()}-01-01`) || null });
  }
  return grupos;
}

export function statusDoConvidado(g: { nome: string; telefones: string[]; turma: string | null }, presencas: Presenca[], turmas: Turma[], agora = new Date()) {
  const datas = [...new Set(presencasDe(g, presencas).map((p) => p.data))].sort();
  const r = (status: StatusConvidado, dataPresenca: string | null = null) => ({ status, dataPresenca });
  if (g.turma && datas.includes(g.turma)) return r("Veio", g.turma);
  if (datas.length) return r("Veio em outro dia", datas.find((d) => !g.turma || d > g.turma) || datas[datas.length - 1]);
  if (!g.turma || !turmaEncerrou(g.turma, turmas, agora) || g.turma < INICIO_ACESSOS) return r("A confirmar");
  return r("Não veio");
}

// Convidados de um ponto de contato (inscrições com o cupom dele), sem duplicados, cada um com o status.
export function convidadosInforma(
  ponto: { nome: string; telefone?: string }, leads: Lead[], presencas: Presenca[], turmas: Turma[], agora = new Date(),
): ConvidadoInforma[] {
  const telPonto = oito(ponto.telefone);
  const ordem: Record<StatusConvidado, number> = { "Veio": 0, "Veio em outro dia": 1, "A confirmar": 2, "Não veio": 3 };
  return semDuplicados(leads).map((g) => ({
    id: g.lead.chave, nome: g.nome, empresa: g.lead.empresa || "", codigo: g.lead.codigo, turma: g.turma, telefones: g.telefones,
    proprioPonto: (!!telPonto && g.telefones.includes(telPonto)) || mesmoNome(g.nome, ponto.nome),
    ...statusDoConvidado(g, presencas, turmas, agora),
  })).sort((a, b) => ordem[a.status] - ordem[b.status] || a.nome.localeCompare(b.nome, "pt"));
}

// Convidado do anfitrião (tabela convidados: pelo cupom dele ou marcado no Funil) no formato de inscrição, para entrar
// no "Agradecer / Informar" junto com quem usou os cupons dele. A presença continua vindo só da tabela presencas.
export function leadDeConvidado(c: {
  id: string; nome: string; whatsapp: string; email?: string; empresa?: string; codigo?: string | null; cupom_usado?: string | null;
  inscrito_em?: string | null; criado_em?: string | null;
}, dataTurma: string | null): Lead {
  return {
    chave: `convidado:${c.id}`, codigo: c.codigo || c.cupom_usado || "", nome: c.nome, email: c.email || "", whatsapp: c.whatsapp,
    empresa: c.empresa || "", turma: dataTurma ? `${diaMes(dataTurma)}/${dataTurma.slice(0, 4)}` : "", usado_em: c.inscrito_em || c.criado_em || null,
  };
}

// Convidados do ponto de contato (mesma lista da seção Pontos de contato: carteira com cupom pessoal, quem usou o cupom
// dele, código parecido ou ligado) no formato de inscrição. Só entra quem se inscreveu (usou o cupom, se inscreveu ou
// foi); quem só recebeu o cupom fica de fora. O WhatsApp do questionário vem da inscrição, quando houver.
export function leadsDoPonto(
  convidados: { id: string; nome: string; telefone: string; empresa: string; cupom: string; inscrito: boolean; data: string | null; quando: string | null }[],
  inscricoes: Lead[] = [],
): Lead[] {
  const porChave = new Map(inscricoes.map((l) => [`uso:${l.chave}`, l]));
  return convidados.filter((c) => c.inscrito).map((c) => ({
    chave: c.id, codigo: c.cupom, nome: c.nome, whatsapp: c.telefone, empresa: c.empresa,
    whatsapp_questionario: porChave.get(c.id)?.whatsapp_questionario || "",
    turma: c.data ? `${diaMes(c.data)}/${c.data.slice(0, 4)}` : "", usado_em: c.quando,
  }));
}

// ---------- filtro por turma ----------

// Turma de cada convidado para o filtro: o dia em que esteve na sala ou, sem presença, a turma que marcou.
export const turmaDoFiltro = (c: Pick<ConvidadoInforma, "status" | "dataPresenca" | "turma">) => (VEIO.includes(c.status) ? c.dataPresenca : c.turma);

// Turmas que aparecem no filtro do "Agradecer / Informar", da mais recente para a mais antiga, com quantos vieram.
export function turmasDoFiltro(convidados: ConvidadoInforma[]) {
  const m = new Map<string, { data: string; vieram: number; total: number }>();
  for (const c of convidados) {
    const d = turmaDoFiltro(c);
    if (!d) continue;
    const t = m.get(d) || { data: d, vieram: 0, total: 0 };
    t.total++;
    if (VEIO.includes(c.status)) t.vieram++;
    m.set(d, t);
  }
  return [...m.values()].sort((a, b) => b.data.localeCompare(a.data));
}

// Turma marcada ao abrir: a mais recente com convidado presente; sem nenhum presente, a mais recente que já aconteceu.
export function turmaPadrao(convidados: ConvidadoInforma[], hoje: string) {
  const ts = turmasDoFiltro(convidados);
  return (ts.find((t) => t.vieram > 0) || ts.find((t) => t.data <= hoje) || ts[ts.length - 1])?.data ?? null;
}

// Só os convidados das turmas escolhidas.
export const filtrarPorTurmas = (convidados: ConvidadoInforma[], turmas: Set<string>) =>
  convidados.filter((c) => { const d = turmaDoFiltro(c); return !!d && turmas.has(d); });

// Contagem do botão "Agradecer / Informar (vieram/total)", com a turma que vem marcada ao abrir.
export function contagemInforma(convidados: ConvidadoInforma[], hoje: string) {
  const padrao = turmaPadrao(convidados, hoje);
  const lista = padrao ? filtrarPorTurmas(convidados, new Set([padrao])) : convidados;
  return { vieram: lista.filter((c) => VEIO.includes(c.status)).length, total: lista.length, turma: padrao };
}

// ---------- código de fora ligado a um ponto de contato ----------

const SEM_CARTEIRA = ["", "Outros", "Verificar", "Sem ponto de contato"];

// Quem usou o código e já está na carteira de outro ponto de contato.
// passar: cadastrados pela rotina do workshop na carteira do Walter Danilo (o closer, que não foi quem convidou): vão
//   sozinhos para o ponto de contato do código (pedido do Bruno em 16/10/2026).
// decidir: na carteira de outro ponto de contato de verdade: a carteira não muda sozinha, cada caso é decidido.
export type CasoCarteira = { contato_id: string; nome: string; atual: string };
export function conflitosDeCarteira(
  usos: { codigo: string; nome: string; whatsapp: string }[], codigo: string, ponto: string,
  contatos: { id: string; nome: string; telefone: string; ponto_contato: string; origem?: string; removido_em?: string | null }[],
) {
  const vivos = contatos.filter((c) => !c.removido_em);
  const passar = new Map<string, CasoCarteira>(), decidir = new Map<string, CasoCarteira>();
  for (const u of usos) {
    if (u.codigo.toLowerCase() !== codigo.toLowerCase()) continue;
    const t = oito(u.whatsapp);
    const c = (t && vivos.find((x) => oito(x.telefone) === t)) || (!t ? vivos.find((x) => mesmoNome(x.nome, u.nome)) : undefined);
    if (!c || SEM_CARTEIRA.includes(c.ponto_contato) || c.ponto_contato === ponto) continue;
    const caso = { contato_id: c.id, nome: c.nome, atual: c.ponto_contato };
    (c.ponto_contato === PONTO_WORKSHOP && c.origem === "workshop" ? passar : decidir).set(c.id, caso);
  }
  const ord = (m: Map<string, CasoCarteira>) => [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
  return { passar: ord(passar), decidir: ord(decidir) };
}

// ---------- mensagem ----------

// Primeiro e último nome, sem símbolos: "daniel lucas olinto mendes" -> "Daniel Mendes".
export function nomeCurto(nome: string) {
  const w = nome.replace(/[[\]{}()<>—–_*~]/g, " ").trim().split(/\s+/).filter(Boolean);
  const meio = w.slice(1).filter((x) => !LIGACOES.has(x.toLowerCase()));
  const partes = [w[0], meio[meio.length - 1]].filter(Boolean) as string[];
  return partes.map((p) => (p === p.toUpperCase() || p === p.toLowerCase() ? cap(p) : p)).join(" ");
}

// Nomes masculinos que terminam em "a".
const MASCULINOS_EM_A = new Set(["luca", "lucca", "joshua", "nikita", "jonatha", "elba"]);
// "no Manoel", "na Maria": pelo final do primeiro nome; na dúvida, "no".
export function artigo(nome: string) {
  const p = semAcento(nome.trim().split(/\s+/)[0] || "");
  return p.endsWith("a") && !MASCULINOS_EM_A.has(p) ? "a" : "o";
}

// Envio liberado só com turma aberta cadastrada, pelo menos uma escolhida e mensagem preenchida.
export const podeEnviar = (abertas: number, escolhidas: number, texto: string) => abertas > 0 && escolhidas > 0 && !!texto.trim();

export type DadosMensagem ={ ponto: string; vieram: string[]; faltaram: string[]; pontoVeio?: boolean; turmas: Pick<Turma, "data" | "inicio">[] };

// Mensagem pronta para mandar ao ponto de contato: sem travessão, colchetes ou notas internas.
export function mensagemInforma(d: DadosMensagem): string {
  const nome = firstName(d.ponto);
  const vieram = [...(d.pontoVeio ? ["você"] : []), ...d.vieram.map(nomeCurto)];
  const faltaram = d.faltaram.map(nomeCurto);
  if (!vieram.length && !faltaram.length) return "";
  const datas = datasDaMensagem(d.turmas);
  const proximas = d.turmas.length === 1 ? `a próxima turma é ${datas}` : `as próximas turmas são ${datas}`;
  const toque = faltaram.length === 1 ? `n${artigo(d.faltaram[0])} ${faltaram[0].split(" ")[0]}` : "neles";
  const linhaVieram = (comNumero: boolean) =>
    vieram.length === 1 ? `Veio: ${vieram[0]}.` : `Vieram${comNumero ? ` (${vieram.length})` : ""}: ${juntarNomes(vieram)}.`;
  let texto: string;
  if (!faltaram.length) {
    texto = [
      `Fala, ${nome}! Retorno dos seus convidados no workshop Gestão com IA: 100% de presença!`,
      linhaVieram(false),
      `Se tiver mais gente na sua rede com esse perfil, tem vaga ${d.turmas.length === 1 ? "na próxima turma" : "nas próximas turmas"}: ${datas}. Valeu demais!`,
    ].join("\n\n");
  } else if (!vieram.length) {
    const a = artigo(d.faltaram[0]);
    texto = [
      `Fala, ${nome}! Passando pra dar o retorno dos seus convidados no workshop Gestão com IA.`,
      faltaram.length === 1 ? `Infelizmente ${a} ${faltaram[0]} não conseguiu ir.` : `Infelizmente nenhum deles conseguiu ir: ${juntarNomes(faltaram)}.`,
      `Ainda dá tempo: ${proximas}. Será que rola você dar um toque ${toque}? Convite vindo de você pesa bem mais que o nosso.`,
    ].join("\n\n");
  } else {
    texto = [
      `Fala, ${nome}! Passando pra te dar o retorno dos seus convidados no workshop Gestão com IA. Valeu demais pela indicação!`,
      linhaVieram(true),
      faltaram.length === 1 ? `Não conseguiu ir: ${faltaram[0]}.` : `Não conseguiram ir (${faltaram.length}): ${juntarNomes(faltaram)}.`,
      `${faltaram.length === 1 ? "Ainda dá tempo" : "Quem não conseguiu ir ainda dá tempo"}: ${proximas}. Se puder dar um toque ${toque}, ajuda demais. Convite vindo de você pesa bem mais que o nosso.`,
    ].join("\n\n");
  }
  return texto.replace(/[—–[\]]/g, "");
}
