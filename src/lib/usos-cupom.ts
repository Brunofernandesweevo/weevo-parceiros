// Quem usou cada cupom no weevoedu.com: leitura do CSV de leads do admin/dash e resumo por quem convidou.
// Funções puras, testadas em usos-cupom.test.ts.

import { so8 } from "./integracao";
import type { Codigo, CupomAnfitriao, CupomAvulso, CupomPonto } from "./parceiros";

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

type ContatoUso = {
  id: string; nome: string; empresa: string; cupom: string | null; ponto_contato: string; removido_em?: string | null; juntado_a?: string | null;
  status?: string; do_time?: boolean;
};

const SAIDAS_FUNIL = ["Faltou ao workshop", "Não tem interesse", "Não tem perfil para parceria nem para cliente"];
// Cupom do card "Interessado em parceria" ainda sem cadastro de parceiro (migração 0025) cujo dono o servidor não mexe:
// o uso fica em "Anfitriões não identificados" com este aviso. null = o uso liga ao dono normalmente.
export function avisoDoCupomPendente(c: Pick<CupomAnfitriao, "anfitriao_id" | "contato_id">, porId: Map<string, ContatoUso>): string | null {
  if (c.anfitriao_id || !c.contato_id) return null;
  let d = porId.get(c.contato_id);
  if (d?.removido_em && d.juntado_a) d = porId.get(d.juntado_a);
  if (!d || d.removido_em) return "dono excluído";
  if (d.do_time) return "dono é do time";
  if (SAIDAS_FUNIL.includes(d.status || "")) return "dono numa saída do funil";
  return null;
}
type UsoLido = Pick<UsoCupom, "codigo">;

export type Origem = { tipo: "convite_parceiro" | "pacote" | "cortesia" | "ponto" | "fora"; quem: string; dono: string };

// De onde veio cada código: convite ao parceiro (quem convidou = ponto de contato), pacote (o anfitrião),
// cortesia Weevo ou código criado fora do sistema.
export function origemDoCodigo(contatos: ContatoUso[], codigos: Codigo[], avulsos: CupomAvulso[], nomeDe: (id: string) => string, doPonto: CupomPonto[] = [], doAnfitriao: CupomAnfitriao[] = []) {
  const mapa = new Map<string, Origem>();
  const vivos = new Map(contatos.filter((c) => !c.removido_em).map((c) => [c.id, c]));
  for (const c0 of contatos) {
    // Cadastro duplicado juntado a outro (migração 0024): o cupom dele conta como do cadastro que ficou.
    const c = c0.removido_em ? (c0.juntado_a ? vivos.get(c0.juntado_a) : undefined) : c0;
    if (c0.cupom && c)
      mapa.set(c0.cupom.toLowerCase(), { tipo: "convite_parceiro", quem: c.ponto_contato || "Sem ponto de contato", dono: c.nome + (c.empresa ? ` (${c.empresa})` : "") });
  }
  for (const c of codigos) mapa.set(c.codigo.toLowerCase(), { tipo: "pacote", quem: nomeDe(c.anfitriao_id), dono: nomeDe(c.anfitriao_id) });
  for (const c of avulsos) mapa.set(c.codigo.toLowerCase(), { tipo: "cortesia", quem: "Cortesia Weevo", dono: c.nome + (c.empresa ? ` (${c.empresa})` : "") });
  for (const c of doPonto) mapa.set(c.codigo.toLowerCase(), { tipo: "ponto", quem: c.ponto_contato, dono: c.contato_id ? nomeDe(c.contato_id) : "" });
  // Cupom único do anfitrião conta como dele, igual ao pacote. O do card "Interessado em parceria" conta como do contato
  // que recebeu, a não ser que ele tenha sido excluído, seja do time ou esteja numa saída do funil.
  const porId = new Map(contatos.map((c) => [c.id, c]));
  for (const c of doAnfitriao) {
    if (avisoDoCupomPendente(c, porId)) continue;
    const dono = c.anfitriao_id || c.contato_id || "";
    mapa.set(c.codigo.toLowerCase(), { tipo: "pacote", quem: nomeDe(dono), dono: nomeDe(dono) });
  }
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

export type CodigoExterno = {
  codigo: string; situacao: "anfitriao" | "ignorado" | "ponto"; anfitriao_id: string | null; ponto_contato?: string | null;
  motivo: string; resolvido_em: string; resolvido_por: string | null;
};
type UsoExterno = { codigo: string; nome: string; empresa: string; whatsapp: string; situacao: string; turma: string; usado_em: string | null; classe?: ClasseUso | null };
export type LinhaExterno = {
  codigo: string; usos: UsoExterno[]; turmas: string[]; ultimo: string | null; sugestao: string; resolvido: CodigoExterno | null;
  // Dono do código já no CRM, quando outra pessoa usou (convite repassado): sugestão para ligar, nunca ligado sozinho.
  dono: DonoCodigo | null;
};
// Todas as pessoas que usaram o código são o próprio dono (cupom antigo).
export const soUsoProprio = (l: LinhaExterno) => l.usos.length > 0 && l.usos.every((u) => u.classe?.tipo === "proprio");

// Nome provável do anfitrião a partir do código: SCOPO100 -> "Scopo", CONVIDADO_NELSON_PEDROZA -> "Nelson Pedroza".
export function nomeDoCodigo(codigo: string) {
  return codigo.replace(/^(convidad[oa]s?|cortesias?|convite|associad[oa])_/i, "").replace(/\d+$/, "").replace(/[_-]+/g, " ").trim()
    .toLowerCase().replace(/(^|\s)\S/g, (l) => l.toUpperCase());
}

// Códigos usados no weevoedu.com que não são de nenhum anfitrião, ponto de contato, convite ao parceiro ou cortesia do
// sistema. Pendentes primeiro (mais pessoas e uso mais recente no topo); os já resolvidos vêm marcados.
// Com o classificador, cada uso vem marcado (uso próprio, repassado, dono desconhecido) e o cupom pessoal de um contato
// também entra quando outra pessoa o usou (convite repassado), já com o dono sugerido.
export function codigosNaoIdentificados(usos: UsoExterno[], origem: (codigo: string) => Origem, externos: CodigoExterno[], classificar?: Classificador): LinhaExterno[] {
  const resolvidos = new Map(externos.map((e) => [e.codigo.toLowerCase(), e]));
  const m = new Map<string, LinhaExterno>();
  for (const u0 of usos) {
    const k = u0.codigo.toLowerCase();
    const tipo = origem(u0.codigo).tipo;
    const classe = classificar ? classificar(u0) : null;
    const repassado = tipo === "convite_parceiro" && classe?.tipo === "repassado";
    if (tipo !== "fora" && !repassado && !resolvidos.has(k)) continue;
    const u = { ...u0, classe };
    const l = m.get(k) || { codigo: u.codigo.toUpperCase(), usos: [], turmas: [], ultimo: null, sugestao: nomeDoCodigo(u.codigo), resolvido: resolvidos.get(k) || null, dono: null };
    if (!l.dono && classe?.tipo === "repassado") l.dono = classe.dono;
    l.usos.push(u);
    if (u.turma && !l.turmas.includes(u.turma)) l.turmas.push(u.turma);
    if (u.usado_em && (!l.ultimo || u.usado_em > l.ultimo)) l.ultimo = u.usado_em;
    m.set(k, l);
  }
  return [...m.values()].sort((a, b) => Number(!!a.resolvido) - Number(!!b.resolvido) || Number(soUsoProprio(a)) - Number(soUsoProprio(b))
    || b.usos.length - a.usos.length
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

type ContatoIndicado = { id: string; nome?: string; telefone: string; cupom: string | null; ponto_contato: string; origem?: string };
type UsoIndicado = { codigo: string; whatsapp: string; usado_em?: string | null };

// Quem indicou o contato, na ordem: cupom numerado de um ponto de contato ligado a ele; convite ao parceiro
// (cupom pessoal, quem convidou é o ponto de contato); cupom que ele usou no weevoedu.com (pelo WhatsApp);
// e, para quem não veio pelo workshop, o próprio ponto de contato da carteira.
export function quemIndicou(
  c: ContatoIndicado,
  ctx: { usosPorTel: Map<string, UsoIndicado[]>; origem: (codigo: string) => Origem; pontoDoContato: Map<string, string>;
    externos: Map<string, string>; responsaveis: string[]; nomeDe: (id: string) => string; classificar?: Classificador;
    codigosDePonto?: Map<string, string> },
): Indicacao | null {
  const ponto = ctx.pontoDoContato.get(c.id);
  if (ponto) return { quem: ponto, como: "cupom do ponto de contato" };
  if (c.cupom && c.ponto_contato && c.origem !== "workshop") return { quem: c.ponto_contato, como: `convite ao parceiro (${c.cupom})` };
  const usos = [...(ctx.usosPorTel.get(so8x(c.telefone)) || [])].sort((a, b) => (b.usado_em || "").localeCompare(a.usado_em || ""));
  for (const u of usos) {
    const o = ctx.origem(u.codigo);
    const cod = u.codigo.toUpperCase();
    // O uso achado pelo telefone é do próprio contato.
    const cl = ctx.classificar?.({ codigo: u.codigo, nome: c.nome || "", whatsapp: u.whatsapp });
    if (o.tipo === "fora") {
      const anf = ctx.externos.get(u.codigo.toLowerCase());
      if (anf) return { quem: ctx.nomeDe(anf), como: `cupom ${cod}` };
      // Código de fora ligado a um ponto de contato (Anfitriões não identificados > Ligar a ponto de contato).
      const ponto = ctx.codigosDePonto?.get(u.codigo.toLowerCase());
      if (ponto) return { quem: ponto, como: `cupom ${cod}` };
    }
    // Usou o próprio cupom antigo: não diz quem indicou (o convite ao parceiro continua sendo do ponto de contato).
    if (cl?.tipo === "proprio") { if (o.tipo === "convite_parceiro") return { quem: o.quem, como: `convite ao parceiro (${cod})` }; continue; }
    if (cl?.tipo === "repassado") return { quem: cl.dono.nome, como: `convite repassado (${cod})` };
    if (o.tipo === "convite_parceiro" || o.tipo === "ponto") return { quem: o.quem, como: `cupom ${cod}` };
    if (o.tipo === "pacote") return { quem: o.quem, como: `cupom do anfitrião ${cod}` };
    if (o.tipo === "cortesia") return { quem: "Cortesia Weevo", como: `cupom ${cod}` };
    const resp = responsavelDoNome(nomeDoCodigo(u.codigo), ctx.responsaveis);
    if (resp) return { quem: resp, como: `cupom ${cod}` };
    // Código de fora sem dono conhecido: nunca mostra o código como se fosse uma pessoa.
  }
  if (c.origem !== "workshop" && c.ponto_contato && !["Sem ponto de contato", "Outros", "Verificar"].includes(c.ponto_contato))
    return { quem: c.ponto_contato, como: "ponto de contato" };
  return null;
}

// ---------- uso próprio x convite repassado (cupons com nome de pessoa) ----------
// Metodologia antiga: cada pessoa recebia um cupom com o próprio nome (CONVIDADO_X, CONVIDADA_X, CORTESIA_X, CONVITE_X
// ou só NOME_SOBRENOME). Usar o próprio cupom não faz de ninguém parceiro. Pedido do Bruno em 16/10/2026.

export type DonoCodigo = { tipo: "contato" | "anfitriao" | "ponto"; nome: string; id?: string };
export type ClasseUso =
  | { tipo: "proprio"; dono: DonoCodigo | null }
  | { tipo: "repassado"; dono: DonoCodigo }
  | { tipo: "desconhecido" };

const PREFIXO_PESSOAL = /^(convidad[oa]s?|cortesias?|convite|associad[oa])_/i;

// Código com nome de pessoa: tem o prefixo dos convites pessoais ou é NOME_SOBRENOME (sem números). Códigos genéricos
// da Weevo (WEEVO100, CARBONE100, RAYANE01...) não são.
export const codigoPessoal = (codigo: string) =>
  PREFIXO_PESSOAL.test(codigo) || /^[A-Za-zÀ-ÿ]{2,}(_[A-Za-zÀ-ÿ]{2,})+$/.test(codigo);

const palavras = (t: string) => semAc(t).split(/[^a-z0-9]+/).filter(Boolean);
// O nome da pessoa tem todas as palavras do código (o primeiro nome pode ser apelido: "Pri" -> "Priscilla").
export function nomeBate(nomePessoa: string, nomeCodigo: string) {
  const p = palavras(nomePessoa), c = palavras(nomeCodigo);
  if (!c.length || !p.length) return false;
  return c.every((x, i) => p.includes(x) || (i === 0 && x.length >= 3 && p.some((w) => w.startsWith(x))));
}

type ContatoDono = { id: string; nome: string; telefone: string; cupom: string | null; removido_em?: string | null };
type UsoClassificar = { codigo: string; nome: string; whatsapp: string };

// Monta o classificador uma vez (índices por cupom e por nome) e classifica cada uso. Só classifica cupom de fora do
// sistema ou cupom pessoal de contato (convite ao parceiro); os demais (pacote, ponto, cortesia) devolvem null.
export function criarClassificador(ctx: {
  contatos: ContatoDono[]; anfitrioes: Set<string>; responsaveis: string[]; origem: (codigo: string) => Origem;
}) {
  const vivos = ctx.contatos.filter((c) => !c.removido_em);
  const porCupom = new Map(vivos.filter((c) => c.cupom).map((c) => [c.cupom!.toLowerCase(), c]));
  const comoDono = (c: ContatoDono): DonoCodigo => ({ tipo: ctx.anfitrioes.has(c.id) ? "anfitriao" : "contato", nome: c.nome, id: c.id });
  const cache = new Map<string, { nome: string; contatos: ContatoDono[]; ponto: string | null }>();

  function donos(codigo: string) {
    const k = codigo.toLowerCase();
    if (cache.has(k)) return cache.get(k)!;
    const nome = nomeDoCodigo(codigo);
    const doCupom = porCupom.get(k);
    const r = doCupom
      ? { nome: doCupom.nome, contatos: [doCupom], ponto: null }
      : codigoPessoal(codigo)
        ? { nome, contatos: palavras(nome).length >= 2 ? vivos.filter((c) => nomeBate(c.nome, nome)) : [], ponto: responsavelDoNome(nome, ctx.responsaveis) }
        : { nome: "", contatos: [], ponto: null };
    cache.set(k, r);
    return r;
  }

  return (u: UsoClassificar): ClasseUso | null => {
    const o = ctx.origem(u.codigo);
    if (o.tipo !== "fora" && o.tipo !== "convite_parceiro") return null;
    const d = donos(u.codigo);
    if (!d.nome) return { tipo: "desconhecido" };
    const tel = so8x(u.whatsapp);
    // 1) Uso próprio: mesmo WhatsApp de um dono possível; sem como comparar telefone, o nome bate.
    const mesmoTel = tel.length === 8 ? d.contatos.find((c) => so8x(c.telefone) === tel) : undefined;
    if (mesmoTel) return { tipo: "proprio", dono: comoDono(mesmoTel) };
    const unico = d.contatos.length === 1 ? d.contatos[0] : null;
    const semTelefone = tel.length < 8 || !unico || so8x(unico.telefone).length < 8;
    if (semTelefone && !d.ponto && nomeBate(u.nome, d.nome)) return { tipo: "proprio", dono: unico ? comoDono(unico) : null };
    // 2) Repassado: outra pessoa usou e o dono está no CRM (um só contato com esse nome, ou um ponto de contato).
    if (unico) return { tipo: "repassado", dono: comoDono(unico) };
    const anf = d.contatos.filter((c) => ctx.anfitrioes.has(c.id));
    if (anf.length === 1) return { tipo: "repassado", dono: comoDono(anf[0]) };
    if (d.ponto && !d.contatos.length) return { tipo: "repassado", dono: { tipo: "ponto", nome: d.ponto } };
    // 3) Dono desconhecido.
    return { tipo: "desconhecido" };
  };
}
export type Classificador = ReturnType<typeof criarClassificador>;

// ---------- possíveis donos no funil (código de dono desconhecido) ----------
// Pedido do Bruno em 19/10/2026: para CONVIDADO_RAFAELLA, mostrar quem no funil (ou no time) pode ser a dona, para ele
// escolher e dizer se é parceiro ou ponto de contato. Só sugere; nada é ligado sem ele confirmar.

export type PossivelDono = {
  tipo: "contato" | "ponto"; nome: string; id?: string; detalhe: string; anfitriao: boolean;
  // Ponto de contato com o mesmo nome (o contato do funil é alguém do time).
  ponto: string | null;
};
type ContatoFunil = { id: string; nome: string; empresa: string; status: string; removido_em?: string | null };

// Palavras que não identificam ninguém (WEEVO100, CUPOM_VIP...).
const GENERICAS = new Set(["weevo", "cupom", "vip", "desconto", "imersao", "workshop", "promo", "black", "friday", "parceiro", "parceria"]);
// Letras repetidas contam uma vez: "Rafaella" = "Rafaela".
const enxuto = (w: string) => w.replace(/(.)\1+/g, "$1");
function umaLetraDeDiferenca(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, dif = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++dif > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return dif + (a.length - i) + (b.length - j) <= 1;
}
// Quanto a palavra do código parece com a do nome: 3 igual, 2 só muda letra dobrada, 1 uma letra diferente ou apelido.
function parecida(c: string, p: string) {
  if (c === p) return 3;
  const a = enxuto(c), b = enxuto(p);
  if (a === b) return 2;
  if (a.length >= 5 && umaLetraDeDiferenca(a, b)) return 1;
  if (a.length >= 4 && b.startsWith(a)) return 1;
  return 0;
}
// Pontos pelas palavras do código achadas no nome; null se falta alguma (CONVIDADO_EDUARDO_ARMSTRONG não sugere todo
// Eduardo do funil). "forte": todas iguais ou só com letra dobrada diferente.
function pontuar(codigo: string[], nome: string) {
  const p = palavras(nome);
  const notas = codigo.map((c) => Math.max(0, ...p.map((w) => parecida(c, w))));
  return notas.every((n) => n > 0) ? { nota: notas.reduce((s, n) => s + n, 0), forte: notas.every((n) => n >= 2) } : null;
}

export function possiveisDonos(codigo: string, ctx: { contatos: ContatoFunil[]; anfitrioes: Set<string>; responsaveis: string[] }, max = 10): PossivelDono[] {
  const cod = palavras(nomeDoCodigo(codigo)).filter((w) => w.length >= 3 && !GENERICAS.has(w) && !/^\d+$/.test(w));
  if (!cod.length) return [];
  // Ponto de contato que é a mesma pessoa do contato: todas as palavras de um estão no outro.
  const pontoDe = (nome: string) => {
    const n = palavras(nome);
    return ctx.responsaveis.find((r) => { const q = palavras(r); return q.every((x) => n.includes(x)) || n.every((x) => q.includes(x)); }) ?? null;
  };
  const achados: (PossivelDono & { nota: number; forte: boolean })[] = [];
  const pontosUsados = new Set<string>();
  for (const c of ctx.contatos) {
    if (c.removido_em) continue;
    const n = pontuar(cod, c.nome);
    if (!n) continue;
    const ponto = pontoDe(c.nome);
    if (ponto) pontosUsados.add(ponto);
    achados.push({ tipo: "contato", nome: c.nome, id: c.id, detalhe: [c.empresa, c.status].filter(Boolean).join(" · "), anfitriao: ctx.anfitrioes.has(c.id), ponto, ...n });
  }
  for (const r of ctx.responsaveis) {
    if (pontosUsados.has(r)) continue;
    const n = pontuar(cod, r);
    if (n) achados.push({ tipo: "ponto", nome: r, detalhe: "ponto de contato", anfitriao: false, ponto: r, ...n });
  }
  // Achou o nome certo (Rafaella/Rafaela): os parecidos (Rafael) só atrapalham.
  const fortes = achados.filter((a) => a.forte);
  return (fortes.length ? fortes : achados)
    .sort((a, b) => b.nota - a.nota || Number(b.anfitriao) - Number(a.anfitriao) || Number(!!b.ponto) - Number(!!a.ponto) || a.nome.localeCompare(b.nome, "pt"))
    .slice(0, max);
}

export const rotuloClasse = (c: ClasseUso | null) =>
  !c || c.tipo === "desconhecido" ? "Dono desconhecido" : c.tipo === "proprio" ? "Uso próprio (cupom antigo)" : `Repassado por ${c.dono.nome}`;
