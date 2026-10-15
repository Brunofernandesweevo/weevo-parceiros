// Quem usou cada cupom no weevoedu.com: leitura do CSV de leads do admin/dash e resumo por quem convidou.
// Funções puras, testadas em usos-cupom.test.ts.

import { so8 } from "./integracao";
import type { Codigo, CupomAvulso, CupomPonto } from "./parceiros";

export type UsoCupom = {
  chave: string;
  codigo: string;
  nome: string;
  email: string;
  whatsapp: string;
  empresa: string;
  situacao: string;
  valor_pago: number | null;
  turma: string;
  usado_em: string | null;
};

// O que o admin/dash escreve na coluna "cupom" quando não houve cupom de verdade.
const SEM_CUPOM = /^(pagamento n[ãa]o conclu[íi]do|sem cupom|hist[óo]rico indispon[íi]vel|-|)$/i;
export const ehCodigo = (t: string) => !SEM_CUPOM.test(t.trim()) && /^[A-Za-z0-9_-]{3,40}$/.test(t.trim());

export const chaveUso = (codigo: string, email: string, whatsapp: string) =>
  `${codigo.trim().toLowerCase()}|${email.trim().toLowerCase() || so8(whatsapp)}`;

// CSV com aspas ("a","b ""c""",d), separado por vírgula ou ponto e vírgula.
export function lerCSV(texto: string): string[][] {
  const t = texto.replace(/^﻿/, "");
  const sep = (t.split("\n", 1)[0].match(/;/g)?.length || 0) > (t.split("\n", 1)[0].match(/,/g)?.length || 0) ? ";" : ",";
  const linhas: string[][] = [];
  let linha: string[] = [], campo = "", aspas = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (aspas) {
      if (ch === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') aspas = false;
      else campo += ch;
    } else if (ch === '"') aspas = true;
    else if (ch === sep) { linha.push(campo); campo = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      linha.push(campo); campo = "";
      if (linha.some((c) => c !== "")) linhas.push(linha);
      linha = [];
    } else campo += ch;
  }
  linha.push(campo);
  if (linha.some((c) => c !== "")) linhas.push(linha);
  return linhas;
}

// "05/10/2026, 17:00:01" (horário de Brasília) -> "2026-10-05T17:00:01-03:00"
export function dataDoDash(t: string): string | null {
  const m = t.trim().match(/^(\d{2})\/(\d{2})\/(\d{4}),?\s*(\d{2}):(\d{2})(?::(\d{2}))?/);
  return m ? `${m[3]}-${m[2]}-${m[1]}T${m[4]}:${m[5]}:${m[6] || "00"}-03:00` : null;
}

// Data do dash ("05/10/2026, 17:00:01") ou ISO ("2026-10-05T20:00:01.000Z", vinda da rota de leads).
export function dataDoLead(t: string): string | null {
  const dash = dataDoDash(t);
  if (dash) return dash;
  return /^\d{4}-\d{2}-\d{2}/.test(t.trim()) && !isNaN(Date.parse(t.trim())) ? new Date(t.trim()).toISOString() : null;
}

// Leads do weevoedu.com com cupom de verdade, cada um com os campos do CSV do admin/dash
// (cupom, nome, email, whatsapp, empresa_cargo, situacao, valor_pago, turma, criado_em).
// Repetições da mesma pessoa no mesmo código viram uma só, ficando a mais recente (a situação mais atual, ex.: "Pago").
export function usosDosLeads(leads: Record<string, unknown>[]): UsoCupom[] {
  const porChave = new Map<string, UsoCupom>();
  for (const l of leads) {
    const v = (k: string) => (l[k] == null ? "" : String(l[k]).trim());
    const codigo = v("cupom");
    if (!ehCodigo(codigo)) continue;
    const valor = v("valor_pago").replace(",", ".");
    const uso: UsoCupom = {
      chave: chaveUso(codigo, v("email"), v("whatsapp")), codigo, nome: v("nome"), email: v("email").toLowerCase(), whatsapp: v("whatsapp"),
      empresa: v("empresa_cargo"), situacao: v("situacao"), valor_pago: valor && !isNaN(Number(valor)) ? Number(valor) : null,
      turma: v("turma"), usado_em: dataDoLead(v("criado_em")),
    };
    const antes = porChave.get(uso.chave);
    if (!antes || (uso.usado_em || "") > (antes.usado_em || "")) porChave.set(uso.chave, uso);
  }
  return [...porChave.values()];
}

// Data do workshop em AAAA-MM-DD. Aceita "data_evento" (AAAA-MM-DD) ou a "turma" do dash ("07/10", sem ano:
// usa o ano da inscrição, ou o seguinte se a turma cair mais de 2 meses antes dela, como inscrição em dezembro para janeiro).
export function dataDaTurma(dataEvento: string, turma: string, usadoEm: string | null): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dataEvento.trim())) return dataEvento.trim();
  const m = turma.trim().match(/^(\d{2})\/(\d{2})(?:\/(\d{4}))?$/);
  if (!m) return "";
  if (m[3]) return `${m[3]}-${m[2]}-${m[1]}`;
  if (!usadoEm) return "";
  const ano = Number(usadoEm.slice(0, 4));
  const data = `${ano}-${m[2]}-${m[1]}`;
  return Date.parse(data) < Date.parse(usadoEm.slice(0, 10)) - 60 * 864e5 ? `${ano + 1}-${m[2]}-${m[1]}` : data;
}

// Dados de inscrição de um lead (para criar o convidado do anfitrião). "empresa_cargo" vem como "Empresa · Cargo".
export function inscricaoDoLead(l: Record<string, unknown>) {
  const v = (k: string) => (l[k] == null ? "" : String(l[k]).trim());
  const [empresa = "", cargo = ""] = v("empresa_cargo").split(/\s+·\s+/);
  return {
    codigo: v("cupom"), nome: v("nome"), whatsapp: v("whatsapp"), email: v("email").toLowerCase(),
    empresa: v("empresa") || empresa, cargo: v("cargo") || cargo, funcionarios: v("funcionarios"),
    data_evento: dataDaTurma(v("data_evento"), v("turma"), dataDoLead(v("criado_em"))),
  };
}

// Linhas do CSV "leads-weevo" baixado no admin/dash (importação manual, reserva da busca automática).
export function leadsDoCSV(texto: string): { leads: Record<string, string>[]; erro?: string } {
  const [cab, ...linhas] = lerCSV(texto);
  if (!cab) return { leads: [], erro: "arquivo_vazio" };
  const nomes = cab.map((c) => c.trim().toLowerCase());
  if (!nomes.includes("cupom")) return { leads: [], erro: "sem_coluna_cupom" };
  return { leads: linhas.map((l) => Object.fromEntries(nomes.map((n, k) => [n, l[k] ?? ""]))) };
}

export function usosDoCSV(texto: string): { usos: UsoCupom[]; erro?: string } {
  const { leads, erro } = leadsDoCSV(texto);
  return erro ? { usos: [], erro } : { usos: usosDosLeads(leads) };
}

// ---------- resumo por quem convidou ----------

type ContatoUso = { id: string; nome: string; empresa: string; cupom: string | null; ponto_contato: string; removido_em?: string | null };
type UsoLido = Pick<UsoCupom, "codigo">;

export type Origem = { tipo: "convite_parceiro" | "pacote" | "cortesia" | "ponto" | "fora"; quem: string; dono: string };

// De onde veio cada código: convite ao parceiro (quem convidou = ponto de contato), pacote (o anfitrião),
// cortesia Weevo ou código criado fora do sistema.
export function origemDoCodigo(contatos: ContatoUso[], codigos: Codigo[], avulsos: CupomAvulso[], nomeDe: (id: string) => string, doPonto: CupomPonto[] = []) {
  const mapa = new Map<string, Origem>();
  for (const c of contatos) if (c.cupom && !c.removido_em)
    mapa.set(c.cupom.toLowerCase(), { tipo: "convite_parceiro", quem: c.ponto_contato || "Sem ponto de contato", dono: c.nome + (c.empresa ? ` (${c.empresa})` : "") });
  for (const c of codigos) mapa.set(c.codigo.toLowerCase(), { tipo: "pacote", quem: nomeDe(c.anfitriao_id), dono: nomeDe(c.anfitriao_id) });
  for (const c of avulsos) mapa.set(c.codigo.toLowerCase(), { tipo: "cortesia", quem: "Cortesia Weevo", dono: c.nome + (c.empresa ? ` (${c.empresa})` : "") });
  for (const c of doPonto) mapa.set(c.codigo.toLowerCase(), { tipo: "ponto", quem: c.ponto_contato, dono: c.contato_id ? nomeDe(c.contato_id) : "" });
  return (codigo: string): Origem => mapa.get(codigo.toLowerCase()) || { tipo: "fora", quem: "Código fora do sistema", dono: "" };
}

export type LinhaResumo = { quem: string; tipo: Origem["tipo"]; usos: number; codigos: string[] };

export function resumoPorQuem(usos: UsoLido[], origem: (codigo: string) => Origem): LinhaResumo[] {
  const m = new Map<string, LinhaResumo>();
  for (const u of usos) {
    const o = origem(u.codigo);
    const chave = o.tipo === "fora" ? `fora|${u.codigo.toUpperCase()}` : `${o.tipo}|${o.quem}`;
    const quem = o.tipo === "fora" ? u.codigo.toUpperCase() : o.quem;
    const l = m.get(chave) || { quem, tipo: o.tipo, usos: 0, codigos: [] };
    l.usos++;
    if (!l.codigos.includes(u.codigo.toUpperCase())) l.codigos.push(u.codigo.toUpperCase());
    m.set(chave, l);
  }
  return [...m.values()].sort((a, b) => Number(a.tipo === "fora") - Number(b.tipo === "fora") || b.usos - a.usos || a.quem.localeCompare(b.quem));
}

// ---------- anfitriões não identificados ----------

export type CodigoExterno = { codigo: string; situacao: "anfitriao" | "ignorado"; anfitriao_id: string | null; motivo: string; resolvido_em: string; resolvido_por: string | null };
type UsoExterno = { codigo: string; nome: string; empresa: string; whatsapp: string; situacao: string; turma: string; usado_em: string | null };
export type LinhaExterno = { codigo: string; usos: UsoExterno[]; turmas: string[]; ultimo: string | null; sugestao: string; resolvido: CodigoExterno | null };

// Nome provável do anfitrião a partir do código: SCOPO100 -> "Scopo", CONVIDADO_NELSON_PEDROZA -> "Nelson Pedroza".
export function nomeDoCodigo(codigo: string) {
  return codigo.replace(/^(convidad[oa]s?|cortesia|convite|associad[oa])_/i, "").replace(/\d+$/, "").replace(/[_-]+/g, " ").trim()
    .toLowerCase().replace(/(^|\s)\S/g, (l) => l.toUpperCase());
}

// Códigos usados no weevoedu.com que não são de nenhum anfitrião, ponto de contato, convite ao parceiro ou cortesia do
// sistema. Pendentes primeiro (mais pessoas e uso mais recente no topo); os já resolvidos vêm marcados.
export function codigosNaoIdentificados(usos: UsoExterno[], origem: (codigo: string) => Origem, externos: CodigoExterno[]): LinhaExterno[] {
  const resolvidos = new Map(externos.map((e) => [e.codigo.toLowerCase(), e]));
  const m = new Map<string, LinhaExterno>();
  for (const u of usos) {
    const k = u.codigo.toLowerCase();
    if (origem(u.codigo).tipo !== "fora" && !resolvidos.has(k)) continue;
    const l = m.get(k) || { codigo: u.codigo.toUpperCase(), usos: [], turmas: [], ultimo: null, sugestao: nomeDoCodigo(u.codigo), resolvido: resolvidos.get(k) || null };
    l.usos.push(u);
    if (u.turma && !l.turmas.includes(u.turma)) l.turmas.push(u.turma);
    if (u.usado_em && (!l.ultimo || u.usado_em > l.ultimo)) l.ultimo = u.usado_em;
    m.set(k, l);
  }
  return [...m.values()].sort((a, b) => Number(!!a.resolvido) - Number(!!b.resolvido) || b.usos.length - a.usos.length
    || (b.ultimo || "").localeCompare(a.ultimo || "") || a.codigo.localeCompare(b.codigo));
}

// ---------- quem indicou cada contato ----------

const so8x = (t: string | null | undefined) => (t || "").replace(/\D/g, "").slice(-8);
const semAc = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// Pessoa do time cujo nome bate com o do código: "Igor" -> "Igor Freire", "Cassio Maia" -> "Cassio Maia" (só se for único).
export function responsavelDoNome(nome: string, responsaveis: string[]) {
  const p = semAc(nome).split(/\s+/).filter(Boolean);
  if (!p.length) return null;
  const achados = responsaveis.filter((r) => { const q = semAc(r).split(/\s+/); return p.every((x) => q.includes(x)); });
  return achados.length === 1 ? achados[0] : null;
}

export type Indicacao = { quem: string; como: string };

type ContatoIndicado = { id: string; telefone: string; cupom: string | null; ponto_contato: string; origem?: string };
type UsoIndicado = { codigo: string; whatsapp: string; usado_em?: string | null };

// Quem indicou o contato, na ordem: cupom numerado de um ponto de contato ligado a ele; convite ao parceiro
// (cupom pessoal, quem convidou é o ponto de contato); cupom que ele usou no weevoedu.com (pelo WhatsApp);
// e, para quem não veio pelo workshop, o próprio ponto de contato da carteira.
export function quemIndicou(
  c: ContatoIndicado,
  ctx: { usosPorTel: Map<string, UsoIndicado[]>; origem: (codigo: string) => Origem; pontoDoContato: Map<string, string>;
    externos: Map<string, string>; responsaveis: string[]; nomeDe: (id: string) => string },
): Indicacao | null {
  const ponto = ctx.pontoDoContato.get(c.id);
  if (ponto) return { quem: ponto, como: "cupom do ponto de contato" };
  if (c.cupom && c.ponto_contato && c.origem !== "workshop") return { quem: c.ponto_contato, como: `convite ao parceiro (${c.cupom})` };
  const usos = [...(ctx.usosPorTel.get(so8x(c.telefone)) || [])].sort((a, b) => (b.usado_em || "").localeCompare(a.usado_em || ""));
  for (const u of usos) {
    const o = ctx.origem(u.codigo);
    const cod = u.codigo.toUpperCase();
    if (o.tipo === "convite_parceiro" || o.tipo === "ponto") return { quem: o.quem, como: `cupom ${cod}` };
    if (o.tipo === "pacote") return { quem: o.quem, como: `cupom do anfitrião ${cod}` };
    if (o.tipo === "cortesia") return { quem: "Cortesia Weevo", como: `cupom ${cod}` };
    const anf = ctx.externos.get(u.codigo.toLowerCase());
    if (anf) return { quem: ctx.nomeDe(anf), como: `cupom ${cod}` };
    const resp = responsavelDoNome(nomeDoCodigo(u.codigo), ctx.responsaveis);
    if (resp) return { quem: resp, como: `cupom ${cod}` };
    return { quem: cod, como: "cupom de fora do sistema" };
  }
  if (c.origem !== "workshop" && c.ponto_contato && !["Sem ponto de contato", "Outros", "Verificar"].includes(c.ponto_contato))
    return { quem: c.ponto_contato, como: "ponto de contato" };
  return null;
}
