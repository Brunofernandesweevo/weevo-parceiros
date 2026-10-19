// Regras de negócio da página de convites (portadas de referencia/artefato-atual.html).
// Funções puras: não acessam banco nem tela, para poderem ser testadas.

export type Contato = {
  id: string;
  nome: string;
  empresa: string;
  telefone: string;
  segmento: string;
  tipo: string; // 'Parceiro' | 'Cliente' | ''
  nota: number | null;
  ponto_contato_original: string;
  ponto_contato: string;
  veio_workshop: boolean;
  status: string;
  status_atualizado_em: string | null;
  cupom: string | null;
  origem: string; // 'planilha' | 'indicacao'
  criado_em?: string;
  removido_em?: string | null;
  cupom_criado_em?: string | null;
  // Migrações 0013 e 0024 (a página de convites lê a tabela inteira).
  email?: string;
  cargo?: string;
  data_workshop?: string | null;
  icp?: unknown;
  do_time?: boolean;
  juntado_a?: string | null;
};

export type ConfigMensagem = {
  tpl1: string;
  tpl2: string;
  data_evento: string;
  local: string;
  link: string;
  imagem_path: string;
};

// Etapas do contato, na ordem do funil (funil v2, 04/10/2026). As 3 últimas são saídas.
export const SEMP = "Não tem perfil para parceria nem para cliente";
export const FALTOU = "Faltou ao workshop";
export const STATUSES = [
  "A contatar",
  "Primeira mensagem enviada",
  "Aceitou o convite",
  "Se inscreveu no workshop",
  "Foi ao workshop",
  "Interessado em parceria",
  "Anfitrião ativo",
  "Já indicou pessoas",
  "Indicado comprou a imersão",
  FALTOU,
  "Não tem interesse",
  SEMP,
];
export const SAIDAS = [FALTOU, "Não tem interesse", SEMP];
// A partir de cada uma destas etapas (inclusive), até "Indicado comprou a imersão".
const funilDesde = (etapa: string) => STATUSES.slice(STATUSES.indexOf(etapa), STATUSES.indexOf(FALTOU));
export const ETAPAS_INTERESSE = funilDesde("Aceitou o convite");
export const ETAPAS_INSCRITO = funilDesde("Se inscreveu no workshop");
export const ETAPAS_VEIO = funilDesde("Foi ao workshop");
export const ETAPAS_PARCERIA = funilDesde("Interessado em parceria");
export const ETAPAS_ATIVO = funilDesde("Anfitrião ativo");
export const ETAPAS_INDICOU = funilDesde("Já indicou pessoas");

// Conversão das etapas antigas (artefato, seed de 01/10/2026 e funil v1) para as atuais.
export const STATUS_ANTIGO: Record<string, string> = {
  "Mensagem enviada": "Primeira mensagem enviada",
  "Respondeu": "Aceitou o convite",
  "Reunião marcada": "Aceitou o convite",
  "Topou": "Aceitou o convite",
  "Não topou": "Não tem interesse",
  "Sem resposta (3 tentativas)": "Primeira mensagem enviada",
  "Sem potencial de parceria": SEMP,
  "Demonstrou interesse": "Aceitou o convite",
  "Veio no workshop": "Foi ao workshop",
  "Fez a primeira indicação": "Já indicou pessoas",
  "Continuou indicando": "Já indicou pessoas",
  "Teve indicação fechada na imersão": "Indicado comprou a imersão",
};
export const converterStatus = (st: string) => STATUS_ANTIGO[st] || st || "A contatar";
// Perfil do contato (coluna "tipo" no banco). "Cliente" aparece na tela como "Potencial cliente".
export const PERFIS: { valor: string; rotulo: string }[] = [
  { valor: "Parceiro", rotulo: "Parceiro" },
  { valor: "Cliente", rotulo: "Potencial cliente" },
  { valor: "", rotulo: "Nenhum perfil" },
];
export const rotuloPerfil = (tipo: string) => PERFIS.find((p) => p.valor === (tipo || ""))?.rotulo || tipo;
export const SEM_PERFIL = "nenhum"; // valor do filtro para "Nenhum perfil"

export const SEM_PONTO = "Sem ponto de contato";
export const TODOS = "__all";

export const DEFAULT_TPL1 = `Oi, {primeiro_nome}! Tudo bem?

Separei uma vaga de cortesia para você no próximo workshop da Weevo, a escola de IA para negócios do Grupo SB.

O tema é *Gestão com IA: sua empresa menos dependente de você*. Mostramos, na prática, como donos de empresa estão usando IA para automatizar processos e delegar tarefas com qualidade.

O ingresso custa R$ 797 e estou convidando pessoalmente algumas pessoas.[[parceiro: Mais pra frente quero conversar com você sobre uma possível parceria, mas antes faço questão que você conheça nosso trabalho de perto.]]

Topa vir?`;

export const DEFAULT_TPL2 = `Que bom, {primeiro_nome}! Seguem os detalhes:

*Data:* {data}
*Local:* {local}

[[Faça sua inscrição em {link} e use o cupom *{cupom}*. Ele zera o valor do ingresso.]]

Te espero lá!`;

export const RESPONSAVEIS_INICIAIS = [
  "Rai Firmo", "Vinicius Godoy", "Pedro Galvão", "Igor Freire", "Marcelo Medeiros",
  "Maria Clara Carvalho", "Clebson Werner", "Walter Danilo", "Cleiner", "João Gabriel",
  "Josué Josadak", "Emerson Matheus", "Tuanne Mariz", "Lucas Mega", "Valdomiro",
  "Cassio Maia", "Thais Poliana", "Alvaro", "Leocárdio",
];

const ptSort = (a: string, b: string) => a.localeCompare(b, "pt");

// ---------- textos ----------

export function cap(w: string) {
  if (!w) return w;
  return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
}

export function firstName(n: string) {
  const t = (n || "").trim().split(/\s+/)[0] || "";
  return t === t.toUpperCase() || t === t.toLowerCase() ? cap(t) : t;
}

export function cleanEmpresa(e: string | null | undefined) {
  if (!e || /^(none|-|—)$/i.test(e)) return "";
  return e;
}

export function renderMsg(c: Contato, which: 1 | 2, cfg: Pick<ConfigMensagem, "tpl1" | "tpl2" | "data_evento" | "local" | "link">) {
  const vars: Record<string, string> = {
    primeiro_nome: firstName(c.nome),
    nome: c.nome,
    empresa: cleanEmpresa(c.empresa),
    cupom: c.cupom || "",
    data: cfg.data_evento.trim() || "a definir",
    local: cfg.local.trim(),
    link: cfg.link.trim(),
  };
  // [[parceiro: ...]] só aparece para quem tem perfil Parceiro (o espaço depois dos dois pontos é opcional).
  let t = (which === 2 ? cfg.tpl2 : cfg.tpl1).replace(/\[\[parceiro:([\s\S]*?)\]\]/gi, (_m, inner: string) =>
    c.tipo === "Parceiro" ? (/^\s/.test(inner) ? inner : " " + inner) : "",
  );
  t = t.replace(/\[\[([\s\S]*?)\]\]/g, (_m, inner: string) => {
    const keys = [...inner.matchAll(/\{(\w+)\}/g)].map((x) => x[1]);
    return keys.some((k) => !vars[k]) ? "" : inner;
  });
  t = t.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k] : m));
  return t
    .split("\n")
    .map((l) => l.replace(/[ \t]+$/, ""))
    .filter((l, i, a) => !(l.trim() === "" && i > 0 && a[i - 1].trim() === ""))
    .join("\n")
    .trim();
}

// Converte *negrito* do WhatsApp em <b> para as prévias (texto já escapado).
export function waHtml(s: string) {
  const esc = s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return esc.replace(/\*([^*\n]+)\*/g, "<b>$1</b>");
}

export function phoneDigits(t: string) {
  const d = (t || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("55") && d.length >= 12) return d;
  if (d.length === 10 || d.length === 11) return "55" + d;
  return d;
}

export function linkWhatsApp(c: Contato, msg: string) {
  const ph = phoneDigits(c.telefone);
  return ph ? `https://wa.me/${ph}?text=${encodeURIComponent(msg)}` : "";
}

const fmtData = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
const fmtHora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

export function fmtWhen(at: string | null | undefined) {
  if (!at) return "";
  const d = new Date(at);
  return fmtData.format(d) + " " + fmtHora.format(d);
}

// ---------- lista ----------

export const pontoOf = (c: Contato) => c.ponto_contato || "";
export const pontoAlterado = (c: Contato) => (c.ponto_contato || "") !== (c.ponto_contato_original || "");

// Quem aparece na lista: todos os contatos, menos as indicações removidas.
export function noSistema(c: Contato) {
  return !c.removido_em;
}

export type Filtros = {
  ponto: string; // TODOS, SEM_PONTO ou nome
  perfil?: string; // "" = todos, "Parceiro", "Cliente" ou SEM_PERFIL
  status: string; // "" = todos
  nota: number; // 0 = qualquer
  busca: string;
  workshop: string; // "" = todos, "nao" = ainda não vieram, "sim" = só quem já veio
  soComTelefone: boolean;
  verTime?: boolean; // mostrar quem é do time Weevo/Grupo SB (fica fora das listas de convite)
};

export function ordenar(a: Contato, b: Contato) {
  return (
    Number(a.status === SEMP) - Number(b.status === SEMP) ||
    Number(b.tipo === "Parceiro") - Number(a.tipo === "Parceiro") ||
    (b.nota || 0) - (a.nota || 0) ||
    Number(!!b.telefone) - Number(!!a.telefone) ||
    a.nome.localeCompare(b.nome, "pt")
  );
}

// Texto sem acento e em minúsculas, para a busca achar "Érika" digitando "erika".
export const semAcento = (t: string) => (t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Busca por nome da pessoa, empresa, cupom ou telefone (a partir de 4 dígitos).
export function bateBusca(c: Contato, busca: string) {
  const q = semAcento(busca.trim());
  if (!q) return true;
  if (semAcento(c.nome + " " + c.empresa + " " + (c.cupom || "")).includes(q)) return true;
  const dig = q.replace(/\D/g, "");
  return dig.length >= 4 && dig.length === q.replace(/[\s()+-]/g, "").length && c.telefone.replace(/\D/g, "").includes(dig);
}

// Com texto na busca, procura em toda a base e deixa os outros filtros de lado.
export function filtrar(lista: Contato[], f: Filtros) {
  const buscando = !!f.busca.trim();
  return lista
    .filter((c) => {
      if (!noSistema(c)) return false;
      if (buscando) return bateBusca(c, f.busca);
      if (!!c.do_time !== !!f.verTime) return false;
      if (f.ponto !== TODOS && (pontoOf(c) || SEM_PONTO) !== f.ponto) return false;
      if (f.perfil && (c.tipo || "") !== (f.perfil === SEM_PERFIL ? "" : f.perfil)) return false;
      if (f.status && c.status !== f.status) return false;
      if (f.nota && !((c.nota || 0) >= f.nota)) return false;
      if (f.workshop === "nao" && c.veio_workshop) return false;
      if (f.workshop === "sim" && !c.veio_workshop) return false;
      if (f.soComTelefone && !c.telefone) return false;
      return true;
    })
    .sort(ordenar);
}

export function contadores(rows: Contato[]) {
  return {
    contatos: rows.length,
    contatados: rows.filter((c) => !["A contatar", SEMP].includes(c.status)).length,
    interessados: rows.filter((c) => ETAPAS_INTERESSE.includes(c.status)).length,
    inscritos: rows.filter((c) => ETAPAS_INSCRITO.includes(c.status)).length,
    vieram: rows.filter((c) => ETAPAS_VEIO.includes(c.status)).length,
    indicaram: rows.filter((c) => ETAPAS_INDICOU.includes(c.status)).length,
    semPerfil: rows.filter((c) => c.status === SEMP).length,
  };
}

// Opções do filtro de ponto de contato: [nome, contagem], maior contagem primeiro.
export function contagemPontos(lista: Contato[]) {
  const cnt: Record<string, number> = {};
  let total = 0;
  for (const c of lista) {
    if (!noSistema(c)) continue;
    total++;
    const k = pontoOf(c) || SEM_PONTO;
    cnt[k] = (cnt[k] || 0) + 1;
  }
  const nomes = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]);
  return { total, opcoes: nomes.map((n) => [n, cnt[n]] as [string, number]) };
}

// Responsáveis do seletor do card e da lista sugerida no cadastro.
export function listaResponsaveis(responsaveisAtivos: string[], lista: Contato[]) {
  const s = new Set(responsaveisAtivos);
  for (const c of lista) {
    if (c.removido_em) continue;
    const p = pontoOf(c);
    if (p && p !== "Verificar" && p !== "Outros") s.add(p);
  }
  return [...s].sort(ptSort);
}

export function opcoesPonto(atual: string, responsaveis: string[]) {
  const extra = atual && !responsaveis.includes(atual) ? [atual] : [];
  return extra.concat(responsaveis);
}

export function segmentos(lista: Contato[]) {
  return [...new Set(lista.map((c) => c.segmento).filter(Boolean))].sort(ptSort);
}

// ---------- nova indicação ----------

export function clean(s: string) {
  return (s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]/g, "");
}

const SUF = new Set(["Filho", "Neto", "Junior", "Jr", "Sobrinho", "Segundo", "Terceiro"]);

// Código pessoal no padrão Prefixo_Primeiro_Sobrenome (ex.: Convidado_Maria_Souza, Cortesia_Joao_Lima).
export function genCupom(nome: string, usados: Set<string>, prefixo = "Convidado") {
  const toks = (nome || "")
    .trim()
    .split(/\s+/)
    .map(clean)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  if (!toks.length) return "";
  let last = toks[toks.length - 1];
  if (SUF.has(last) && toks.length > 2) last = toks[toks.length - 2];
  const base = (prefixo + "_" + toks[0] + (toks.length > 1 ? "_" + last : "")).slice(0, 36);
  let c = base;
  let i = 2;
  while (usados.has(c)) c = base + "_" + i++;
  return c;
}

export function idIndicacao(nome: string, agora = Date.now()) {
  return "novo-" + clean(nome).toLowerCase().slice(0, 30) + "-" + agora.toString(36);
}

export function telefoneRepetido(tel: string, lista: Contato[]) {
  const dig = (tel || "").replace(/\D/g, "");
  if (!dig) return false;
  return lista.some((c) => !c.removido_em && c.telefone && c.telefone.replace(/\D/g, "").slice(-8) === dig.slice(-8));
}

// ---------- exportação ----------

export const COLUNAS_EXPORT = ["Nome", "Empresa", "Telefone", "Ponto de contato", "Cupom", "Status", "Data", "Nova indicação", "Ponto alterado"];

export function linhasExport(rows: Contato[]) {
  return rows
    .filter((c) => c.status_atualizado_em || pontoAlterado(c) || c.origem === "indicacao")
    .map((c) => [
      c.nome,
      cleanEmpresa(c.empresa),
      c.telefone,
      pontoOf(c),
      c.cupom || "",
      c.status,
      fmtWhen(c.status_atualizado_em),
      c.origem === "indicacao" ? "Sim" : "",
      pontoAlterado(c) ? "Sim" : "",
    ]);
}

export function paraTSV(linhas: string[][]) {
  return [COLUNAS_EXPORT.join("\t")].concat(linhas.map((l) => l.map((v) => v.replace(/[\t\n]/g, " ")).join("\t"))).join("\n");
}

// CSV no padrão do Excel em português (ponto e vírgula, com BOM para acentos).
export function paraCSV(linhas: string[][]) {
  const q = (v: string) => (/[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return "﻿" + [COLUNAS_EXPORT, ...linhas].map((l) => l.map(q).join(";")).join("\r\n");
}

// ---------- pedido de cupom ----------

// Mensagem que o ponto de contato manda ao Raí para ele criar o cupom de uma indicação nova.
export function msgPedidoCupom(c: Contato) {
  const linhas: [string, string][] = [
    ["Nome", c.nome],
    ["Empresa", cleanEmpresa(c.empresa)],
    ["Telefone", c.telefone],
    ["Segmento", c.segmento],
    ["Perfil", rotuloPerfil(c.tipo)],
    ["Possibilidade", c.nota == null ? "" : `${c.nota} de 5`],
    ["Ponto de contato", c.ponto_contato],
    ["Cupom sugerido", c.cupom || ""],
  ];
  return [
    "Oi, Raí! Cadastrei uma nova indicação no sistema de convites. Pode criar o cupom?",
    "",
    ...linhas.filter(([, v]) => v).map(([k, v]) => `*${k}:* ${v}`),
  ].join("\n");
}

// ---------- agradecimento a quem convidou ----------

// "Ana", "Ana e Bia", "Ana, Bia e Caio"
export function juntarNomes(nomes: string[]) {
  return nomes.length <= 1 ? nomes.join("") : nomes.slice(0, -1).join(", ") + " e " + nomes[nomes.length - 1];
}

// Fecho do agradecimento. Os cupons levam o nome do parceiro e é ele quem convida:
// a Weevo só cria os cupons e envia a ele.
export const MAIS_CUPONS =
  "Assim que tivermos mais cupons disponíveis, te enviamos. E se quiser convidar alguém antes disso, é só me avisar que a gente vê a disponibilidade para tentar conseguir um cupom para você.";

// Agradecimento de uma vez por vários convidados que foram ao workshop (aba Parceiros do CRM).
// pessoas: os convidados escolhidos; total: quantos convidados dessa pessoa já foram ao todo;
// livres: códigos que ela ainda tem para convidar (anfitrião).
export function msgAgradecimentoVarios(para: string, pessoas: { nome: string; empresa: string }[], total = pessoas.length, livres = 0) {
  const rotulo = (p: { nome: string; empresa: string }) => firstName(p.nome) + (cleanEmpresa(p.empresa) ? ` (${cleanEmpresa(p.empresa)})` : "");
  const obrigado = "Muito obrigado pela confiança em indicar o nosso trabalho.";
  const linhas: string[] = [];
  if (pessoas.length === 1) {
    const p = pessoas[0], emp = cleanEmpresa(p.empresa);
    linhas.push(`Oi, ${firstName(para)}! Passando para agradecer: ${firstName(p.nome)}${emp ? `, da ${emp},` : ""} esteve no workshop da Weevo, a convite seu. ${obrigado}`);
  } else if (pessoas.length <= 4) {
    linhas.push(`Oi, ${firstName(para)}! Passando para agradecer: ${juntarNomes(pessoas.map(rotulo))} estiveram no workshop da Weevo, a convite seu. ${obrigado}`);
  } else {
    linhas.push(`Oi, ${firstName(para)}! Passando para agradecer: ${pessoas.length} pessoas que você convidou estiveram no workshop da Weevo.`, "", ...pessoas.map((p) => `• ${rotulo(p)}`), "", obrigado);
  }
  if (total > pessoas.length) linhas.push("", `Ao todo, já são ${total} pessoas que você levou ao workshop. Isso faz muita diferença para a gente.`);
  linhas.push("", (livres > 0 ? `Você ainda tem ${livres} ${livres === 1 ? "código disponível" : "códigos disponíveis"} para convidar. ` : "") + MAIS_CUPONS);
  return linhas.join("\n");
}

type ContatoAgr =Pick<Contato, "id" | "nome" | "empresa" | "ponto_contato" | "status"> & { removido_em?: string | null };

// Mensagem ao ponto de contato agradecendo por ter convidado alguém que foi ao workshop.
// Conta quantos contatos desse mesmo ponto de contato já foram, para reforçar o agradecimento.
export function msgAgradecimento(c: ContatoAgr, lista: ContatoAgr[]) {
  const ponto = c.ponto_contato || "";
  const nome = firstName(c.nome);
  const emp = cleanEmpresa(c.empresa);
  const foram = lista.filter((x) => !x.removido_em && (x.ponto_contato || "") === ponto && ETAPAS_VEIO.includes(x.status));
  const outros = foram.filter((x) => x.id !== c.id).map((x) => firstName(x.nome));
  const total = outros.length + 1;
  const linhas = [
    `Oi, ${firstName(ponto)}! Passando para agradecer: ${nome}${emp ? `, da ${emp},` : ""} esteve no workshop da Weevo, a convite seu. Muito obrigado pela confiança em indicar o nosso trabalho.`,
  ];
  if (total > 1) {
    linhas.push(
      "",
      outros.length <= 3
        ? `Com ${nome}, já são ${total} pessoas que você levou ao workshop (${juntarNomes(outros)} também ${outros.length === 1 ? "foi" : "foram"}). Isso faz muita diferença para a gente.`
        : `Com ${nome}, já são ${total} pessoas que você levou ao workshop. Isso faz muita diferença para a gente.`,
    );
  }
  linhas.push(
    "",
    MAIS_CUPONS,
  );
  return linhas.join("\n");
}

// ---------- painel por ponto de contato ----------

// Nome curto de cada etapa para o cabeçalho da tabela (o nome completo vai na dica do mouse).
export const ETAPA_CURTA: Record<string, string> = {
  "A contatar": "A contatar",
  "Primeira mensagem enviada": "1ª mensagem",
  "Aceitou o convite": "Aceitou",
  "Se inscreveu no workshop": "Inscrito",
  "Foi ao workshop": "Foi",
  "Interessado em parceria": "Quer parceria",
  "Anfitrião ativo": "Anfitrião",
  "Já indicou pessoas": "Indicou",
  "Indicado comprou a imersão": "Indicado comprou",
  [FALTOU]: "Faltou",
  "Não tem interesse": "Sem interesse",
  [SEMP]: "Sem perfil",
};

export type LinhaEtapas = { ponto: string; porEtapa: Record<string, number>; total: number };

// Conta quantos contatos cada ponto de contato tem em cada etapa.
// Ordem: maior total primeiro; "Sem ponto de contato" sempre por último.
export function tabelaEtapas(lista: Contato[], perfil = "") {
  const mapa = new Map<string, LinhaEtapas>();
  const geral: LinhaEtapas = { ponto: "Total", porEtapa: {}, total: 0 };
  for (const c of lista) {
    if (!noSistema(c)) continue;
    if (perfil && (c.tipo || "") !== (perfil === SEM_PERFIL ? "" : perfil)) continue;
    const p = pontoOf(c) || SEM_PONTO;
    if (!mapa.has(p)) mapa.set(p, { ponto: p, porEtapa: {}, total: 0 });
    for (const l of [mapa.get(p)!, geral]) {
      l.porEtapa[c.status] = (l.porEtapa[c.status] || 0) + 1;
      l.total++;
    }
  }
  const linhas = [...mapa.values()].sort(
    (a, b) => Number(a.ponto === SEM_PONTO) - Number(b.ponto === SEM_PONTO) || b.total - a.total || a.ponto.localeCompare(b.ponto, "pt"),
  );
  return { linhas, geral };
}
