// Ligar dados que já estão no sistema: dono provável de cada código não identificado, telefone válido, dado que falta
// encontrado no admin do site ou no questionário, cadastros duplicados e quem é do time. Pedido do Bruno em 19/10/2026.
// Funções puras, testadas em ligar-dados.test.ts. Nada aqui grava: as telas só sugerem e o Bruno confirma com um clique.

import { cleanEmpresa, juntarNomes, semAcento } from "./regras";
import { telefoneValido } from "./workshop";
import { mesmoNome, nomeCurto, presencasDe, semDuplicados, type Lead, type Presenca } from "./turmas";
import type { DonoCodigo } from "./usos-cupom";

// ---------- palavras ----------

const LIGACOES = new Set(["de", "da", "do", "das", "dos", "e"]);
// "ChatClean" -> "chat clean"; sem acento, minúsculo, sem "de/da/dos".
export const palavrasDe = (t: string | null | undefined) =>
  semAcento((t || "").replace(/([a-z])([A-Z])/g, "$1 $2")).split(/[^a-z0-9]+/).filter((w) => w && !LIGACOES.has(w));
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

// Prefixos dos cupons pessoais e palavras que não identificam ninguém.
const PREFIXO_CODIGO = /^((convidad[oa]s?|cortesias?|convite|associad[oa]s?|amigos?)[_\-\s]+)+/i;
const GENERICAS = new Set(["weevo", "cupom", "vip", "desconto", "imersao", "workshop", "promo", "black", "friday", "parceiro", "parceria",
  "convidado", "convidada", "convidados", "cortesia", "convite", "amigo", "amigos"]);

// CONVIDADO_CAIO_TAG -> ["caio", "tag"]; CORTESIA_ANA_LIMA_02 -> ["ana", "lima"]. Ignora prefixo, números e acento.
export function palavrasDoCodigo(codigo: string) {
  return palavrasDe(codigo.trim().replace(PREFIXO_CODIGO, "").replace(/\d+/g, " ").replace(/[_-]+/g, " "))
    .filter((w) => w.length >= 3 && !GENERICAS.has(w));
}

// Apelidos comuns (o código ou o cadastro pode vir de um jeito ou de outro).
const APELIDOS: Record<string, string[]> = {
  chico: ["francisco"], xico: ["francisco"], kiko: ["francisco"], juca: ["jose"], beto: ["roberto", "alberto"], gabi: ["gabriela"],
  dani: ["daniela", "daniel"], nanda: ["fernanda"], alvinho: ["alvaro"], guto: ["gustavo", "augusto"], rafa: ["rafael", "rafaela"],
  lu: ["luciana", "lucia"], cacau: ["claudia"], tati: ["tatiana"], manu: ["manuela", "emanuele"], duda: ["eduarda"], dudu: ["eduardo"],
};
// Letras repetidas contam uma vez: "Rafaella" = "Rafaela".
const enxuto = (w: string) => w.replace(/(.)\1+/g, "$1");

function distancia(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// "igual" (inclui letra dobrada: Rafaella/Rafaela) ou "apelido" (Carol/Caroline, Rila/Rilayne, Chico/Francisco, uma letra trocada).
export function compararPalavras(a: string, b: string): "igual" | "apelido" | null {
  if (!a || !b) return null;
  if (a === b || enxuto(a) === enxuto(b)) return "igual";
  const [curta, longa] = a.length <= b.length ? [a, b] : [b, a];
  if (curta.length >= 4 && longa.startsWith(curta)) return "apelido";
  if (APELIDOS[a]?.includes(b) || APELIDOS[b]?.includes(a)) return "apelido";
  if (enxuto(curta).length >= 5 && distancia(enxuto(a), enxuto(b)) <= 1) return "apelido";
  return null;
}

// Empresa parecida: "Fly Sales" = "FlySales", "E Comp" = "Grupo Ecomp", "Srtart Clean" ~ "ChatClean" (palavra em comum).
const GENERICAS_EMPRESA = new Set(["grupo", "ltda", "me", "eireli", "sa", "s", "a", "epp", "empresa", "cia", "inc", "co", "the"]);
export function empresaParecida(a: string | null | undefined, b: string | null | undefined) {
  const pa = palavrasDe(cleanEmpresa(a || "")).filter((w) => !GENERICAS_EMPRESA.has(w));
  const pb = palavrasDe(cleanEmpresa(b || "")).filter((w) => !GENERICAS_EMPRESA.has(w));
  if (!pa.length || !pb.length) return false;
  const ja = pa.join(""), jb = pb.join("");
  if (ja === jb) return true;
  if (Math.min(ja.length, jb.length) >= 4 && (ja.includes(jb) || jb.includes(ja))) return true;
  if (pa.some((w) => w.length >= 4 && pb.includes(w))) return true;
  return ja.length >= 6 && jb.length >= 6 && distancia(ja, jb) <= 2;
}

// ---------- 1) dono provável do código ----------

export type ContatoCandidato = {
  id: string; nome: string; empresa: string; tipo: string; telefone?: string; removido_em?: string | null; do_time?: boolean;
};
export type Candidato = {
  tipo: "contato" | "ponto"; id?: string; nome: string; empresa: string; perfil: string; anfitriao: boolean;
  // Ponto de contato com o mesmo nome (o candidato é alguém do time) ou o próprio ponto.
  ponto: string | null;
  nota: number; motivos: string[];
};

const PONTOS = { primeiro: 40, apelido: 30, sobrenome: 25, sobrenomeParecido: 15, empresa: 30, empresaJunto: 10, faltou: -15, parceiro: 15, anfitriao: 10, repassado: 50 };
// Candidato claro: nome e mais alguma coisa batendo, e bem à frente do segundo.
export const NOTA_CLARA = 60;
export const VANTAGEM_CLARA = 20;

// Pontua um contato para as palavras do código. null quando não serve: o primeiro nome precisa bater, ou então todas as
// palavras do código precisam estar na empresa (SCOPO100 -> empresa Scopo).
export function casarContato(cod: string[], c: Pick<ContatoCandidato, "nome" | "empresa">) {
  const nome = palavrasDe(c.nome);
  const emp = palavrasDe(cleanEmpresa(c.empresa)).filter((w) => !GENERICAS_EMPRESA.has(w));
  const empJunta = emp.join("");
  const empTxt = cleanEmpresa(c.empresa);
  let nota = 0, primeiro = false, faltou = 0, soEmpresa = 0;
  const motivos: string[] = [];
  for (const w of cod) {
    let melhor: { pts: number; txt: string; primeiro: boolean } | null = null;
    nome.forEach((p, i) => {
      const r = compararPalavras(w, p);
      if (!r) return;
      const op = i === 0
        ? { pts: r === "igual" ? PONTOS.primeiro : PONTOS.apelido, txt: r === "igual" ? `nome ${cap(p)}` : `apelido ${cap(w)}/${cap(p)}`, primeiro: true }
        : { pts: r === "igual" ? PONTOS.sobrenome : PONTOS.sobrenomeParecido, txt: `sobrenome ${cap(p)}`, primeiro: false };
      if (!melhor || op.pts > melhor.pts) melhor = op;
    });
    // Palavra inteira da empresa, ou o começo dela junta ("FLYSALES" = "Fly Sales"); "nova" não acha "Inova".
    const naEmpresa = emp.some((p) => compararPalavras(w, p) === "igual") || (w.length >= 4 && empJunta.startsWith(w));
    const m = melhor as { pts: number; txt: string; primeiro: boolean } | null;
    if (m) {
      nota += m.pts;
      motivos.push(m.txt);
      if (m.primeiro) primeiro = true;
      // Sobrenome que também é a empresa (Abreu / Abreu Imóveis) reforça; o primeiro nome na empresa (Pedro Freire Corretora), não.
      else if (naEmpresa) { nota += PONTOS.empresaJunto; motivos.push(`empresa ${empTxt}`); }
    } else if (naEmpresa) {
      nota += PONTOS.empresa;
      motivos.push(`empresa ${empTxt}`);
      soEmpresa++;
    } else faltou++;
  }
  if (!primeiro && (faltou > 0 || !soEmpresa)) return null;
  // Nome completo no cadastro que não tem uma palavra do código: é outra pessoa (CONVIDADO_EDUARDO_ARMSTRONG não sugere
  // todo Eduardo). Sem sobrenome no cadastro ("Chico"), não dá para descartar.
  if (faltou > 0 && nome.length >= 2) return null;
  nota += PONTOS.faltou * faltou;
  return { nota, motivos: [...new Set(motivos)] };
}

// Candidatos a dono do código, do mais provável para o menos. "claro" quando há um só candidato forte.
// O "Repassado por X" (cupom pessoal de alguém do CRM) e o ponto de contato com o nome do código também entram.
export function candidatosDoCodigo(
  codigo: string,
  ctx: { contatos: ContatoCandidato[]; anfitrioes: Set<string>; responsaveis: string[]; dono?: DonoCodigo | null },
  max = 6,
): { candidatos: Candidato[]; claro: Candidato | null } {
  const cod = palavrasDoCodigo(codigo);
  const pontoDe = (nome: string) => {
    const n = palavrasDe(nome);
    return ctx.responsaveis.find((r) => { const q = palavrasDe(r); return q.length > 0 && (q.every((x) => n.includes(x)) || n.every((x) => q.includes(x))); }) ?? null;
  };
  const achados = new Map<string, Candidato>();
  if (cod.length) {
    for (const c of ctx.contatos) {
      if (c.removido_em || c.do_time) continue;
      const m = casarContato(cod, c);
      if (!m) continue;
      const anf = ctx.anfitrioes.has(c.id);
      const motivos = [...m.motivos];
      let nota = m.nota;
      if (c.tipo === "Parceiro") { nota += PONTOS.parceiro; motivos.push("perfil Parceiro"); }
      if (anf) { nota += PONTOS.anfitriao; motivos.push("já é anfitrião"); }
      achados.set(`c:${c.id}`, { tipo: "contato", id: c.id, nome: c.nome, empresa: cleanEmpresa(c.empresa), perfil: c.tipo, anfitriao: anf, ponto: pontoDe(c.nome), nota, motivos });
    }
    const pontosComContato = new Set([...achados.values()].map((a) => a.ponto).filter(Boolean));
    for (const r of ctx.responsaveis) {
      if (pontosComContato.has(r)) continue;
      const q = palavrasDe(r);
      const notas = cod.map((w) => { const i = q.findIndex((p) => compararPalavras(w, p)); return i < 0 ? 0 : i === 0 ? PONTOS.primeiro : PONTOS.sobrenome; });
      if (notas.some((n) => !n)) continue;
      achados.set(`p:${r}`, { tipo: "ponto", nome: r, empresa: "", perfil: "", anfitriao: false, ponto: r, nota: notas.reduce((s, n) => s + n, 0), motivos: [`nome do ponto de contato ${r}`] });
    }
  }
  // Cupom pessoal de alguém do CRM usado por outra pessoa: é a pista mais forte.
  const dono = ctx.dono;
  if (dono) {
    const chave = dono.tipo === "ponto" ? `p:${dono.nome}` : `c:${dono.id}`;
    const c = dono.tipo !== "ponto" ? ctx.contatos.find((x) => x.id === dono.id) : undefined;
    const atual = achados.get(chave) || (dono.tipo === "ponto"
      ? { tipo: "ponto" as const, nome: dono.nome, empresa: "", perfil: "", anfitriao: false, ponto: dono.nome, nota: 0, motivos: [] }
      : { tipo: "contato" as const, id: dono.id, nome: dono.nome, empresa: cleanEmpresa(c?.empresa || ""), perfil: c?.tipo || "", anfitriao: dono.tipo === "anfitriao", ponto: pontoDe(dono.nome), nota: 0, motivos: [] });
    if (!(c?.do_time)) {
      achados.set(chave, { ...atual, nota: atual.nota + PONTOS.repassado, motivos: [`repassado por ${dono.nome.split(" ")[0]}`, ...atual.motivos] });
    }
  }
  const candidatos = [...achados.values()]
    .sort((a, b) => b.nota - a.nota || Number(b.anfitriao) - Number(a.anfitriao) || a.nome.localeCompare(b.nome, "pt"))
    .slice(0, max);
  const [p, s] = candidatos;
  const claro = p && p.nota >= NOTA_CLARA && (!s || p.nota - s.nota >= VANTAGEM_CLARA) ? p : null;
  return { candidatos, claro };
}

export const rotuloCandidato = (c: Pick<Candidato, "nome" | "empresa">) => `${c.nome}${c.empresa ? ` (${c.empresa})` : ""}`;
export const motivoCandidato = (c: Pick<Candidato, "motivos">) => c.motivos.join(" + ");

// ---------- quem usou o código e quem veio ----------

export type ResumoCodigo = { total: number; vieram: { nome: string; data: string }[] };

// Pessoas que usaram o código (sem repetir) e quem delas esteve no workshop (presença por entrada na sala ou marcada à
// mão). O próprio dono usando o código não conta.
export function resumoDoCodigo(codigo: string, usos: Lead[], presencas: Presenca[], dono?: { nome: string; telefone?: string }): ResumoCodigo {
  const k = codigo.trim().toLowerCase();
  const telDono = telefoneValido(dono?.telefone) ? (dono!.telefone || "").replace(/\D/g, "").slice(-8) : "";
  const grupos = semDuplicados(usos.filter((u) => u.codigo.trim().toLowerCase() === k))
    .filter((g) => !(telDono && g.telefones.includes(telDono)) && !(dono && palavrasDe(dono.nome).join(" ") === palavrasDe(g.nome).join(" ")));
  const vieram: (ResumoCodigo["vieram"][number] & { em: string })[] = [];
  for (const g of grupos) {
    const datas = [...new Set(presencasDe(g, presencas).map((p) => p.data))].sort();
    if (!datas.length) continue;
    vieram.push({ nome: nomeCurto(g.nome), data: g.turma && datas.includes(g.turma) ? g.turma : datas[0], em: g.lead.usado_em || "" });
  }
  // Por dia e, no mesmo dia, na ordem em que se inscreveram.
  vieram.sort((a, b) => a.data.localeCompare(b.data) || a.em.localeCompare(b.em));
  return { total: grupos.length, vieram: vieram.map(({ nome, data }) => ({ nome, data })) };
}

const ddmm = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;

// "Repassou o código CONVIDADO_CAIO_TAG: 3 convidados vieram ao workshop (Isabelle Nascimento e Gabriel Revoredo em 13/10,
// Debora Arruda em 15/10)."
export function porQueParceiro(codigo: string, r: ResumoCodigo) {
  const cod = codigo.toUpperCase();
  const n = r.vieram.length;
  if (!n) return `Repassou o código ${cod}: ${r.total} ${r.total === 1 ? "pessoa se inscreveu" : "pessoas se inscreveram"} no workshop com ele.`;
  const porData = new Map<string, string[]>();
  for (const v of r.vieram) porData.set(v.data, [...(porData.get(v.data) || []), v.nome]);
  const partes = [...porData.entries()].map(([d, nomes]) => `${juntarNomes(nomes)} em ${ddmm(d)}`);
  return `Repassou o código ${cod}: ${n} ${n === 1 ? "convidado veio" : "convidados vieram"} ao workshop (${partes.join(", ")}).`;
}

export const seloDono = (codigo: string, r: ResumoCodigo) =>
  `Dono do código ${codigo.toUpperCase()}: ${r.total} ${r.total === 1 ? "convidado" : "convidados"}, ${r.vieram.length} ${r.vieram.length === 1 ? "veio" : "vieram"}`;

// Programa pelo perfil (o mesmo do cadastro automático): Cliente vira "Cliente que indica"; o resto, Parceiro.
export const programaDoPerfil = (tipo: string) => (tipo === "Cliente" ? "cliente" : "parceiro");

// ---------- 2) telefone ----------

export type Telefone = { estado: "ok" | "vazio" | "incompleto"; digitos: string; formatado: string; motivo: string };

const formatar = (d: string) => (d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`);

// Com DDD, 10 ou 11 números (o "55" do país na frente é tirado). Celular com 11 números começa com 9 depois do DDD:
// "(55) 84991-3457" é um celular de Natal sem um número, então fica "telefone incompleto".
export function validarTelefone(t: string | null | undefined): Telefone {
  let d = (t || "").replace(/\D/g, "");
  const r = (estado: Telefone["estado"], motivo = "", formatado = "") => ({ estado, digitos: d, formatado, motivo });
  if (!d) return r("vazio", "sem telefone");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length === 8 || d.length === 9) return r("incompleto", "falta o DDD");
  if (d.length !== 10 && d.length !== 11) return r("incompleto", "número incompleto");
  if (d[0] === "0" || d[1] === "0") return r("incompleto", "DDD inválido");
  if (d.length === 11 && d[2] !== "9") return r("incompleto", "falta um número");
  if (d.length === 10 && "6789".includes(d[2])) return r("incompleto", "celular sem o 9 na frente");
  if (!telefoneValido(d)) return r("incompleto", "número de teste");
  return r("ok", "", formatar(d));
}

// ---------- 3) dado que falta, achado no admin do site ou no questionário ----------

export type Registro = { nome: string; email: string; whatsapp: string; empresa: string; cargo: string; fonte: "admin" | "questionario" | "presenca" };
export type CampoDado = "telefone" | "email" | "empresa" | "cargo" | "nome";
export type Sugestao = { campo: CampoDado; valor: string; fonte: Registro["fonte"]; motivo: string; texto: string };
type ContatoDados = { nome: string; telefone: string; email: string; empresa: string; cargo: string };

const ROTULO_CAMPO: Record<CampoDado, string> = { telefone: "WhatsApp", email: "E-mail", empresa: "Empresa", cargo: "Cargo", nome: "Nome completo" };
const ONDE: Record<Registro["fonte"], string> = { admin: "no admin", questionario: "no questionário", presenca: "na lista de presença" };
const oito = (t: string) => (telefoneValido(t) ? t.replace(/\D/g, "").slice(-8) : "");

// Por que o registro do site é dessa pessoa: mesmo telefone, mesmo e-mail, ou primeiro nome mais sobrenome ou empresa.
export function registroCasa(c: Pick<ContatoDados, "nome" | "telefone" | "email" | "empresa">, r: Pick<Registro, "nome" | "email" | "whatsapp" | "empresa">) {
  if (oito(c.telefone) && oito(c.telefone) === oito(r.whatsapp)) return "mesmo telefone";
  if (c.email.trim() && c.email.trim().toLowerCase() === r.email.trim().toLowerCase()) return "mesmo e-mail";
  const pc = palavrasDe(c.nome), pr = palavrasDe(r.nome);
  if (!pc.length || !pr.length || !compararPalavras(pc[0], pr[0])) return null;
  if (pc.slice(1).some((w) => pr.slice(1).includes(w))) return "mesmo nome e sobrenome";
  if (empresaParecida(c.empresa, r.empresa)) return "mesmo primeiro nome e empresa";
  return null;
}

const vazioEmpresa = (e: string) => !cleanEmpresa(e) || /^(none|-|n\/a|nao tem|não tem)$/i.test(cleanEmpresa(e));

// Sugestões só para o que falta (ou está incompleto) e só quando o valor achado é um só (dois WhatsApp diferentes: não sugere).
export function sugerirDados(c: ContatoDados, registros: Registro[]): Sugestao[] {
  const casam = registros.map((r) => ({ r, motivo: registroCasa(c, r) })).filter((x): x is { r: Registro; motivo: string } => !!x.motivo);
  if (!casam.length) return [];
  const out: Sugestao[] = [];
  const sugerir = (campo: CampoDado, valores: { valor: string; chave: string; r: Registro; motivo: string }[]) => {
    const distintos = new Map(valores.filter((v) => v.valor).map((v) => [v.chave, v]));
    if (distintos.size !== 1) return;
    const v = [...distintos.values()][0];
    out.push({ campo, valor: v.valor, fonte: v.r.fonte, motivo: v.motivo, texto: `${ROTULO_CAMPO[campo]} encontrado ${ONDE[v.r.fonte]}: ${v.valor}` });
  };
  if (validarTelefone(c.telefone).estado !== "ok")
    sugerir("telefone", casam.map(({ r, motivo }) => { const t = validarTelefone(r.whatsapp); return { valor: t.estado === "ok" ? t.formatado : "", chave: t.digitos.slice(-8), r, motivo }; }));
  if (!c.email.trim()) sugerir("email", casam.map(({ r, motivo }) => ({ valor: r.email.trim().toLowerCase(), chave: r.email.trim().toLowerCase(), r, motivo })));
  if (vazioEmpresa(c.empresa)) sugerir("empresa", casam.map(({ r, motivo }) => ({ valor: vazioEmpresa(r.empresa) ? "" : cleanEmpresa(r.empresa), chave: palavrasDe(r.empresa).join(""), r, motivo })));
  if (!c.cargo.trim()) sugerir("cargo", casam.map(({ r, motivo }) => ({ valor: r.cargo.trim(), chave: semAcento(r.cargo.trim()), r, motivo })));
  if (palavrasDe(c.nome).length < 2)
    sugerir("nome", casam.map(({ r, motivo }) => ({ valor: palavrasDe(r.nome).length >= 2 ? r.nome.trim().replace(/\s+/g, " ") : "", chave: palavrasDe(r.nome).join(" "), r, motivo })));
  return out;
}

// Registros do site (usos_cupom: admin/dash e WhatsApp do questionário) e das listas de presença.
export function registrosDoSite(
  usos: { nome: string; email: string; whatsapp: string; empresa: string; whatsapp_questionario?: string }[],
  presencas: { nome: string; whatsapp: string; email?: string }[] = [],
): Registro[] {
  const out: Registro[] = [];
  for (const u of usos) {
    const [empresa = "", cargo = ""] = (u.empresa || "").split(/\s+·\s+/);
    out.push({ nome: u.nome, email: u.email || "", whatsapp: u.whatsapp || "", empresa, cargo, fonte: "admin" });
    if (u.whatsapp_questionario && oito(u.whatsapp_questionario) !== oito(u.whatsapp))
      out.push({ nome: u.nome, email: u.email || "", whatsapp: u.whatsapp_questionario, empresa, cargo, fonte: "questionario" });
  }
  for (const p of presencas) out.push({ nome: p.nome, email: p.email || "", whatsapp: p.whatsapp || "", empresa: "", cargo: "", fonte: "presenca" });
  return out;
}

// ---------- 5) quem é do time ----------

const DO_TIME = /\b(weevo|weevoedu|grupo ?sb|sb|teste)\b/;
// Sugere marcar como do time quando a empresa (no CRM ou no admin) é Weevo, Grupo SB ou "teste", ou o e-mail é da Weevo.
export function pareceDoTime(c: ContatoDados & { do_time?: boolean }, registros: Registro[] = []) {
  if (c.do_time) return null;
  if (/@(weevoedu|weevo|gruposb)\./i.test(c.email)) return `e-mail ${c.email.split("@")[1]}`;
  const emp = semAcento(cleanEmpresa(c.empresa));
  if (DO_TIME.test(emp)) return `empresa ${cleanEmpresa(c.empresa)}`;
  for (const r of registros) {
    if (!registroCasa(c, r)) continue;
    if (/@(weevoedu|weevo|gruposb)\./i.test(r.email)) return `e-mail ${r.email.split("@")[1]} ${ONDE[r.fonte]}`;
    if (DO_TIME.test(semAcento(cleanEmpresa(r.empresa)))) return `empresa ${cleanEmpresa(r.empresa)} ${ONDE[r.fonte]}`;
  }
  return null;
}

// ---------- 4) cadastros duplicados ----------

export type ContatoDuplicado = ContatoDados & {
  id: string; status: string; tipo?: string; cupom?: string | null; icp?: unknown; data_workshop?: string | null;
  ponto_contato?: string; removido_em?: string | null;
};
export type Duplicado = { outro: string; motivo: string };
export const chavePar = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

const canonicos = (w: string) => [w, ...(APELIDOS[w] || [])];

// Possíveis duplicados de cada contato: mesmo telefone (8 últimos dígitos); mesmo primeiro nome com empresa parecida;
// ou nome curto/apelido igual ao início de outro (Rila/Rilayne, Chico/Francisco) quando a empresa bate.
export function possiveisDuplicados(contatos: ContatoDuplicado[], ignorados: Set<string> = new Set()): Map<string, Duplicado[]> {
  const vivos = contatos.filter((c) => !c.removido_em);
  const pares = new Map<string, { a: ContatoDuplicado; b: ContatoDuplicado; motivo: string }>();
  const anotar = (a: ContatoDuplicado, b: ContatoDuplicado, motivo: string) => {
    const k = chavePar(a.id, b.id);
    if (a.id === b.id || ignorados.has(k) || pares.has(k)) return;
    pares.set(k, { a, b, motivo });
  };
  // Telefone: um número usado por muita gente é de teste ou de recepção, não identifica ninguém.
  const porTel = new Map<string, ContatoDuplicado[]>();
  for (const c of vivos) { const t = oito(c.telefone); if (t) porTel.set(t, [...(porTel.get(t) || []), c]); }
  for (const g of porTel.values()) {
    if (g.length < 2 || g.length > 3) continue;
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) anotar(g[i], g[j], "mesmo telefone");
  }
  // Nome: agrupa pelas 3 primeiras letras do primeiro nome (e dos nomes de que ele é apelido).
  const grupos = new Map<string, ContatoDuplicado[]>();
  for (const c of vivos) {
    const p = palavrasDe(c.nome)[0];
    if (!p || p.length < 3) continue;
    for (const k of new Set(canonicos(p).map((w) => w.slice(0, 3)))) grupos.set(k, [...(grupos.get(k) || []), c]);
  }
  for (const g of grupos.values()) {
    for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
      const a = g[i], b = g[j];
      const r = compararPalavras(palavrasDe(a.nome)[0], palavrasDe(b.nome)[0]);
      if (!r || !empresaParecida(a.empresa, b.empresa)) continue;
      anotar(a, b, r === "igual" ? "mesmo primeiro nome e empresa parecida" : "apelido do mesmo nome e empresa parecida");
    }
  }
  const out = new Map<string, Duplicado[]>();
  for (const { a, b, motivo } of pares.values()) {
    out.set(a.id, [...(out.get(a.id) || []), { outro: b.id, motivo }]);
    out.set(b.id, [...(out.get(b.id) || []), { outro: a.id, motivo }]);
  }
  return out;
}

const ORDEM_FUNIL = ["A contatar", "Primeira mensagem enviada", "Aceitou o convite", "Se inscreveu no workshop", "Foi ao workshop",
  "Interessado em parceria", "Anfitrião ativo", "Já indicou pessoas", "Indicado comprou a imersão"];
const SAIDAS_FUNIL = ["Faltou ao workshop", "Não tem interesse", "Não tem perfil para parceria nem para cliente"];
const SEM_DONO_CARTEIRA = ["", "Sem ponto de contato", "Outros", "Verificar"];
const ordemEtapa = (s: string) => Math.max(0, ORDEM_FUNIL.indexOf(s));

// Quem fica ao juntar: o anfitrião cadastrado; depois quem tem telefone válido, etapa mais avançada e mais dados.
export function quemFica<C extends ContatoDuplicado>(a: C, b: C, anfitrioes: Set<string> = new Set()): [C, C] {
  const nota = (c: C) => (anfitrioes.has(c.id) ? 1000 : 0) + (validarTelefone(c.telefone).estado === "ok" ? 100 : 0) + ordemEtapa(c.status) * 10
    + [c.email, cleanEmpresa(c.empresa), c.cargo, palavrasDe(c.nome).length >= 2 ? "s" : "", c.icp ? "s" : "", c.cupom, c.data_workshop].filter(Boolean).length;
  return nota(b) > nota(a) ? [b, a] : [a, b];
}

// O que o cadastro que fica herda do outro (mesma regra da função juntar_contatos do banco). Mostrado antes de juntar.
export function previaJuntar(fica: ContatoDuplicado, sai: ContatoDuplicado): string[] {
  const o: string[] = [];
  if (validarTelefone(fica.telefone).estado !== "ok" && validarTelefone(sai.telefone).estado === "ok") o.push(`WhatsApp ${sai.telefone}`);
  if (palavrasDe(fica.nome).length < 2 && palavrasDe(sai.nome).length >= 2) o.push(`nome completo ${sai.nome}`);
  if (!fica.email.trim() && sai.email.trim()) o.push(`e-mail ${sai.email}`);
  if (vazioEmpresa(fica.empresa) && !vazioEmpresa(sai.empresa)) o.push(`empresa ${cleanEmpresa(sai.empresa)}`);
  if (!fica.cargo.trim() && sai.cargo.trim()) o.push(`cargo ${sai.cargo}`);
  if (!fica.tipo && sai.tipo) o.push(`perfil ${sai.tipo}`);
  if (!fica.icp && sai.icp) o.push("ICP");
  if (!fica.cupom && sai.cupom) o.push(`cupom ${sai.cupom}`);
  if (SEM_DONO_CARTEIRA.includes(fica.ponto_contato || "") && !SEM_DONO_CARTEIRA.includes(sai.ponto_contato || "")) o.push(`ponto de contato ${sai.ponto_contato}`);
  else if (fica.ponto_contato === "Walter Danilo" && !SEM_DONO_CARTEIRA.includes(sai.ponto_contato || "") && sai.ponto_contato !== "Walter Danilo") o.push(`ponto de contato ${sai.ponto_contato}`);
  if (!SAIDAS_FUNIL.includes(fica.status) && ORDEM_FUNIL.indexOf(sai.status) > ORDEM_FUNIL.indexOf(fica.status)) o.push(`etapa "${sai.status}"`);
  o.push("histórico, presenças e indicados");
  return o;
}

// ---------- para as telas e o servidor ----------

// Sugestões de dado e de "do time" para todos os contatos de uma vez (índice por telefone, e-mail e primeiro nome).
export function sugestoesParaTodos<C extends ContatoDados & { id: string; removido_em?: string | null; do_time?: boolean }>(contatos: C[], registros: Registro[]) {
  const porTel = new Map<string, Registro[]>(), porEmail = new Map<string, Registro[]>(), porNome = new Map<string, Registro[]>();
  const add = (m: Map<string, Registro[]>, k: string, r: Registro) => { if (k) m.set(k, [...(m.get(k) || []), r]); };
  const chavesNome = (nome: string) => { const p = palavrasDe(nome)[0]; return p && p.length >= 3 ? [...new Set(canonicos(p).map((w) => w.slice(0, 3)))] : []; };
  for (const r of registros) {
    add(porTel, oito(r.whatsapp), r);
    add(porEmail, r.email.trim().toLowerCase(), r);
    for (const k of chavesNome(r.nome)) add(porNome, k, r);
  }
  const sugestoes: Record<string, Sugestao[]> = {}, time: Record<string, string> = {};
  for (const c of contatos) {
    if (c.removido_em) continue;
    const perto = new Set([...(porTel.get(oito(c.telefone)) || []), ...(porEmail.get(c.email.trim().toLowerCase()) || []),
      ...chavesNome(c.nome).flatMap((k) => porNome.get(k) || [])]);
    if (!perto.size && !c.email && !c.empresa) continue;
    const lista = [...perto];
    if (!c.do_time) {
      const s = sugerirDados(c, lista);
      if (s.length) sugestoes[c.id] = s;
    }
    const t = pareceDoTime(c, lista);
    if (t) time[c.id] = t;
  }
  return { sugestoes, time };
}

// Contatos do CRM que usaram o código (pelo WhatsApp; sem WhatsApp, pelo nome). Para ligar o código a um ponto de contato.
export function contatosDoCodigo<C extends { id: string; nome: string; telefone: string; removido_em?: string | null }>(
  usos: { codigo: string; nome: string; whatsapp: string }[], codigo: string, contatos: C[],
): C[] {
  const vivos = contatos.filter((c) => !c.removido_em);
  const achados = new Map<string, C>();
  for (const u of usos) {
    if (u.codigo.trim().toLowerCase() !== codigo.trim().toLowerCase()) continue;
    const t = oito(u.whatsapp);
    const c = t ? vivos.find((x) => oito(x.telefone) === t) : vivos.find((x) => mesmoNome(x.nome, u.nome));
    if (c) achados.set(c.id, c);
  }
  return [...achados.values()];
}

export type DonoCard = { codigo: string; selo: string; porQue: string; motivo: string; total: number; vieram: number; anfitriao: boolean; viu: boolean };
export type CodigoAnalisado = { codigo: string; candidatos: Candidato[]; claro: Candidato | null };

type ContatoAnalise = ContatoCandidato & { telefone: string; status: string; veio_workshop?: boolean; data_workshop?: string | null };

// "Já viu o workshop": veio (marcado, etapa ou data do workshop no cadastro).
export const viuWorkshop = (c: Pick<ContatoAnalise, "status" | "veio_workshop" | "data_workshop">) =>
  !!c.veio_workshop || !!c.data_workshop || ORDEM_FUNIL.indexOf(c.status) >= ORDEM_FUNIL.indexOf("Foi ao workshop");

// Para cada código pendente (dono desconhecido ou repassado), os candidatos; e, para os contatos que são o dono claro,
// o selo e o texto do cadastro (quem usou e quem veio).
export function donosDosCodigos(
  pendentes: { codigo: string; dono: DonoCodigo | null }[],
  ctx: { contatos: ContatoAnalise[]; anfitrioes: Set<string>; responsaveis: string[]; usos: Lead[]; presencas: Presenca[] },
) {
  const porId = new Map(ctx.contatos.map((c) => [c.id, c]));
  const analisados = new Map<string, CodigoAnalisado>();
  const cards: Record<string, DonoCard[]> = {};
  for (const l of pendentes) {
    const r = candidatosDoCodigo(l.codigo, { contatos: ctx.contatos, anfitrioes: ctx.anfitrioes, responsaveis: ctx.responsaveis, dono: l.dono });
    analisados.set(l.codigo.toLowerCase(), { codigo: l.codigo, ...r });
    const c = r.claro?.tipo === "contato" ? porId.get(r.claro.id!) : undefined;
    if (!c) continue;
    const resumo = resumoDoCodigo(l.codigo, ctx.usos, ctx.presencas, { nome: c.nome, telefone: c.telefone });
    (cards[c.id] ||= []).push({
      codigo: l.codigo.toUpperCase(), selo: seloDono(l.codigo, resumo), porQue: porQueParceiro(l.codigo, resumo), motivo: motivoCandidato(r.claro!),
      total: resumo.total, vieram: resumo.vieram.length, anfitriao: ctx.anfitrioes.has(c.id), viu: viuWorkshop(c),
    });
  }
  return { analisados, cards };
}
