// Regras do CRM de Parceiros (etapa 2): indicadores, pendências do dia e textos prontos.
// Base: Manual Anfitriões Weevo v4 (docs/playbook) e decisões do Raí de 02/10/2026 (docs/CONTEXTO.md, seção 13).
// Funções puras, testadas em parceiros.test.ts.

import { ETAPAS_ATIVO, ETAPAS_INSCRITO, ETAPAS_INTERESSE, ETAPAS_VEIO, FALTOU, MAIS_CUPONS, clean, firstName, juntarNomes } from "./regras";

export type Programa = "parceiro" | "cliente";
export type Situacao = "candidato" | "treinado" | "ativo" | "pausado" | "inativo";

export type Anfitriao = {
  contato_id: string;
  programa: Programa;
  situacao: Situacao;
  base_codigo: string;
  motivacao: string | null;
  retribuicao: "comissao" | "matricula" | "reconhecimento" | null;
  onda: string;
  icp_relacao: boolean;
  icp_carteira: boolean;
  icp_ganha_ia: boolean;
  icp_nao_vende_ia: boolean;
  icp_viu_workshop: boolean;
  treino_em: string | null;
  nomes_treino: string;
  responsavel: string;
  acordos: string;
  notas: string;
  // Regra da parceria (editável por anfitrião)
  periodicidade: "mensal" | "unica";
  quantidade: number;
  desconto: number;
  desconto_extra: number;
  usos_por_codigo: number;
  motivo_parceria: string;
  agradecido_em?: string | null; // dia do último agradecimento (AAAA-MM-DD)
  // Migração 0025: cadastro criado sozinho (cupom do card usado), com campos a completar.
  cadastro_pendente?: boolean;
  criado_em?: string;
};

// Turma do workshop (migração 0021: início, modalidade e status; vagas opcional; horario é o texto do início, ex.: "17h").
export type Edicao = {
  id: number; data: string; horario: string; local: string; capacidade: number | null; observacoes: string;
  inicio?: string | null; modalidade?: "presencial" | "online"; status?: "aberta" | "lotada" | "encerrada" | "cancelada";
};

export type Codigo = {
  codigo: string;
  anfitriao_id: string;
  numero: number;
  mes: string | null;
  desconto: number;
  situacao: "livre" | "enviado" | "usado" | "expirado";
  stripe_criado_em: string | null;
  stripe_desativado_em: string | null;
  stripe_erro: string | null;
  extra?: boolean;
  max_usos?: number;
};

export type CupomAvulso = {
  codigo: string;
  nome: string;
  empresa: string;
  whatsapp: string;
  tipo_desconto: "percent" | "valor";
  valor: number;
  max_usos: number | null;
  expira_em: string | null;
  codigo_livre: boolean;
  motivo: string;
  stripe_criado_em: string | null;
  stripe_erro: string | null;
  criado_em: string;
};

// Cupom no nome do ponto de contato (Convidados_Nome_Sobrenome), um só, que ele repassa a quem quiser convidar.
// (Até 14/10/2026 eram numerados, Convidados_Nome_Sobrenome_NN, um por pessoa: contato_id e usado_em vêm dessa época.)
export type CupomPonto = {
  codigo: string;
  ponto_contato: string;
  numero: number;
  desconto: number;
  max_usos: number | null; // null = sem limite
  contato_id: string | null;
  usado_em: string | null;
  stripe_criado_em: string | null;
  stripe_erro: string | null;
  criado_em: string;
};

// Cupom único do anfitrião (migração 0020): um cupom no nome dele, usado por várias pessoas.
export type CupomAnfitriao = {
  codigo: string;
  // Vazio enquanto o cupom do card "Interessado em parceria" não foi usado (migração 0025): o dono é o contato_id.
  anfitriao_id: string | null;
  contato_id?: string | null;
  desconto: number;
  max_usos: number | null; // null = sem limite
  stripe_criado_em: string | null;
  stripe_erro: string | null;
  criado_em: string;
};

// Dono do cupom único: o anfitrião ou, antes do primeiro uso, o contato que recebeu o cupom no card.
export const donoDoCupom = (c: Pick<CupomAnfitriao, "anfitriao_id" | "contato_id">) => c.anfitriao_id || c.contato_id || "";

// O que falta no cadastro criado sozinho (Pendências do Painel). Não trava nada.
export function faltasDoCadastro(a: Anfitriao) {
  if (!a.cadastro_pendente) return [];
  const f: string[] = [];
  if (!a.motivo_parceria?.trim() || a.motivo_parceria.startsWith("Cadastro automático")) f.push("por que é parceiro");
  f.push("regra da parceria");
  if (a.programa === "parceiro" && !a.retribuicao) f.push("retribuição");
  return f;
}

export type Convidado = {
  id: string;
  anfitriao_id: string;
  // Cupom de vários usos que a pessoa usou (cupom único do anfitrião ou código de fora ligado a ele). Migração 0020.
  cupom_usado?: string | null;
  // Contato do CRM que o parceiro indicou (migração 0018). Vazio para quem veio só pelo cupom e não está na base.
  contato_id?: string | null;
  codigo: string | null;
  edicao_id: number | null;
  nome: string;
  whatsapp: string;
  email: string;
  empresa: string;
  cargo: string;
  funcionarios: string;
  dono: boolean | null;
  etapa: EtapaConvidado;
  inscrito_em: string | null;
  confirmado_em: string | null;
  toque_d5_em: string | null;
  toque_d3_em: string | null;
  toque_d2_em: string | null;
  ligacao_d1_em: string | null;
  toque_d0_em: string | null;
  closer_em: string | null;
  nps: number | null;
  comprou_em: string | null;
  valor_imersao: number | null;
  observacoes: string;
  criado_em?: string;
};

export type Comissao = {
  id: number;
  convidado_id: string;
  anfitriao_id: string;
  base: number;
  percentual: number;
  valor: number;
  competencia: string;
  status: "prevista" | "aprovada" | "paga" | "cancelada";
  tipo?: "dinheiro" | "matricula";
  aprovada_em: string | null;
  paga_em: string | null;
  observacao: string;
};

export type EdicaoAnfitriao = { edicao_id: number; anfitriao_id: string; lista_d2_em: string | null; relatorio_d1_em: string | null };

export const ETAPAS_CONVIDADO = [
  "Convite enviado", "Inscrito", "Confirmado", "Presente", "Ausente", "Comprou a imersão", "Não comprou", "Desistiu",
] as const;
export type EtapaConvidado = (typeof ETAPAS_CONVIDADO)[number];

export const SITUACOES: { valor: Situacao; rotulo: string }[] = [
  { valor: "candidato", rotulo: "Candidato" },
  { valor: "treinado", rotulo: "Treinado" },
  { valor: "ativo", rotulo: "Ativo" },
  { valor: "pausado", rotulo: "Pausado" },
  { valor: "inativo", rotulo: "Inativo" },
];
export const RETRIBUICOES = [
  { valor: "comissao", rotulo: "Comissão: 20% da imersão" },
  { valor: "matricula", rotulo: "Matrícula da equipe na imersão" },
  { valor: "reconhecimento", rotulo: "Só reconhecimento" },
];
export const PROGRAMAS = [
  { valor: "parceiro", rotulo: "Parceiro: cortesias por mês para os clientes dele" },
  { valor: "cliente", rotulo: "Cliente que indica: presenteia outros clientes com desconto" },
];

type CfgRegra = { cortesias_parceiro?: number; desconto_parceiro?: number; presentes_cliente?: number; desconto_cliente?: number; desconto_extra_parceiro?: number } | null;

// Regra padrão de cada programa (os valores vêm dos parâmetros da Administração quando existem).
export function regraPadrao(programa: Programa, cfg?: CfgRegra) {
  return programa === "parceiro"
    ? { periodicidade: "mensal" as const, quantidade: cfg?.cortesias_parceiro ?? 5, desconto: cfg?.desconto_parceiro ?? 100, desconto_extra: cfg?.desconto_extra_parceiro ?? 50, usos_por_codigo: 1 }
    : { periodicidade: "unica" as const, quantidade: cfg?.presentes_cliente ?? 3, desconto: cfg?.desconto_cliente ?? 50, desconto_extra: cfg?.desconto_cliente ?? 50, usos_por_codigo: 1 };
}

export const descRegra = (a: Pick<Anfitriao, "periodicidade" | "quantidade" | "desconto" | "desconto_extra" | "programa">) =>
  `${a.quantidade} ${a.periodicidade === "mensal" ? "por mês" : "no total"} com ${a.desconto}%` +
  (a.programa === "parceiro" ? `; passou disso, ${a.desconto_extra}%` : "");
export const ICP = [
  { campo: "icp_relacao", rotulo: "Relação recorrente: fala com o dono todo mês" },
  { campo: "icp_carteira", rotulo: "Carteira ativa: 20+ donos de PME" },
  { campo: "icp_ganha_ia", rotulo: "Ganha quando o cliente usa IA" },
  { campo: "icp_nao_vende_ia", rotulo: "Não vende IA nem curso de IA" },
  { campo: "icp_viu_workshop", rotulo: "Já viu o workshop" },
] as const;

export const icpPontos = (a: Anfitriao) => ICP.filter((i) => a[i.campo]).length;

const PRESENTE: EtapaConvidado[] = ["Presente", "Comprou a imersão", "Não comprou"];
const INSCRITO: EtapaConvidado[] = ["Inscrito", "Confirmado", "Presente", "Ausente", "Comprou a imersão", "Não comprou"];
export const foiPresente = (c: Convidado) => PRESENTE.includes(c.etapa);
export const estaInscrito = (c: Convidado) => INSCRITO.includes(c.etapa);

// ---------- datas (sempre no fuso de São Paulo) ----------

export function hojeSP(agora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora); // AAAA-MM-DD
}
export function diasEntre(de: string, ate: string) {
  return Math.round((Date.parse(ate + "T12:00:00Z") - Date.parse(de + "T12:00:00Z")) / 86400000);
}
export function somarDias(data: string, dias: number) {
  return new Date(Date.parse(data + "T12:00:00Z") + dias * 86400000).toISOString().slice(0, 10);
}
export const mesDe = (data: string) => data.slice(0, 7) + "-01";
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const nomeMes = (data: string) => MESES[Number(data.slice(5, 7)) - 1];
export const dataBR = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;
export const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

// ---------- código base ----------

// Sugere a parte do código que identifica o anfitrião (ex.: "Scopo" em Convidados_Scopo_01).
export function sugerirBase(nome: string, empresa: string, usadas: Set<string>) {
  const palavra = (t: string) =>
    t.split(/\s+/).map(clean).find((w) => w.length >= 3 && !/^(grupo|ltda|me|eireli|sa|cia|empresa|escritorio|de|da|do)$/i.test(w)) || "";
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  let base = cap(palavra(empresa || "")) || cap(clean(firstName(nome))) + cap(clean(nome.trim().split(/\s+/).slice(-1)[0] || "")).slice(0, 1);
  base = base.slice(0, 20) || "Parceiro";
  let b = base;
  let i = 2;
  while (usadas.has(b.toLowerCase())) b = base + i++;
  return b;
}

// ---------- indicadores (painel de metas, Playbook seção 08) ----------

export type Indicador = { chave: string; nome: string; meta: string; valor: number | null; ok: boolean | null; detalhe: string };

const pct = (a: number, b: number) => (b ? a / b : null);

export function indicadores(an: Anfitriao[], cv: Convidado[], ed: Edicao[], hoje = hojeSP()): Indicador[] {
  const dataEd = new Map(ed.map((e) => [e.id, e.data]));
  const realizada = (c: Convidado) => {
    const d = c.edicao_id ? dataEd.get(c.edicao_id) : undefined;
    return !!d && d < hoje;
  };
  const treinados = an.filter((a) => a.programa === "parceiro" && a.treino_em);
  const desde = somarDias(hoje, -90);
  const comPresente = new Set(
    cv.filter((c) => foiPresente(c) && c.edicao_id && (dataEd.get(c.edicao_id) || "") >= desde).map((c) => c.anfitriao_id),
  );
  const ativacao = pct(treinados.filter((a) => comPresente.has(a.contato_id)).length, treinados.length);

  const inscritos = cv.filter((c) => c.inscrito_em && c.etapa !== "Desistiu");
  const confirmados = inscritos.filter((c) => c.confirmado_em);
  const passados = cv.filter((c) => realizada(c) && estaInscrito(c));
  const presentes = passados.filter(foiPresente);
  const compras = presentes.filter((c) => c.etapa === "Comprou a imersão");
  const comNps = presentes.filter((c) => c.nps != null);
  const nps = comNps.length
    ? Math.round(((comNps.filter((c) => (c.nps as number) >= 9).length - comNps.filter((c) => (c.nps as number) <= 6).length) / comNps.length) * 100)
    : null;
  const donoConhecido = presentes.filter((c) => c.dono != null);

  const r = (chave: string, nome: string, meta: string, valor: number | null, ok: (v: number) => boolean, detalhe: string): Indicador => ({
    chave, nome, meta, valor, ok: valor == null ? null : ok(valor), detalhe,
  });
  return [
    r("ativacao", "Ativação", "≥ 40%", ativacao, (v) => v >= 0.4, `${comPresente.size} de ${treinados.length} treinados com presente em 90 dias`),
    r("formulario", "Conclusão do formulário", "≥ 70%", null, () => true, "Vem da landing page (ainda sem dados)"),
    r("confirmado", "Resposta CONFIRMADO", "≥ 80%", pct(confirmados.length, inscritos.length), (v) => v >= 0.8, `${confirmados.length} de ${inscritos.length} inscritos`),
    r("comparecimento", "Comparecimento", "≥ 80%", pct(presentes.length, passados.length), (v) => v >= 0.8, `${presentes.length} de ${passados.length} inscritos em edições realizadas`),
    r("fechamento", "Fechamento quente", "≥ 20%", pct(compras.length, presentes.length), (v) => v >= 0.2, `${compras.length} imersões de ${presentes.length} presentes`),
    r("nps", "NPS dos convidados", "≥ 90", nps, (v) => v >= 90, `${comNps.length} notas`),
    r("dono", "Dono na sala", "≥ 90%", pct(donoConhecido.filter((c) => c.dono).length, donoConhecido.length), (v) => v >= 0.9, `${donoConhecido.length} presentes com cargo conferido`),
    r("garantia", "Garantia acionada", "< 2%", null, () => true, "Só para quem pagou (ainda sem dados)"),
  ];
}

// Gatilho de revisão (D3): comparecimento abaixo de 70% em 2 edições realizadas seguidas.
export function gatilhoComparecimento(cv: Convidado[], ed: Edicao[], hoje = hojeSP()) {
  const realizadas = ed.filter((e) => e.data < hoje).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 2);
  if (realizadas.length < 2) return false;
  return realizadas.every((e) => {
    const insc = cv.filter((c) => c.edicao_id === e.id && estaInscrito(c));
    return insc.length > 0 && insc.filter(foiPresente).length / insc.length < 0.7;
  });
}

// ---------- ranking e farol ----------

export function ranking(an: Anfitriao[], cv: Convidado[]) {
  return an
    .map((a) => {
      const meus = cv.filter((c) => c.anfitriao_id === a.contato_id);
      return {
        anfitriao: a,
        presentes: meus.filter(foiPresente).length,
        compras: meus.filter((c) => c.etapa === "Comprou a imersão").length,
        inscritos: meus.filter(estaInscrito).length,
      };
    })
    .filter((x) => x.inscritos > 0)
    .sort((x, y) => y.presentes - x.presentes || y.compras - x.compras || y.inscritos - x.inscritos);
}

// Vaga do sócio: 1 cortesia pessoal a cada 3 convidados donos presentes.
export const vagasSocio = (a: Anfitriao, cv: Convidado[]) =>
  Math.floor(cv.filter((c) => c.anfitriao_id === a.contato_id && foiPresente(c) && c.dono === true).length / 3);

export type Farol = "verde" | "ambar" | "vermelho" | "cinza";
export function farol(a: Anfitriao, cv: Convidado[], cods: Codigo[], ed: Edicao[], hoje = hojeSP()): Farol {
  if (a.situacao !== "ativo") return "cinza";
  const dataEd = new Map(ed.map((e) => [e.id, e.data]));
  const desde = somarDias(hoje, -90);
  if (cv.some((c) => c.anfitriao_id === a.contato_id && foiPresente(c) && (dataEd.get(c.edicao_id || 0) || "") >= desde)) return "verde";
  const mes = mesDe(hoje);
  const usou = cods.some((c) => c.anfitriao_id === a.contato_id && (c.mes === mes || c.mes == null) && (c.situacao === "enviado" || c.situacao === "usado"));
  return usou ? "ambar" : "vermelho";
}

// ---------- pendências do dia (ROPs) ----------

export type Pendencia = { tipo: string; texto: string; quando: "hoje" | "atrasada"; anfitriao_id?: string; convidado_id?: string; edicao_id?: number };

export function pendencias(
  an: Anfitriao[], cv: Convidado[], ed: Edicao[], cods: Codigo[], ea: EdicaoAnfitriao[], com: Comissao[],
  nomeDe: (contatoId: string) => string, hoje = hojeSP(),
): Pendencia[] {
  const p: Pendencia[] = [];
  const dia = Number(hoje.slice(8, 10));
  const mes = mesDe(hoje);
  const ativos = an.filter((a) => a.situacao === "ativo");

  // Códigos do mês e lembrete único do dia 3.
  for (const a of ativos.filter((x) => x.programa === "parceiro")) {
    const doMes = cods.filter((c) => c.anfitriao_id === a.contato_id && c.mes === mes);
    if (!doMes.length) p.push({ tipo: "Códigos", texto: `Gerar os códigos de ${nomeMes(hoje)} de ${nomeDe(a.contato_id)}`, quando: "hoje", anfitriao_id: a.contato_id });
    else if (dia >= 3 && !doMes.some((c) => c.situacao !== "livre"))
      p.push({ tipo: "Lembrete", texto: `${nomeDe(a.contato_id)} ainda não usou nenhum convite do mês: mandar o lembrete único`, quando: dia > 3 ? "atrasada" : "hoje", anfitriao_id: a.contato_id });
  }
  const semStripe = cods.filter((c) => !c.stripe_criado_em && (c.situacao === "livre" || c.situacao === "enviado"));
  if (semStripe.length) p.push({ tipo: "Stripe", texto: `${semStripe.length} código(s) ainda não criados na landing page`, quando: "hoje" });

  // Cargo: confirmar se é dono (se não for, ligar em 24h).
  for (const c of cv.filter((x) => estaInscrito(x) && x.dono == null))
    p.push({ tipo: "Cargo", texto: `Conferir se ${c.nome} é dono ou sócio (cargo: ${c.cargo || "não informado"})`, quando: "hoje", convidado_id: c.id });
  for (const c of cv.filter((x) => estaInscrito(x) && x.dono === false && !["Presente", "Ausente", "Comprou a imersão", "Não comprou"].includes(x.etapa)))
    p.push({ tipo: "Cargo", texto: `${c.nome} não é dono: ligar e pedir ao anfitrião para trocar o nome ou trazer o dono junto`, quando: "hoje", convidado_id: c.id });

  // Inscrito sem edição definida.
  for (const c of cv.filter((x) => estaInscrito(x) && !x.edicao_id))
    p.push({ tipo: "Edição", texto: `Definir a edição de ${c.nome}`, quando: "hoje", convidado_id: c.id });

  // Régua por edição.
  for (const e of ed) {
    const falta = diasEntre(hoje, e.data);
    const daEdicao = cv.filter((c) => c.edicao_id === e.id);
    const vao = daEdicao.filter((c) => ["Inscrito", "Confirmado"].includes(c.etapa));
    if (falta >= 0) {
      const toques: [number, keyof Convidado, string][] = [
        [5, "toque_d5_em", "Toque D-5 (aquecimento)"],
        [3, "toque_d3_em", "Toque D-3 (lugares confirmados)"],
        [2, "toque_d2_em", "Toque D-2 (logística)"],
        [1, "ligacao_d1_em", "Ligação D-1"],
        [0, "toque_d0_em", "Toque D0 (mesa pronta)"],
      ];
      for (const [d, campo, nome] of toques)
        for (const c of vao.filter((x) => falta <= d && !x[campo]))
          p.push({ tipo: "Régua", texto: `${nome}: ${c.nome} (${dataBR(e.data)})`, quando: falta < d ? "atrasada" : "hoje", convidado_id: c.id, edicao_id: e.id });
      for (const c of vao.filter((x) => !x.confirmado_em))
        p.push({ tipo: "Confirmação", texto: `Pedir CONFIRMADO a ${c.nome} (${dataBR(e.data)})`, quando: "hoje", convidado_id: c.id, edicao_id: e.id });
      if (falta <= 2) {
        for (const aid of new Set(vao.map((c) => c.anfitriao_id))) {
          const reg = ea.find((x) => x.edicao_id === e.id && x.anfitriao_id === aid);
          if (!reg?.lista_d2_em)
            p.push({ tipo: "Anfitrião", texto: `Mandar a lista D-2 para ${nomeDe(aid)} (${dataBR(e.data)}, até 12h)`, quando: falta < 2 ? "atrasada" : "hoje", anfitriao_id: aid, edicao_id: e.id });
        }
      }
    } else {
      const passou = -falta;
      for (const c of daEdicao.filter((x) => ["Inscrito", "Confirmado"].includes(x.etapa)))
        p.push({ tipo: "Check-in", texto: `Marcar presença de ${c.nome} (${dataBR(e.data)})`, quando: "atrasada", convidado_id: c.id, edicao_id: e.id });
      if (passou <= 14)
        for (const aid of new Set(daEdicao.filter(estaInscrito).map((c) => c.anfitriao_id))) {
          const reg = ea.find((x) => x.edicao_id === e.id && x.anfitriao_id === aid);
          if (!reg?.relatorio_d1_em)
            p.push({ tipo: "Anfitrião", texto: `Mandar o relatório D+1 para ${nomeDe(aid)} (${dataBR(e.data)})`, quando: passou > 1 ? "atrasada" : "hoje", anfitriao_id: aid, edicao_id: e.id });
        }
      for (const c of daEdicao.filter((x) => x.etapa === "Presente" && !x.closer_em))
        p.push({ tipo: "Closer", texto: `Closer: ligar para ${c.nome} (presente em ${dataBR(e.data)})`, quando: passou > 2 ? "atrasada" : "hoje", convidado_id: c.id });
    }
  }

  // Cadastro de parceiro criado sozinho pelo cupom do card (migração 0025): completar, sem travar nada.
  for (const a of an) {
    const falta = faltasDoCadastro(a);
    if (falta.length) p.push({ tipo: "Cadastro", texto: `Completar cadastro do parceiro ${nomeDe(a.contato_id)}: falta ${juntarNomes(falta)}`, quando: "hoje", anfitriao_id: a.contato_id });
  }

  // Comissões.
  const previstas = com.filter((c) => c.status === "prevista");
  if (previstas.length) p.push({ tipo: "Comissão", texto: `${previstas.length} comissão(ões) para aprovar`, quando: "hoje" });
  const aPagar = com.filter((c) => c.status === "aprovada" && c.competencia < mes);
  if (aPagar.length) p.push({ tipo: "Comissão", texto: `${aPagar.length} comissão(ões) aprovadas para pagar no dia 10`, quando: dia > 10 ? "atrasada" : "hoje" });

  return p.sort((a, b) => Number(b.quando === "atrasada") - Number(a.quando === "atrasada"));
}

// ---------- textos prontos (regras do CONTEXTO: sem travessão, sem emoji, negrito só em rótulos e códigos) ----------

const NOME_EVENTO = "Gestão com IA: sua empresa menos dependente de você";

export function kitDoMes(nome: string, a: Anfitriao, cods: Codigo[], ed: Edicao | null, hoje = hojeSP()) {
  const quando = ed ? `dia ${dataBR(ed.data)}, às ${ed.horario}, em Natal` : "na próxima turma, em Natal";
  const lista = cods.map((c, i) => `${i + 1}. *${c.codigo}*${c.desconto < 100 ? ` (${c.desconto}% de desconto)` : ""}`).join("\n");
  if (a.programa === "cliente") {
    return [
      `Oi, ${firstName(nome)}! Obrigado pela indicação.`,
      "",
      `Como agradecimento, você pode presentear ${cods.length} cliente(s) ou conhecido(s) donos de empresa com ${a.desconto}% de desconto no workshop da Weevo "${NOME_EVENTO}", ${quando}.`,
      "",
      `*Códigos (cada um vale para uma pessoa):*`,
      lista,
      "",
      "A pessoa se inscreve em weevoedu.com e usa o código no pagamento.",
    ].join("\n");
  }
  return [
    `Oi, ${firstName(nome)}! Seus convites de ${nomeMes(hoje)} chegaram.`,
    "",
    `São ${cods.length} presentes para você dar aos seus melhores clientes donos de empresa: o workshop da Weevo "${NOME_EVENTO}", ${quando}. O ingresso é R$ 797 e é presente seu.`,
    "",
    `*Códigos (um por cliente):*`,
    lista,
    "",
    `Se precisar de mais, me avisa: além desses, consigo códigos com ${a.desconto_extra}% de desconto.`,
    "",
    "Mande a mensagem abaixo para cada cliente, trocando só o motivo. A gente cuida do resto: confirmação, lembretes e o relatório depois do workshop.",
    "",
    mensagemAoCliente(ed, "[código]", cods.length),
  ].join("\n");
}

// Toque 1: mensagem que o anfitrião manda ao cliente dele.
export function mensagemAoCliente(ed: Edicao | null, codigo: string, total = 5) {
  const dia = ed ? `dia ${dataBR(ed.data)}` : "[data]";
  return [
    `[Nome], separei pra você um dos ${total} convites que eu tenho este mês.`,
    "",
    `É o workshop "${NOME_EVENTO}", da Weevo. São 4 horas, ${dia}, aqui em Natal, só com donos de empresa. O ingresso é R$ 797 e é presente meu.`,
    "",
    "Lembrei de você porque [motivo].",
    "",
    `É importante você ir: são só ${total} convites e eu escolhi você. Se não puder, me avisa até [dia e hora] que eu passo para outro cliente.`,
    "",
    `Sua inscrição: weevoedu.com, com o código *${codigo}*.`,
  ].join("\n");
}

export function listaD2(nome: string, ed: Edicao, confirmados: Convidado[]) {
  return [
    `Oi, ${firstName(nome)}! Seus convidados para o workshop de ${dataBR(ed.data)}, às ${ed.horario}:`,
    "",
    ...confirmados.map((c, i) => `${i + 1}. ${c.nome}${c.empresa ? ` (${c.empresa})` : ""}`),
    "",
    'Se puder, manda um "vi que você confirmou, te vejo lá" para cada um. Ajuda muito na presença.',
  ].join("\n");
}

export function relatorioD1(nome: string, ed: Edicao, meus: Convidado[], livres: number) {
  const foram = meus.filter(foiPresente);
  const faltaram = meus.filter((c) => c.etapa === "Ausente");
  const linhas = [`Oi, ${firstName(nome)}! Como foi o workshop de ${dataBR(ed.data)} com os seus convidados:`, ""];
  if (foram.length) {
    linhas.push("*Presentes:*");
    foram.forEach((c) => linhas.push(`${c.nome}${c.nps != null ? `, nota ${c.nps}` : ""}`));
  }
  if (faltaram.length) {
    linhas.push("", "*Não puderam ir:*");
    faltaram.forEach((c) => linhas.push(c.nome));
  }
  linhas.push("", "Obrigado por presentear seus clientes.");
  if (livres > 0) linhas.push(`Você ainda tem ${livres} convite(s) este mês.`);
  return linhas.join("\n");
}

export function demonstrativo(nome: string, competencia: string, itens: { convidado: string; valor: number; data: string | null }[]) {
  const total = itens.reduce((t, i) => t + i.valor, 0);
  return [
    `Oi, ${firstName(nome)}! Demonstrativo das suas indicações de ${nomeMes(competencia)}:`,
    "",
    ...itens.map((i) => `${i.convidado}: ${reais(i.valor)}${i.data ? ` (imersão em ${dataBR(i.data)})` : ""}`),
    "",
    `*Total:* ${reais(total)}`,
    "*Pagamento:* dia 10.",
  ].join("\n");
}

// Régua da Weevo para o convidado (toques 8 a 12 e ausência).
export function toqueConvidado(tipo: "d5" | "d3" | "d2" | "d0" | "ausente", c: Convidado, ed: Edicao, empresaAnfitriao: string, confirmados: number) {
  const n = firstName(c.nome);
  switch (tipo) {
    case "d5":
      return `${n}, estamos montando o seu mapa com base no que você respondeu. Traga seu notebook no dia ${dataBR(ed.data)}.\n\nE me conta: qual tarefa você mais quer tirar da sua mão?`;
    case "d3":
      return `${n}, ${confirmados}${ed.capacidade ? ` dos ${ed.capacidade}` : ""} lugares de ${dataBR(ed.data)} já estão confirmados.${empresaAnfitriao ? ` A mesa da ${empresaAnfitriao} está montada com o seu nome.` : ""}\n\nLembrete: remarcação só até ${dataBR(somarDias(ed.data, -2))}.`;
    case "d2":
      return `${n}, tudo pronto para ${dataBR(ed.data)}:\n\n*Endereço:* ${ed.local || "[endereço]"}\n*Horário:* começamos às ${ed.horario} em ponto. A recepção abre 1 hora antes.\n\nA partir de agora a data está fechada. Te esperamos!`;
    case "d0":
      return `${n}, sua mesa está pronta! A recepção já está aberta. Até daqui a pouco.`;
    case "ausente":
      return `${n}, sentimos sua falta hoje. Quer que eu te encaixe na próxima turma?`;
  }
}

// Agradecimento ao anfitrião quando um convidado dele vai ao workshop.
// Conta quantos convidados dele já foram (e a nota média, se for boa) e lembra que ele pode indicar mais gente.
export function agradecimentoAnfitriao(nomeAnfitriao: string, c: Convidado, convidados: Convidado[], ed: Edicao | undefined, livres: number) {
  const nome = firstName(c.nome);
  const foram = convidados.filter((x) => x.anfitriao_id === c.anfitriao_id && foiPresente(x));
  const outros = foram.filter((x) => x.id !== c.id).map((x) => firstName(x.nome));
  const total = outros.length + 1;
  const notas = foram.map((x) => x.nps).filter((n): n is number => n != null);
  const media = notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : 0;
  const mediaTxt = media.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  const linhas = [
    `Oi, ${firstName(nomeAnfitriao)}! Passando para agradecer: ${nome}${c.empresa ? `, da ${c.empresa},` : ""} esteve no nosso workshop "${NOME_EVENTO}"${ed ? ` do dia ${dataBR(ed.data)}` : ""}, com o convite que você deu. Muito obrigado pela confiança em indicar a Weevo.`,
  ];
  if (total > 1) {
    const quem = outros.length <= 3 ? ` (${juntarNomes(outros)} também ${outros.length === 1 ? "foi" : "foram"})` : "";
    const nota = notas.length >= 2 && media >= 9 ? ` E a avaliação foi excelente: nota média ${mediaTxt} de 10.` : "";
    linhas.push("", `Com ${nome}, já são ${total} convidados seus que vieram ao workshop${quem}. Isso faz muita diferença para a gente.${nota}`);
  } else if (c.nps != null && c.nps >= 9) {
    linhas.push("", `${nome} deu nota ${c.nps} de 10 para o workshop.`);
  }
  linhas.push(
    "",
    (livres > 0 ? `Você ainda tem ${livres} ${livres === 1 ? "código disponível" : "códigos disponíveis"} para convidar. ` : "") + MAIS_CUPONS,
  );
  return linhas.join("\n");
}

// ---------- catálogo único de cupons (aba Cupons) ----------

export type TipoCupom = "convite_parceiro" | "pacote" | "cortesia" | "ponto";
export const TIPOS_CUPOM: { valor: TipoCupom; rotulo: string; explica: string; padrao: string }[] = [
  { valor: "convite_parceiro", rotulo: "Convite ao parceiro", explica: "Cortesia para um potencial parceiro conhecer o workshop", padrao: "Convidado_Nome_Sobrenome" },
  { valor: "pacote", rotulo: "Pacote do anfitrião", explica: "Códigos que o parceiro (ou o cliente que indica) dá aos clientes dele", padrao: "Convidados_Empresa_01" },
  { valor: "cortesia", rotulo: "Cortesia Weevo", explica: "Cupom que a Weevo dá direto a um cliente final, sem parceiro no meio", padrao: "Cortesia_Nome_Sobrenome" },
  { valor: "ponto", rotulo: "Cupom do ponto de contato", explica: "Um cupom no nome do ponto de contato, que ele repassa a quem convidar; criado na aba Parceiros do CRM", padrao: "Convidados_Nome_Sobrenome" },
];
// Os cupons do ponto de contato são criados na aba Parceiros do CRM, não na janela "Criar cupom".
export const TIPOS_CRIAVEIS = TIPOS_CUPOM.filter((t) => t.valor !== "ponto");

export type LinhaCupom = {
  codigo: string;
  tipo: TipoCupom;
  paraQuem: string;
  desconto: string;
  usos: string;
  validade: string;
  lp: "criado" | "pendente" | "erro" | "expirado";
  situacao: string;
  ref: string;
};

type ContatoCupom = { id: string; nome: string; empresa: string; cupom: string | null; cupom_criado_em?: string | null; removido_em?: string | null; status: string };

export function catalogoCupons(contatos: ContatoCupom[], codigos: Codigo[], avulsos: CupomAvulso[], nomeDe: (id: string) => string, doPonto: CupomPonto[] = []): LinhaCupom[] {
  const linhas: LinhaCupom[] = [];
  for (const c of doPonto) {
    linhas.push({
      codigo: c.codigo, tipo: "ponto", paraQuem: `Ponto de contato: ${c.ponto_contato}`, desconto: `${c.desconto}%`, usos: c.max_usos == null ? "ilimitado" : String(c.max_usos),
      validade: "sem validade", lp: c.stripe_criado_em ? "criado" : c.stripe_erro ? "erro" : "pendente",
      situacao: c.contato_id ? `usado por ${nomeDe(c.contato_id)}` : "ativo", ref: c.ponto_contato,
    });
  }
  for (const c of contatos) {
    if (!c.cupom || c.removido_em) continue;
    linhas.push({
      codigo: c.cupom, tipo: "convite_parceiro", paraQuem: c.nome + (c.empresa ? ` (${c.empresa})` : ""), desconto: "100%", usos: "1",
      validade: "sem validade", lp: c.cupom_criado_em ? "criado" : "pendente", situacao: c.status, ref: c.id,
    });
  }
  for (const c of codigos) {
    linhas.push({
      codigo: c.codigo, tipo: "pacote", paraQuem: `Anfitrião: ${nomeDe(c.anfitriao_id)}`, desconto: `${c.desconto}%${c.extra ? " (extra)" : ""}`,
      usos: String(c.max_usos ?? 1), validade: c.mes ? `até o fim de ${nomeMes(c.mes)}` : "sem validade",
      lp: c.situacao === "expirado" ? "expirado" : c.stripe_criado_em ? "criado" : c.stripe_erro ? "erro" : "pendente", situacao: c.situacao, ref: c.anfitriao_id,
    });
  }
  for (const c of avulsos) {
    linhas.push({
      codigo: c.codigo, tipo: "cortesia", paraQuem: c.nome + (c.empresa ? ` (${c.empresa})` : ""),
      desconto: c.tipo_desconto === "percent" ? `${c.valor}%` : `R$ ${c.valor}`, usos: c.max_usos == null ? "ilimitado" : String(c.max_usos),
      validade: c.expira_em ? `até ${dataBR(c.expira_em.slice(0, 10))}/${c.expira_em.slice(2, 4)}` : "sem validade",
      lp: c.stripe_criado_em ? "criado" : c.stripe_erro ? "erro" : "pendente", situacao: c.codigo_livre ? "código livre" : "padrão", ref: c.codigo,
    });
  }
  return linhas;
}

// Nome que aparece no campo "Parceiro" da página de cupons do weevoedu.com, com o tipo na frente.
export const rotuloNaLP = (tipo: TipoCupom, nome: string) =>
  `${TIPOS_CUPOM.find((t) => t.valor === tipo)?.rotulo} · ${nome}`.slice(0, 500);

// ---------- aba Parceiros: pontos de contato ----------

type ContatoPonto = {
  id: string; nome: string; empresa: string; telefone: string; status: string; ponto_contato: string; cupom: string | null;
  status_atualizado_em: string | null; removido_em: string | null; data_workshop?: string | null;
};

// Quem usou um cupom no weevoedu.com (tabela usos_cupom).
export type UsoPonto = { chave: string; codigo: string; nome: string; empresa: string; whatsapp: string; situacao: string; turma: string; usado_em: string | null };

export type ConvidadoPonto = {
  id: string; nome: string; empresa: string; telefone: string; status: string;
  cupom: string;       // cupom pessoal, ou o cupom do ponto de contato que a pessoa usou
  inscrito: boolean;   // usou o cupom (se inscreveu, foi ou faltou)
  veio: boolean;       // foi ao workshop
  data: string | null; // data do workshop (AAAA-MM-DD), quando se sabe
  quando: string | null; // data para o filtro de período: o workshop ou, sem ele, o dia em que usou o cupom
  alerta?: string;     // código usado diferente do cupom do ponto de contato, mas parecido com o nome dele
};

export type LinhaPonto = {
  ponto: string;
  convidados: ConvidadoPonto[];
  inscritos: number;
  foram: number;
  ultimo: string | null; // workshop mais recente em que um convidado esteve
  cupons: CupomPonto[];
  usosCupom: number;     // quantas pessoas usaram o cupom do ponto de contato (incluindo os parecidos)
};

const FORA_DA_LISTA = ["", "Outros", "Verificar"];

// "Convidados_Rai_Firmo_01" -> "convidadosraifirmo01"; "Raí Firmo" -> "raifirmo"
export const soLetras = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

// O código parece ser do ponto de contato (tem o nome dele) sem ser o cupom dele.
export const codigoParecido = (codigo: string, ponto: string) => soLetras(ponto).length >= 5 && soLetras(codigo).includes(soLetras(ponto));

// "07/10" ou "2026-10-07" -> "2026-10-07" (sem ano, usa o ano do uso).
function dataDoUso(u: UsoPonto) {
  const t = u.turma.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  const m = /^(\d{2})\/(\d{2})(?:\/(\d{4}))?$/.exec(t);
  if (m) return `${m[3] || (u.usado_em || "").slice(0, 4) || new Date().getFullYear()}-${m[2]}-${m[1]}`;
  return null;
}

// Uma linha por ponto de contato, com quem ele convidou. O mais recente a levar alguém ao workshop fica no topo.
// Convidado = contato da carteira que recebeu cupom ou já aceitou o convite, mais quem usou o cupom do ponto de contato
// (ou um código parecido com o nome dele, com alerta). Com período (de/até, AAAA-MM-DD), conta só quem tem data nele.
// ligados: códigos de fora ligados a um ponto de contato (código em minúsculas -> ponto), contados como cupom dele.
export function linhasPontos(
  contatos: ContatoPonto[], cuponsPonto: CupomPonto[], responsaveis: string[],
  turmaDoCupom: Map<string, string>, veioEm: Map<string, string>,
  usos: UsoPonto[] = [], conhecidos: Set<string> = new Set(), periodo: { de?: string; ate?: string } = {},
  ligados: Map<string, string> = new Map(),
): LinhaPonto[] {
  const vivos = contatos.filter((c) => !c.removido_em);
  const porId = new Map(vivos.map((c) => [c.id, c]));
  const porTel = new Map<string, ContatoPonto>();
  for (const c of vivos) { const t = c.telefone.replace(/\D/g, ""); if (t.length >= 8) porTel.set(t.slice(-8), c); }
  const nomes = new Set([...responsaveis, ...vivos.map((c) => c.ponto_contato || ""), ...cuponsPonto.map((c) => c.ponto_contato)]);
  const doPonto = new Map<string, CupomPonto>();
  for (const cp of cuponsPonto) if (cp.contato_id) doPonto.set(cp.contato_id, cp);
  // Códigos que já têm dono no sistema: esses nunca entram como "parecidos".
  const comDono = new Set([...conhecidos, ...ligados.keys(), ...cuponsPonto.map((c) => c.codigo.toLowerCase()), ...vivos.filter((c) => c.cupom).map((c) => c.cupom!.toLowerCase())]);
  const filtrar = !!(periodo.de || periodo.ate);
  const noPeriodo = (d: string | null) => !filtrar || (!!d && (!periodo.de || d >= periodo.de) && (!periodo.ate || d <= periodo.ate));

  const convidado = (c: ContatoPonto, cupom: string): ConvidadoPonto => {
    const veio = ETAPAS_VEIO.includes(c.status);
    const turma = cupom ? turmaDoCupom.get(cupom.toLowerCase()) || null : null;
    const data = veio ? c.data_workshop || turma || veioEm.get(c.id)?.slice(0, 10) || c.status_atualizado_em?.slice(0, 10) || null : turma;
    return {
      id: c.id, nome: c.nome, empresa: c.empresa, telefone: c.telefone, status: c.status, cupom, veio, data, quando: data,
      inscrito: veio || ETAPAS_INSCRITO.includes(c.status) || c.status === FALTOU || !!turma,
    };
  };

  const linhas: LinhaPonto[] = [];
  for (const ponto of nomes) {
    if (FORA_DA_LISTA.includes(ponto)) continue;
    const meusCodigos = new Set([...cuponsPonto.filter((c) => c.ponto_contato === ponto).map((c) => c.codigo.toLowerCase()),
      ...[...ligados].filter(([, p]) => p === ponto).map(([k]) => k)]);
    const principal = cuponsPonto.filter((c) => c.ponto_contato === ponto).sort((a, b) => b.numero - a.numero)[0]?.codigo;
    const lista = new Map<string, ConvidadoPonto>();
    for (const c of vivos) {
      if (c.ponto_contato !== ponto) continue;
      if (!c.cupom && !ETAPAS_INTERESSE.includes(c.status) && c.status !== FALTOU && !doPonto.has(c.id)) continue;
      lista.set(c.id, convidado(c, doPonto.get(c.id)?.codigo || c.cupom || ""));
    }
    for (const cp of cuponsPonto) {
      const c = cp.contato_id && cp.ponto_contato === ponto ? porId.get(cp.contato_id) : undefined;
      if (c && !lista.has(c.id)) lista.set(c.id, convidado(c, cp.codigo));
    }
    // Quem usou o cupom do ponto de contato (ou um código parecido com o nome dele).
    let usosCupom = 0;
    for (const u of usos) {
      const cod = u.codigo.toLowerCase();
      const exato = meusCodigos.has(cod);
      if (!exato && (comDono.has(cod) || !codigoParecido(u.codigo, ponto))) continue;
      const tel = u.whatsapp.replace(/\D/g, "");
      const c = tel.length >= 8 ? porTel.get(tel.slice(-8)) : undefined;
      const usadoEm = dataDoUso(u) || u.usado_em?.slice(0, 10) || null;
      // O cupom é compartilhado: a data vem do uso de cada pessoa, não do código.
      const cv = c ? convidado(c, "") : null;
      const base: ConvidadoPonto = cv
        ? { ...cv, cupom: u.codigo, inscrito: true, data: c!.data_workshop || dataDoUso(u) || (cv.veio ? cv.data : null) }
        : { id: `uso:${u.chave}`, nome: u.nome || "Sem nome", empresa: u.empresa, telefone: u.whatsapp, status: `Usou o cupom${u.situacao ? ` (${u.situacao})` : ""}`,
            cupom: u.codigo, inscrito: true, veio: false, data: dataDoUso(u), quando: null };
      base.quando = base.data || usadoEm;
      if (!exato) base.alerta = `Usou o código ${u.codigo}${principal ? `, diferente do cupom ${principal}` : ""}. O nome é parecido: provavelmente é convite de ${ponto}.`;
      const ja = lista.get(base.id);
      lista.set(base.id, ja ? { ...ja, inscrito: true, cupom: u.codigo, quando: ja.quando || base.quando, alerta: ja.alerta || base.alerta } : base);
      usosCupom++;
    }
    const convidados = [...lista.values()].filter((c) => noPeriodo(c.quando)).sort((a, b) =>
      Number(b.veio) - Number(a.veio) || (b.data || "").localeCompare(a.data || "") || Number(b.inscrito) - Number(a.inscrito) || a.nome.localeCompare(b.nome, "pt"));
    if (filtrar && !convidados.length) continue;
    const foram = convidados.filter((c) => c.veio);
    linhas.push({
      ponto, convidados, inscritos: convidados.filter((c) => c.inscrito).length, foram: foram.length,
      ultimo: foram.reduce<string | null>((m, c) => (c.data && (!m || c.data > m) ? c.data : m), null),
      cupons: cuponsPonto.filter((c) => c.ponto_contato === ponto).sort((a, b) => b.numero - a.numero),
      usosCupom: filtrar ? convidados.filter((c) => meusCodigos.has(c.cupom.toLowerCase()) || c.alerta).length : usosCupom,
    });
  }
  return linhas.sort((a, b) =>
    (b.ultimo || "").localeCompare(a.ultimo || "") || b.foram - a.foram || b.convidados.length - a.convidados.length || a.ponto.localeCompare(b.ponto, "pt"));
}

// Data do workshop mais recente em que um convidado do anfitrião esteve presente.
export function ultimoPresente(anfitriaoId: string, convidados: Convidado[], edicoes: Edicao[]): string | null {
  const dataEd = new Map(edicoes.map((e) => [e.id, e.data]));
  return convidados
    .filter((c) => c.anfitriao_id === anfitriaoId && foiPresente(c) && c.edicao_id)
    .reduce<string | null>((m, c) => { const d = dataEd.get(c.edicao_id!) || null; return d && (!m || d > m) ? d : m; }, null);
}

// ---------- agradecimento semanal ----------

// O agradecimento ao parceiro é feito no máximo uma vez por semana, para não ficar repetitivo.
// novos: convidados que foram ao workshop depois do último agradecimento (sem agradecimento ainda: os da última semana).
// pendente: tem novos e já passaram 7 dias do último agradecimento. É quando a linha fica amarela.
export const DIAS_AGRADECIMENTO = 7;
export function agradecimentoPendente(a: Pick<Anfitriao, "contato_id" | "agradecido_em">, convidados: Convidado[], edicoes: Edicao[], hoje = hojeSP()) {
  const dataEd = new Map(edicoes.map((e) => [e.id, e.data]));
  const desde = a.agradecido_em || somarDias(hoje, -DIAS_AGRADECIMENTO);
  const novos = convidados.filter((c) => {
    const d = c.anfitriao_id === a.contato_id && foiPresente(c) && c.edicao_id ? dataEd.get(c.edicao_id) : undefined;
    return !!d && d > desde && d <= hoje;
  });
  const liberado = !a.agradecido_em || diasEntre(a.agradecido_em, hoje) >= DIAS_AGRADECIMENTO;
  return { novos, pendente: liberado && novos.length > 0, proximo: a.agradecido_em ? somarDias(a.agradecido_em, DIAS_AGRADECIMENTO) : null };
}

// ---------- consistência dos anfitriões (Painel) ----------

type ContatoEtapa = { id: string; nome: string; status: string; removido_em?: string | null };

// Anfitriões que aparecem na aba Parceiros > Anfitriões. O contador "Anfitriões (N)" usa esta mesma lista.
export function anfitrioesDaLista<A extends Pick<Anfitriao, "contato_id">>(anfitrioes: A[], porId: Map<string, { removido_em?: string | null }>) {
  return anfitrioes.filter((a) => !porId.get(a.contato_id)?.removido_em);
}

// O que está fora da regra "toda etapa a partir de Anfitrião ativo tem cadastro de anfitrião" (migrações 0017 e 0018):
// contato em etapa de anfitrião sem cadastro; anfitrião ativo sem nenhum cupom; "Já indicou pessoas" sem indicado ligado.
export function verificarConsistencia<C extends ContatoEtapa>(
  contatos: C[], anfitrioes: Anfitriao[], codigos: Pick<Codigo, "anfitriao_id" | "extra">[], convidados: Pick<Convidado, "anfitriao_id" | "etapa">[],
) {
  const cadastrados = new Set(anfitrioes.map((a) => a.contato_id));
  const comCupom = new Set(codigos.filter((c) => !c.extra).map((c) => c.anfitriao_id));
  const comIndicado = new Set(convidados.filter((c) => c.etapa !== "Desistiu").map((c) => c.anfitriao_id));
  const vivos = contatos.filter((c) => !c.removido_em);
  return {
    semCadastro: vivos.filter((c) => ETAPAS_ATIVO.includes(c.status) && !cadastrados.has(c.id)),
    semCupom: anfitrioes.filter((a) => a.situacao === "ativo" && !comCupom.has(a.contato_id)),
    semIndicado: vivos.filter((c) => c.status === "Já indicou pessoas" && !comIndicado.has(c.id)),
  };
}
