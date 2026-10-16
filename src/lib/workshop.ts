// Participantes do workshop no CRM (pedido do Bruno em 14/10/2026): quem teve presença confirmada entra sozinho,
// com os dados do weevoedu.com e o ICP sugerido pela pesquisa da rotina pós-workshop, para o Bruno confirmar.
// Funções puras, testadas em workshop.test.ts.

import { STATUSES, semAcento } from "./regras";

export const PONTO_WORKSHOP = "Walter Danilo"; // decisão do Bruno em 14/10/2026 (antes: Bruno Fernandes)
export const ORIGEM_WORKSHOP = "automático (rotina pós-workshop)";

// ---------- ICP do contato (os mesmos 5 critérios do cadastro de parceiro) ----------

export const ICP_CRITERIOS = [
  { campo: "icp_relacao", rotulo: "Relação recorrente: fala com o dono todo mês" },
  { campo: "icp_carteira", rotulo: "Carteira ativa: 20+ donos de PME" },
  { campo: "icp_ganha_ia", rotulo: "Ganha quando o cliente usa IA" },
  { campo: "icp_nao_vende_ia", rotulo: "Não vende IA nem curso de IA" },
  { campo: "icp_viu_workshop", rotulo: "Já viu o workshop" },
] as const;
export type CampoIcp = (typeof ICP_CRITERIOS)[number]["campo"];

export type IcpContato = Partial<Record<CampoIcp, boolean | null>> & {
  motivos?: Partial<Record<CampoIcp, string>>;
  perfil?: string; // sugestão: "Parceiro", "Cliente" ou ""
  resumo?: string;
  fontes?: string[];
  nota?: string;
  sugerido_em?: string;
  // Para a mensagem de parceria: por que a pessoa tem perfil (frase para o Bruno falar, na 2ª pessoa)
  // e, se houver evidência, algo que ela disse ou fez no workshop ("você comentou sobre...").
  gancho?: string;
  momento?: string;
};

export const icpPontosContato = (icp: IcpContato | null | undefined) => ICP_CRITERIOS.filter((i) => icp?.[i.campo] === true).length;

export type EstadoIcp = "sem" | "sugerido" | "confirmado";
export const estadoIcp = (c: { icp: IcpContato | null; icp_confirmado_em: string | null }): EstadoIcp =>
  c.icp_confirmado_em ? "confirmado" : c.icp ? "sugerido" : "sem";

// Limpa a sugestão que chega da rotina: só aceita os campos conhecidos, com tamanho limitado.
export function limparSugestao(s: Record<string, unknown>, agora: string): IcpContato {
  const out: IcpContato = { motivos: {}, sugerido_em: agora };
  const motivos = (s.motivos && typeof s.motivos === "object" ? s.motivos : {}) as Record<string, unknown>;
  for (const { campo } of ICP_CRITERIOS) {
    const v = s[campo];
    out[campo] = v === true || v === false ? v : null;
    if (typeof motivos[campo] === "string" && motivos[campo]) out.motivos![campo] = String(motivos[campo]).slice(0, 300);
  }
  out.icp_viu_workshop = true; // só recebe sugestão quem esteve no workshop
  out.perfil = s.perfil === "Parceiro" || s.perfil === "Cliente" ? s.perfil : "";
  out.resumo = typeof s.resumo === "string" ? s.resumo.slice(0, 800) : "";
  out.fontes = Array.isArray(s.fontes) ? s.fontes.filter((f) => typeof f === "string" && /^https?:\/\//.test(f)).slice(0, 5).map((f) => String(f).slice(0, 300)) : [];
  return { ...out, ...limparMensagem(s) };
}

// Só a parte da mensagem de parceria (gancho e momento), para completar quem já tem ICP.
export function limparMensagem(s: Record<string, unknown>): Pick<IcpContato, "gancho" | "momento"> {
  const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
  return { gancho: txt(s.gancho, 400), momento: txt(s.momento, 250).replace(/^principalmente quando\s+/i, "").replace(/[.!]+$/, "") };
}

// ---------- mensagem de parceria ----------

export const MENSAGENS = [
  { chave: "audio_longo", rotulo: "Áudio (versão longa)", dica: "Para quem você conversou mais no workshop ou pareceu muito interessado.", envio: "parceria_audio" },
  { chave: "audio_curto", rotulo: "Áudio (versão curta)", dica: "Para quem você conhece menos ou é mais objetivo. Cerca de 40 segundos.", envio: "parceria_audio" },
  { chave: "texto", rotulo: "Texto junto com o áudio", dica: "Mande logo depois do áudio.", envio: null },
  { chave: "lembrete1", rotulo: "1º lembrete", dica: "2 ou 3 dias depois do áudio, se não responder.", envio: "parceria_lembrete1" },
  { chave: "lembrete2", rotulo: "2º lembrete (o último)", dica: "Uns 5 dias depois do 1º lembrete.", envio: "parceria_lembrete2" },
] as const;
export type ChaveMensagem = (typeof MENSAGENS)[number]["chave"];
export type TipoEnvio = "parceria_audio" | "parceria_lembrete1" | "parceria_lembrete2";

// Usado enquanto a migração 0014 não estiver no banco (lá os textos são editáveis).
export const MENSAGENS_PADRAO: Record<ChaveMensagem, string> = {
  audio_longo: `Oi, {primeiro_nome}, tudo bem? Aqui é o Bruno, da Weevo. Antes de tudo, obrigado por ter vindo no workshop, foi muito bom ter você lá.

Te mandei esse áudio porque fiquei com a sensação de que você tem muito o perfil de um projeto que a gente tem aqui, o nosso Programa de Parceiros. {gancho}[[ Principalmente quando {momento}.]]

Funciona assim: o workshop que você fez custa R$ 797. Como parceiro, você pode convidar 3 clientes seus para participar, como um presente seu, sem custo para eles. Quem faz o convite é você, em seu nome. Você chega para o seu cliente com um presente de quase 800 reais, e isso fortalece muito a relação de vocês, porque o cliente sente que você lembrou dele.

E se algum desses clientes decidir fazer a nossa imersão depois, você recebe 10% do valor que ele pagar. A imersão custa R$ 3.997, então são cerca de 400 reais por cliente que fechar. Você não precisa vender nada: você faz o convite, e a gente cuida do resto.

E tem uma outra opção: basta um convidado seu fazer a imersão para você poder escolher, no lugar dos 10% desse cliente, 20% de desconto na sua própria imersão, o que dá cerca de 800 reais. Aí a escolha é sua.

Então, resumindo: você presenteia seus clientes, fortalece a relação com eles e ainda é recompensado se algum deles fizer a imersão, em dinheiro ou com desconto na sua própria imersão. Se fizer sentido para você, me responde aqui que eu te explico o próximo passo. É bem simples. Um abraço!`,
  audio_curto: `Oi, {primeiro_nome}, tudo bem? Aqui é o Bruno, da Weevo. Obrigado por ter vindo no workshop!

Te chamei porque achei que você tem tudo a ver com o nosso Programa de Parceiros. {gancho}

Funciona assim: o workshop custa R$ 797, e como parceiro você pode convidar 3 clientes seus, sem custo para eles. É um presente que você dá, em seu nome.

E se algum deles fizer a nossa imersão depois, você recebe 10% do valor, cerca de 400 reais por cliente, sem precisar vender nada. Ou, se preferir, no lugar dos 10% desse cliente, você fica com 20% de desconto na sua própria imersão, cerca de 800 reais. Basta um convidado comprar.

Se fizer sentido, me responde aqui que eu te explico o próximo passo. Abraço!`,
  texto: "Oi, {primeiro_nome}! Te mandei um áudio rapidinho sobre uma ideia que tive depois do workshop. Acho que tem tudo a ver com você.",
  lembrete1: "Oi, {primeiro_nome}! Conseguiu ouvir o áudio que te mandei? Sei que a rotina é corrida. Se preferir, posso te explicar em 5 minutinhos por ligação. Qual horário fica melhor para você?",
  lembrete2: "Oi, {primeiro_nome}! Não quero te encher de mensagens, então essa é a última sobre o assunto. Só lembrando: você pode presentear 3 clientes seus com o workshop (R$ 797 cada) e recebe 10% do valor de cada imersão que um deles fizer, ou, se preferir, 20% de desconto na sua própria imersão a partir do primeiro que comprar. Se um dia fizer sentido, é só me chamar aqui. Abraço!",
};

export const GANCHO_PADRAO = "Você conversa com muita gente que poderia aproveitar o que a gente mostrou lá.";

const primeiroNome = (nome: string) => {
  const p = nome.trim().split(/\s+/)[0] || "";
  return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
};

// Troca {primeiro_nome}, {gancho} e {momento}. Trecho entre [[ ]] some se algo dentro dele ficou vazio.
export function montarMensagem(texto: string, c: { nome: string; icp: IcpContato | null }) {
  const vars: Record<string, string> = {
    primeiro_nome: primeiroNome(c.nome),
    gancho: c.icp?.gancho?.trim() || GANCHO_PADRAO,
    momento: c.icp?.momento?.trim() || "",
  };
  const trocar = (t: string) => t.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k] : m));
  return trocar(texto.replace(/\[\[([\s\S]*?)\]\]/g, (_, dentro: string) => {
    const usados = [...dentro.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    return usados.some((k) => k in vars && !vars[k]) ? "" : dentro;
  })).replace(/[ \t]+\n/g, "\n").trim();
}

// Quem recebe a mensagem: ICP confirmado com perfil de parceiro (marcado como Parceiro ou 3+ critérios).
export const temPerfilParceiro = (c: { tipo: string; icp: IcpContato | null; icp_confirmado_em: string | null }) =>
  !!c.icp_confirmado_em && (c.tipo === "Parceiro" || icpPontosContato(c.icp) >= 3);

export type Envios = Partial<Record<TipoEnvio, string>>; // data (ISO) em que cada mensagem foi marcada como enviada

// Próximo passo da régua de parceria: áudio, 1º lembrete 2 dias depois, 2º lembrete 5 dias depois do 1º.
export function proximaMensagem(envios: Envios, hoje: string): { tipo: TipoEnvio; dias: number } | null {
  if (!envios.parceria_audio) return { tipo: "parceria_audio", dias: 0 };
  if (!envios.parceria_lembrete1) return { tipo: "parceria_lembrete1", dias: Math.max(0, 2 - diasDesde(envios.parceria_audio, hoje)) };
  if (!envios.parceria_lembrete2) return { tipo: "parceria_lembrete2", dias: Math.max(0, 5 - diasDesde(envios.parceria_lembrete1, hoje)) };
  return null;
}

export const ROTULO_ENVIO: Record<TipoEnvio, string> = { parceria_audio: "áudio", parceria_lembrete1: "1º lembrete", parceria_lembrete2: "2º lembrete" };

// ---------- dados que faltam ----------

const dig = (t: string | null | undefined) => (t || "").replace(/\D/g, "");
export const so8 = (t: string | null | undefined) => dig(t).slice(-8);

// Telefone que não serve para casar nem para chamar: curto, 8 dígitos iguais ou sequência.
export function telefoneValido(t: string | null | undefined) {
  const d = so8(t);
  return d.length === 8 && !/^(\d)\1{7}$/.test(d) && !["12345678", "23456789", "87654321", "01234567"].includes(d);
}

// Dados sem os quais o contato não dá para chamar nem pesquisar: nome completo, WhatsApp e empresa.
export function dadosFaltando(c: { nome: string; telefone: string; empresa: string }) {
  const f: string[] = [];
  if (c.nome.trim().split(/\s+/).filter(Boolean).length < 2) f.push("sobrenome");
  if (!telefoneValido(c.telefone)) f.push("WhatsApp");
  if (!c.empresa.trim() || /^(none|-|—|n\/a|nao tem|não tem)$/i.test(c.empresa.trim())) f.push("empresa");
  return f;
}

// ---------- data do workshop ----------

// "07/10" ou "07/10/2026" ou "2026-10-07" -> "2026-10-07". Sem ano: o ano de hoje, ou o anterior se cair mais de 30 dias no futuro.
export function dataDaTurmaWorkshop(turma: string, hoje: string): string | null {
  const t = (turma || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{2})\/(\d{2})(?:\/(\d{4}))?$/);
  if (!m) return null;
  if (m[3]) return `${m[3]}-${m[2]}-${m[1]}`;
  const ano = Number(hoje.slice(0, 4));
  const data = `${ano}-${m[2]}-${m[1]}`;
  return Date.parse(data) > Date.parse(hoje) + 30 * 864e5 ? `${ano - 1}-${m[2]}-${m[1]}` : data;
}

export const diasDesde = (data: string, hoje: string) => Math.round((Date.parse(hoje.slice(0, 10)) - Date.parse(data.slice(0, 10))) / 864e5);

// Etiqueta do card: quanto mais recente, mais forte a cor (é hora de chamar).
export function etiquetaWorkshop(data: string, hoje: string) {
  const dias = diasDesde(data, hoje);
  const dm = `${data.slice(8, 10)}/${data.slice(5, 7)}`;
  const quando = dias <= 0 ? "hoje" : dias === 1 ? "ontem" : `há ${dias} dias`;
  const classe = dias <= 7 ? "ws-quente" : dias <= 21 ? "ws-morno" : "ws-frio";
  return { texto: `Workshop ${dm} · ${quando}`, classe, dias };
}

// ---------- importação ----------

export type PessoaWorkshop = {
  nome: string;
  whatsapp: string;
  email?: string;
  empresa?: string;
  cargo?: string;
  turma: string; // turma marcada: "07/10" ou "2026-10-07"
  // confirmada = entrou na sala (aba "Acessos ao workshop") em qualquer dia. O questionário prévio não conta como
  // presença (pedido do Bruno em 16/10/2026). "faltou" ficou só por compatibilidade com envios antigos.
  presenca: "confirmada" | "nao_confirmada" | "faltou";
  dia_presenca?: string; // dia em que entrou na sala ("15/10"), quando foi em outra turma
  whatsapp_questionario?: string; // WhatsApp informado no questionário, só para reconhecer a pessoa
  situacao?: string; // como no admin/dash: Pago, Inscrito direto, Boleto gerado...
  cupom?: string; // "Cupom utilizado" no admin/dash (registra quem usou cada código)
  quando?: string; // "Quando" no admin/dash ("13/10 10:57"): hora da inscrição
};

// "13/10 10:57" (sem ano) -> "13/10/2026, 10:57", no formato do CSV do admin/dash. Ano de hoje, ou o anterior se cair no futuro.
export function quandoDoDash(quando: string, hoje: string): string {
  const m = (quando || "").trim().match(/^(\d{2})\/(\d{2})(?:\/(\d{4}))?,?\s+(\d{2}):(\d{2})/);
  if (!m) return "";
  let ano = m[3] ? Number(m[3]) : Number(hoje.slice(0, 4));
  if (!m[3] && `${ano}-${m[2]}-${m[1]}` > hoje) ano--;
  return `${m[1]}/${m[2]}/${ano}, ${m[4]}:${m[5]}`;
}

export type ContatoBase = {
  id: string; nome: string; telefone: string; empresa: string; email: string; cargo: string; status: string;
  data_workshop: string | null; veio_workshop: boolean; removido_em: string | null;
};

export type Acao =
  | { tipo: "criar"; id: string; nome: string; telefone: string; email: string; empresa: string; cargo: string; data_workshop: string; faltando: string[] }
  | { tipo: "atualizar"; id: string; nome: string; campos: Record<string, unknown>; de?: string; para?: string };

export type Revisar = { nome: string; motivo: string };

const PRINCIPAL = STATUSES.slice(0, STATUSES.indexOf("Indicado comprou a imersão") + 1);
const SITUACAO_INSCRITO = /^(pago|inscrito direto)$/i;
const SITUACAO_INTERESSE = /^(boleto gerado|checkout abandonado|aguardando avan[çc]ado|lead qualificado|lead inicial)$/i;

// Etapa para onde a pessoa vai: presença confirmada > pagou ou se inscreveu > começou a inscrição.
export function etapaAlvo(p: PessoaWorkshop, dataTurma: string | null, hoje: string) {
  if (p.presenca === "confirmada" && dataTurma && dataTurma < hoje) return "Foi ao workshop";
  if (SITUACAO_INSCRITO.test((p.situacao || "").trim())) return "Se inscreveu no workshop";
  if (SITUACAO_INTERESSE.test((p.situacao || "").trim())) return "Aceitou o convite";
  return null;
}

const palavras = (n: string) => semAcento(n).replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);

// Casa por nome só quando não há telefone: primeiro nome igual e último sobrenome do CRM presente no nome recebido.
function casarPorNome(nome: string, base: ContatoBase[]) {
  const p = palavras(nome);
  if (p.length < 2) return { achado: null as ContatoBase | null, ambiguo: false };
  const cands = base.filter((c) => {
    const q = palavras(c.nome);
    return q.length >= 2 && q[0] === p[0] && p.includes(q[q.length - 1]);
  });
  return { achado: cands.length === 1 ? cands[0] : null, ambiguo: cands.length > 1 };
}

export function idNovo(nome: string, telefone: string, usados: Set<string>) {
  const slug = palavras(nome).slice(0, 2).join("-") || "sem-nome";
  let id = `${slug}-${so8(telefone).slice(-4) || "ws"}`;
  for (let i = 2; usados.has(id); i++) id = `${slug}-${so8(telefone).slice(-4) || "ws"}-${i}`;
  usados.add(id);
  return id;
}

// Decide o que fazer com cada pessoa vinda do weevoedu.com. Nunca volta etapa, nunca mexe nas saídas
// (Faltou, Não tem interesse, Sem perfil) e só cria contato novo para quem teve presença confirmada.
export function planejarImportacao(pessoas: PessoaWorkshop[], contatos: ContatoBase[], hoje: string) {
  const base = contatos.filter((c) => !c.removido_em);
  const porTel = new Map<string, ContatoBase>();
  for (const c of base) if (telefoneValido(c.telefone) && !porTel.has(so8(c.telefone))) porTel.set(so8(c.telefone), c);
  // Quem foi excluído no CRM não volta: não é atualizado nem recadastrado.
  const excluidos = contatos.filter((c) => c.removido_em);
  const telExcluido = new Set(excluidos.filter((c) => telefoneValido(c.telefone)).map((c) => so8(c.telefone)));
  const usados = new Set(contatos.map((c) => c.id));

  // Mesma pessoa mais de uma vez: fica a de presença confirmada e turma mais recente.
  const peso = (p: PessoaWorkshop) => (p.presenca === "confirmada" ? 2 : p.presenca === "faltou" ? 0 : 1);
  const unicas = new Map<string, PessoaWorkshop & { data: string | null }>();
  for (const p of pessoas) {
    if (!p || typeof p.nome !== "string") continue;
    // Quem foi em outro dia conta com a data em que entrou na sala.
    const data = dataDaTurmaWorkshop(p.presenca === "confirmada" && p.dia_presenca ? p.dia_presenca : p.turma, hoje);
    const chave = telefoneValido(p.whatsapp) ? so8(p.whatsapp) : `nome:${palavras(p.nome).join(" ")}`;
    const antes = unicas.get(chave);
    if (!antes || peso(p) > peso(antes) || (peso(p) === peso(antes) && (data || "") > (antes.data || ""))) unicas.set(chave, { ...p, data });
  }

  const acoes: Acao[] = [];
  const revisar: Revisar[] = [];
  for (const p of unicas.values()) {
    const nome = p.nome.trim().replace(/\s+/g, " ");
    const alvo = etapaAlvo(p, p.data, hoje);
    let c = telefoneValido(p.whatsapp) ? porTel.get(so8(p.whatsapp)) : undefined;
    if (!c && !telefoneValido(p.whatsapp)) {
      const n = casarPorNome(nome, base);
      if (n.ambiguo) { revisar.push({ nome, motivo: "sem WhatsApp e com mais de um contato de nome parecido no CRM" }); continue; }
      c = n.achado || undefined;
    }
    if (!c && (telefoneValido(p.whatsapp) ? telExcluido.has(so8(p.whatsapp)) : !!casarPorNome(nome, excluidos).achado)) continue;

    if (p.presenca === "faltou" && c && PRINCIPAL.indexOf(c.status) >= PRINCIPAL.indexOf("Foi ao workshop"))
      revisar.push({ nome, motivo: `marcado como ausente na turma ${p.turma}, mas está em "${c.status}"` });

    if (!c) {
      if (alvo !== "Foi ao workshop" || !p.data) continue;
      const telefone = (p.whatsapp || "").trim();
      const novo = { nome: nome || "Sem nome", telefone, email: (p.email || "").trim().toLowerCase(), empresa: (p.empresa || "").trim(), cargo: (p.cargo || "").trim() };
      acoes.push({ tipo: "criar", id: idNovo(novo.nome, telefone, usados), ...novo, data_workshop: p.data, faltando: dadosFaltando(novo) });
      continue;
    }

    const campos: Record<string, unknown> = {};
    if (!c.email && p.email) campos.email = p.email.trim().toLowerCase();
    if (!c.cargo && p.cargo) campos.cargo = p.cargo.trim();
    if (!c.empresa && p.empresa) campos.empresa = p.empresa.trim();
    if (!telefoneValido(c.telefone) && telefoneValido(p.whatsapp)) campos.telefone = p.whatsapp.trim();
    if (alvo === "Foi ao workshop" && p.data) {
      if (!c.data_workshop || p.data > c.data_workshop) campos.data_workshop = p.data;
      if (!c.veio_workshop) campos.veio_workshop = true;
    }
    let para: string | undefined;
    const atual = PRINCIPAL.indexOf(c.status);
    if (alvo && atual >= 0 && PRINCIPAL.indexOf(alvo) > atual) para = alvo;
    else if (alvo && atual < 0 && alvo === "Foi ao workshop")
      revisar.push({ nome, motivo: `teve presença confirmada, mas está em "${c.status}" (não mudei)` });
    if (para) campos.status = para;
    if (Object.keys(campos).length) acoes.push({ tipo: "atualizar", id: c.id, nome: c.nome, campos, de: para ? c.status : undefined, para });
  }
  return { acoes, revisar };
}
