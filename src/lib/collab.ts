// Regras do CRM novo do Workshop em Collab (POP-COL-001 v1.11, 08/12/2026).
// Etapas, passo a passo, prazos e alertas vêm do POP. As mensagens vêm da tabela collab_mensagens
// (as mesmas da planilha): nada de texto inventado aqui.

export type EtapaId =
  | "a_abordar" | "abordado" | "reuniao" | "acordo" | "kit" | "presenca" | "workshop" | "pos" | "concluido" | "depois" | "descartado";

export type Link = { rotulo: string; url: string };
// pop: etapa do POP-COL-001 a que o passo pertence (quando a coluna cobre mais de uma; senão, a da coluna).
export type PopId = number | "5-A" | "5-B"; // etapas do POP (a v1.11 criou a 5-A e a 5-B)
export type Passo = { id: string; texto: string; dono?: string; pop?: PopId };
export type Etapa = {
  id: EtapaId;
  nome: string;
  pop: string; // etapa do POP
  dono: string;
  prazo: string;
  pronto: string; // "Pronto quando"
  passos: Passo[];
  links: Link[];
  atencao?: string[];
};

const PLANILHA = "https://docs.google.com/spreadsheets/d/1ObaGMZkQWfwQGVVaW_R-UcT2r2_Eed8CHQPaHSBip50/edit";
export const LINKS = {
  baseDePerfis: { rotulo: "Base de perfis (planilha)", url: `${PLANILHA}#gid=108` },
  porSegmento: { rotulo: "Parceiros por segmento (planilha)", url: `${PLANILHA}#gid=109` },
  registro: { rotulo: "Registro e mensagens padrão (planilha)", url: `${PLANILHA}#gid=111` },
  decks: { rotulo: "Decks da motivação (Drive)", url: "https://drive.google.com/drive/folders/1E08f7bVi2y7tFiq7n9oLO2U0WgA9srfF?usp=drive_link" },
  skillKit: { rotulo: "Skill kit-workshop-collab", url: "https://docs.google.com/document/d/1rpAZkX1YJ6e9kg4UM4Bi3FAAiyg-N_6f-4PJcs0S9Gs/edit" },
  cupom: { rotulo: "weevoedu.com/cupom", url: "https://weevoedu.com/cupom" },
  percepcoes: { rotulo: "Formulário Percepções do parceiro", url: "https://docs.google.com/forms/d/1UrSpNV1kJq8Q4b4edeaPHXf7u_dNeprmfSEpkh5aunk/edit" },
} satisfies Record<string, Link>;

// Responsável pelo processo (DRI do POP v1.11). Já vem preenchido em "Quem aborda" nos cards novos.
export const DONO = "Márcio";
// Mínimo de inscritos do plano B (alerta D-7, passo d7 e selo verde de inscritos no card). Único lugar do número.
export const MINIMO_INSCRITOS = 20;
// Em aberto (15/12/2026): NTW e Braga e Dantas combinaram 15 antes da v1.11 e o POP não diz se a regra nova vale para eles.
// Até a decisão, a 1ª collab deles segue com 15. Decidiu que vale 20? Apague esta exceção.
const MINIMO_ANTIGO = 15;
const COM_MINIMO_ANTIGO = /\bntw\b|\bbraga\s*(e|&)\s*dantas\b/i;
export const minimoDoCard = (p: Pick<Parceiro, "nome" | "empresa" | "rodada">) =>
  (p.rodada || 1) === 1 && COM_MINIMO_ANTIGO.test(`${p.empresa} · ${p.nome}`) ? MINIMO_ANTIGO : MINIMO_INSCRITOS;

export const ETAPAS: Etapa[] = [
  {
    id: "a_abordar", nome: "Parceiros a abordar", pop: "Etapas 1 a 3", dono: "Márcio",
    prazo: "1ª mensagem até 2 dias úteis depois de aprovar",
    pronto: "1ª mensagem enviada no WhatsApp pessoal.",
    passos: [
      { id: "motivacao", texto: "Motivação marcada: A descobrir, Dinheiro, Status ou Social", pop: 1 },
      { id: "icp", texto: "Estudo de ICP (perfil de cliente ideal) feito e confirmado pelo Walter ou pelo Raí", dono: "Márcio + Walter ou Raí", pop: 2 },
      { id: "forma", texto: "Escolher a forma de abordagem (mensagem padrão) e quem aborda", pop: 3 },
      { id: "enviar", texto: "Enviar a 1ª mensagem pelo WhatsApp pessoal, abrindo conversa. A data do workshop fica para o 2º contato", pop: 3 },
    ],
    links: [LINKS.baseDePerfis, LINKS.porSegmento, LINKS.registro],
    atencao: ["Contrapartida financeira não abre conversa. Para perfil Status ou Social, ela pode ofender."],
  },
  {
    id: "abordado", nome: "Abordado · aguardando resposta", pop: "Etapa 3", dono: "Márcio",
    prazo: "Respondeu? Retornar em minutos no horário comercial",
    pronto: "Parceiro aceitou a reunião de fechamento.",
    passos: [
      { id: "respondeu", texto: "Registrar a resposta do parceiro" },
      { id: "deck", texto: "Usar o deck da motivação dele (4 versões)" },
      { id: "como_funciona", texto: "Mandar como funciona o Workshop em Collab, se ele quiser saber mais" },
      { id: "reuniao_aceita", texto: "Parceiro aceitou a reunião de fechamento" },
    ],
    links: [LINKS.registro, LINKS.decks],
    atencao: ["Todo contato termina com o próximo passo e a data."],
  },
  {
    id: "reuniao", nome: "Reunião de fechamento", pop: "Etapa 4", dono: "Márcio",
    prazo: "Data fechada até 7 dias depois do sim; D0 a pelo menos 15 dias",
    pronto: "Parceiro escolheu a data e a contrapartida.",
    passos: [
      { id: "sala_livre", texto: "Antes da reunião, checar a sala livre na agenda da sede" },
      { id: "duas_datas", texto: "Sugerir 2 opções de data com sala livre" },
      { id: "conduzir", texto: "Conduzir a reunião de fechamento" },
      { id: "escolheu", texto: "Parceiro escolheu a data e a contrapartida financeira (10% de comissão ou 20% de crédito em qualquer produto da Weevo)" },
    ],
    links: [LINKS.registro],
    atencao: [
      "Prometer só o que está no cardápio aprovado. Condição fora dele só depois de aprovada pelo Raí.",
      "Comissão (10%) ou crédito (20%): os dois sobre o valor total da compra dos indicados. Exemplo: fecharam R$ 10.000, o parceiro recebe R$ 1.000 em comissão ou R$ 2.000 em crédito.",
      "O crédito vale para qualquer produto da Weevo, inclusive a Plataforma. A comissão conta o que fechar até D+60 e é paga em D+60, na forma combinada com o parceiro.",
    ],
  },
  {
    id: "acordo", nome: "Acordo fechado", pop: "Etapa 4", dono: "Márcio",
    prazo: "Sala reservada no mesmo dia da reunião",
    pronto: "Parceiro assinou o acordo. Sala reservada na agenda da sede.",
    passos: [
      { id: "sala", texto: "Reservar a sala na agenda da sede no mesmo dia" },
      { id: "resumo", texto: "Mandar o acordo por escrito para o parceiro assinar: data, local, meta de 20 a 25 convidados, contrapartidas" },
      { id: "data_registrada", texto: "Registrar a data da collab" },
      { id: "assinou", texto: "Parceiro assinou o acordo" },
    ],
    links: [LINKS.registro],
    atencao: ["Nada se divulga antes do acordo assinado."],
  },
  {
    id: "kit", nome: "Kit e convites", pop: "Etapas 5, 5-A e 5-B", dono: "Márcio + Vinícius Godoy + Marketing + parceiro",
    prazo: "Kit até 2 dias úteis depois do acordo; convites até D-10",
    pronto: "Kit entregue e inscritos com o cupom aparecendo no sistema.",
    passos: [
      { id: "cupom", texto: "Cupom CONVIDADO_[EMPRESA], 100% de desconto, ativo em weevoedu.com/cupom", dono: "Márcio" },
      { id: "lp", texto: "Landing page weevoedu.com/[empresa] no ar, com inscrição teste", dono: "Vinícius Godoy" },
      { id: "skill", texto: "Rodar a skill /kit-workshop-collab (flyer, mensagens e divulgação do grupo)", dono: "Márcio" },
      { id: "testar", texto: "Testar o link antes de liberar" },
      { id: "alinhamento", texto: "Mandar a mensagem de alinhamento e esperar o parceiro confirmar o combinado" },
      { id: "kit_entregue", texto: "Mandar o kit: flyer, modelo de convite e modelo de lembrete D-7" },
      { id: "parcial", texto: "Enviar a parcial de inscritos ao parceiro todo dia, até o D0", dono: "Márcio" },
      { id: "grupo_inscritos", texto: "Criar o grupo do WhatsApp com o parceiro e os inscritos", dono: "Márcio", pop: "5-A" },
      { id: "divulgacao", texto: "Enviar a divulgação no grupo: texto, flyer e data", dono: "Márcio", pop: "5-A" },
      { id: "pergunta_ia", texto: "D-10: perguntar no grupo \"qual tarefa você quer resolver com IA?\" e anotar as respostas", dono: "Márcio", pop: "5-A" },
      { id: "envios_grupo", texto: "Mandar de 2 a 3 envios por semana no grupo até o D0, com vídeos curtos de casos reais, só de quem autorizou", dono: "Márcio", pop: "5-A" },
      { id: "comando_ia", texto: "D-10: entregar ao parceiro um comando de IA pronto para o ramo dele", dono: "Márcio", pop: "5-B" },
      { id: "videos_parceiro", texto: "Mandar ao parceiro os vídeos curtos, para ele encaminhar a quem ainda não se inscreveu", dono: "Márcio", pop: "5-B" },
      { id: "roteiro_palco", texto: "D-5: entregar o roteiro dos 10 minutos de palco, se combinado", dono: "Márcio", pop: "5-B" },
    ],
    links: [LINKS.skillKit, LINKS.cupom],
    atencao: [
      "Todo convite leva data, hora e um botão de ação só.",
      "\"25 vagas\" só se for o número real. Nada de \"últimas vagas\". Cliente citado só com autorização.",
      "Weevo não fala com o convidado antes da inscrição. O convite é do parceiro.",
    ],
  },
  {
    id: "presenca", nome: "Confirmar presença", pop: "Etapa 6", dono: "SDR + Márcio",
    prazo: "D-7 e D-1",
    pronto: "Lista final de presença enviada ao Márcio.",
    passos: [
      { id: "regua", texto: "SDR roda a régua de presença com os inscritos", dono: "SDR" },
      { id: "parcial_presenca", texto: "Seguir enviando a parcial de inscritos ao parceiro todo dia, até o D0", dono: "Márcio" },
      { id: "d7", texto: `D-7: contar inscritos. Menos de ${MINIMO_INSCRITOS}: acionar o plano B com o parceiro`, dono: "Márcio" },
      { id: "img_d7", texto: "D-7: mandar a imagem \"Faltam 7 dias\" com a mensagem no grupo só com o parceiro" },
      { id: "d1", texto: "D-1: ligação da véspera", dono: "SDR" },
      { id: "img_d1", texto: "D-1: mandar a imagem \"É amanhã\" com a mensagem no grupo com os inscritos" },
      { id: "lista", texto: "Lista final de presença enviada ao Márcio" },
    ],
    links: [],
    atencao: [`Plano B: menos de ${MINIMO_INSCRITOS} inscritos, a Weevo abre a turma para outros participantes e o parceiro mantém todos os benefícios do acordo.`],
  },
  {
    id: "workshop", nome: "Workshop (D0)", pop: "Etapa 7", dono: "Equipe Weevo",
    prazo: "D0",
    pronto: "Walter no grupo com o parceiro. Presença registrada. Material do post separado.",
    passos: [
      { id: "img_d0", texto: "D0: mandar a imagem \"É hoje\" com a mensagem no grupo com os inscritos" },
      { id: "walter_grupo", texto: "Colocar o Walter no grupo do WhatsApp com o parceiro", dono: "Márcio" },
      { id: "palco", texto: "Palco de 10 min do parceiro, se combinado" },
      { id: "fotos", texto: "Tirar as fotos e gravar os vídeos para o post collab", dono: "Marketing do Grupo SB" },
      { id: "presenca", texto: "Registrar a presença" },
    ],
    links: [],
  },
  {
    id: "pos", nome: "Pós-workshop", pop: "Etapa 8", dono: "Walter + Márcio + Marketing",
    prazo: "Relatório D+1; ligação até 48h; sessões até D+7",
    pronto: "Relatório enviado, post publicado e planilha atualizada.",
    passos: [
      { id: "relatorio", texto: "D+1: enviar o relatório ao parceiro (inscritos e presentes, com número real)", dono: "Márcio" },
      { id: "post_agradecimento", texto: "D+1: pedir o post de agradecimento ao Marketing (publicar até D+3, com a etiqueta e a logo do parceiro nas fotos)", dono: "Márcio" },
      { id: "ligacao", texto: "Ligar para os convidados em até 48h", dono: "Walter" },
      { id: "sessoes", texto: "Sessões de 1h com cada convidado até D+7", dono: "Walter" },
      { id: "percepcoes", texto: "Coletar as percepções do parceiro (formulário)", dono: "Márcio" },
      { id: "repete", texto: "Perguntar se repete e se indica outro parceiro", dono: "Márcio" },
      { id: "resumo_tarefas", texto: "Entregar ao parceiro o resumo das tarefas que os clientes dele querem resolver, sem nomes", dono: "Márcio" },
      { id: "d30", texto: "D+30: atualizar o relatório com sessões, fechamentos e comissão ou crédito gerado", dono: "Márcio" },
    ],
    links: [LINKS.percepcoes],
  },
  {
    id: "concluido", nome: "Concluído", pop: "", dono: "", prazo: "", pronto: "", passos: [], links: [],
  },
  {
    // Fora da sequência do POP, como "Não seguiu": o parceiro não disse não, só pediu para falar mais tarde.
    id: "depois", nome: "Pediu para colocar para depois", pop: "", dono: "Márcio", prazo: "", pronto: "", passos: [], links: [],
  },
  {
    id: "descartado", nome: "Não seguiu", pop: "", dono: "", prazo: "", pronto: "", passos: [], links: [],
    atencao: ["Quem pediu para não receber mais contato sai da lista na hora."],
  },
];

export const ETAPA = Object.fromEntries(ETAPAS.map((e) => [e.id, e])) as Record<EtapaId, Etapa>;
// Ordem do funil ("Pediu para colocar para depois" e "Não seguiu" ficam de fora: não são um passo à frente).
export const ORDEM: EtapaId[] = ["a_abordar", "abordado", "reuniao", "acordo", "kit", "presenca", "workshop", "pos", "concluido"];
// Etapas do POP-COL-001 (tabela "03 As etapas") que cada coluna do CRM cobre. Mostradas no card, com os links.
export const POP_DA_ETAPA: Record<EtapaId, PopId[]> = {
  a_abordar: [1, 2, 3], abordado: [3], reuniao: [4], acordo: [4], kit: [5, "5-A", "5-B"], presenca: [6], workshop: [7], pos: [8],
  concluido: [8], depois: [], descartado: [],
};
// Checklist editável do card (migração 0030): para cada etapa que a pessoa mudou, a lista de itens daquele card.
// Chave "<coluna>:<etapa do POP>". Etapa sem chave usa o checklist padrão do POP.
export type ItensChecklist = Record<string, Passo[]>;
export const chaveItens = (etapa: EtapaId, n: PopId) => `${etapa}:${n}`;

// Ao editar um checklist, o card guarda uma cópia da lista inteira. Os textos da v1.10 que mudaram na v1.11 são trocados
// ao mostrar, para o card não continuar prometendo a condição antiga. Texto escrito pela pessoa fica como está.
const TEXTOS_V110: Record<string, string> = {
  escolheu: "Parceiro escolheu a data e a contrapartida financeira (10% de comissão ou 20% de desconto na Imersão)",
  resumo: "Mandar o acordo por escrito para o parceiro assinar: data, local, meta de 15 a 25 convidados, contrapartidas",
  skill: "Rodar a skill /kit-workshop-collab (flyer, mensagens, briefing)",
  grupo_inscritos: "Criar o grupo do WhatsApp com os inscritos",
  post: "Marketing publicou o post de divulgação (até D-10)", // saiu na v1.11
  d7: "D-7: contar inscritos. Menos de 15: acionar o plano B com o parceiro",
  lista: "Lista final de presença enviada ao Bruno",
  fotos: "Registrar fotos e vídeo para o post collab",
  post_agradecimento: "D+1: pedir o post de agradecimento ao Marketing (publicar até D+3)",
  d30: "D+30: atualizar o relatório com sessões, fechamentos e comissão ou desconto gerado",
};
function atualizarCopia(lista: Passo[], padrao: Passo[]): Passo[] {
  return lista.flatMap((s) => {
    const novo = padrao.find((x) => x.id === s.id);
    const antigo = TEXTOS_V110[s.id] === s.texto;
    if (!novo) return antigo ? [] : [s];
    return [{ ...s, texto: antigo ? novo.texto : s.texto, ...(novo.dono ? { dono: novo.dono } : {}) }];
  });
}

// Passos da coluna agrupados pela etapa do POP (ordem do POP). Coluna fora do POP: lista vazia.
// Com os itens do card, usa a lista que a pessoa editou no lugar da padrão.
export function passosPorPop(etapa: EtapaId, itens?: ItensChecklist | null): { n: PopId; passos: Passo[]; editado: boolean }[] {
  const numeros = POP_DA_ETAPA[etapa] || [];
  const passos = ETAPA[etapa]?.passos || [];
  const copia = (n: PopId) => itens?.[chaveItens(etapa, n)];
  // Passo que mudou de etapa no POP (o grupo foi da 5 para a 5-A) e já está na cópia do card: não aparece duas vezes.
  const jaNaCopia = (id: string, menos: PopId) => numeros.some((n) => n !== menos && Array.isArray(copia(n)) && copia(n)!.some((s) => s.id === id));
  return numeros.map((n) => {
    const proprio = copia(n);
    return Array.isArray(proprio)
      ? { n, passos: atualizarCopia(proprio, passos), editado: true }
      : { n, passos: passos.filter((s) => (s.pop ?? numeros[0]) === n && !jaNaCopia(s.id, n)), editado: false };
  });
}
// Todos os itens do checklist do card na coluna em que ele está.
export const passosDoCard = (p: Parceiro) => passosPorPop(p.etapa, p.checklist_itens).flatMap((g) => g.passos);

export type MudancaItem =
  | { tipo: "adicionar"; texto: string }
  | { tipo: "editar"; id: string; texto: string }
  | { tipo: "remover"; id: string }
  | { tipo: "padrao" };
// Aplica uma mudança no checklist de uma etapa do card e devolve os itens novos (sem mexer nos antigos).
// Item do POP editado mantém o id: o que já estava marcado continua marcado.
export function mudarItens(itens: ItensChecklist | null | undefined, etapa: EtapaId, n: PopId, m: MudancaItem, novoId = () => `x_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`): ItensChecklist {
  const out: ItensChecklist = { ...(itens || {}) };
  const chave = chaveItens(etapa, n);
  const padrao = passosPorPop(etapa).find((g) => g.n === n)?.passos || [];
  if (m.tipo === "padrao") { delete out[chave]; return out; }
  let lista = (passosPorPop(etapa, itens).find((g) => g.n === n)?.passos || []).map((s) => ({ ...s }));
  if (m.tipo === "adicionar") {
    const texto = m.texto.trim();
    if (!texto) return out;
    lista.push({ id: novoId(), texto });
  } else if (m.tipo === "editar") {
    const texto = m.texto.trim();
    if (!texto) return out;
    lista = lista.map((s) => (s.id === m.id ? { ...s, texto } : s));
  } else {
    lista = lista.filter((s) => s.id !== m.id);
  }
  // Voltou a ficar igual ao POP: não guarda nada.
  const igual = lista.length === padrao.length && lista.every((s, i) => s.id === padrao[i].id && s.texto === padrao[i].texto);
  if (igual) delete out[chave]; else out[chave] = lista.map(({ pop: _pop, ...s }) => s);
  return out;
}

// Etapas que saem da sequência: a planilha nunca tira o parceiro delas.
export const FORA_DA_SEQUENCIA: EtapaId[] = ["depois", "descartado"];
// Meta do topo do funil (tabela collab_ajustes, chave "meta"; migração 0028). Editável na tela.
export type Meta = { quantidade: number; ate: string };
export const META_PADRAO: Meta = { quantidade: 3, ate: "2026-12-23" };
export function lerMeta(valor: unknown): Meta {
  const v = (valor || {}) as Partial<Meta>;
  const q = Math.round(Number(v.quantidade));
  const ate = typeof v.ate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.ate) ? v.ate : META_PADRAO.ate;
  return { quantidade: Number.isFinite(q) && q > 0 ? q : META_PADRAO.quantidade, ate };
}
export const MOTIVACOES = ["A descobrir", "Dinheiro", "Status", "Social"] as const;
export const CONTRAPARTIDAS: readonly string[] = ["10% de comissão", "20% de crédito em qualquer produto da Weevo"];
// Card com a condição da v1.10 (20% de desconto na Imersão): ela continua aparecendo, marcada, até alguém trocar.
export const contrapartidaAntiga = (c: string) => !!c && !CONTRAPARTIDAS.includes(c);

export type Parceiro = {
  id: string; nome: string; empresa: string; whatsapp: string; segmento: string; motivacao: string; quem_aborda: string;
  forma_abordagem: string; etapa: EtapaId; etapa_desde: string; resposta: string; abordado_em: string | null;
  data_collab: string | null; hora_collab: string; contrapartida: string; cupom: string; lp_url: string;
  inscritos: number | null; presentes: number | null; observacao: string; por_que: string; nota: number | null;
  checklist: Record<string, string>; motivo_saida: string; origem: string; criado_em: string; atualizado_em: string; atualizado_por: string;
  // Repetição (migração 0029): rodada 1 na primeira collab; repete_de = card da collab anterior.
  rodada?: number; repete_de?: string | null;
  // Checklist editado neste card (migração 0030). Sem a etapa aqui: checklist padrão do POP.
  checklist_itens?: ItensChecklist;
  // Parceiro padrão (migração 0031): quando virou padrão. Vazio = não é padrão.
  padrao_desde?: string | null;
  // Interno ou externo (migração 0032). Vazio = ainda não classificado.
  padrao_tipo?: TipoPadrao | null;
  // Cupons que representam o parceiro (migração 0033). Pode ser mais de um.
  cupons?: string[];
  // Datas do sim à reunião e do acordo fechado (migração 0034). Vazio ou sem a migração: "sem registro".
  sim_em?: string | null;
  acordo_em?: string | null;
  // Dia e hora da reunião de fechamento (migração 0035). Com a data de hoje, entra no topo da Rotina.
  reuniao_data?: string | null;
  reuniao_hora?: string;
  // O que as imagens de divulgação precisam (migração 0036). hora_inicio e hora_fim substituem hora_collab, que fica no
  // banco só como cópia antiga (use horaInicio(p), que cai nela enquanto a 0036 não foi aplicada).
  artigo?: "" | "A" | "O"; logo_url?: string; instagram?: string; site?: string; hora_inicio?: string; hora_fim?: string;
};
export type Mensagem = { id: number; forma: string; etapa: string; texto: string; padrao: boolean; ordem: number };

// "Repetir" num card concluído: card novo da mesma pessoa para a próxima collab. Leva os dados de contato e o
// combinado; data, inscritos, presença, passo a passo e observação começam do zero. Começa na reunião de fechamento
// (o parceiro já é conhecido: o próximo passo é escolher a data).
export function dadosDaRepeticao(p: Parceiro): Partial<Parceiro> {
  return {
    nome: p.nome, empresa: p.empresa, whatsapp: p.whatsapp, segmento: p.segmento, motivacao: p.motivacao,
    quem_aborda: p.quem_aborda, forma_abordagem: p.forma_abordagem, contrapartida: contrapartidaAntiga(p.contrapartida) ? "" : p.contrapartida, cupom: p.cupom,
    lp_url: p.lp_url, nota: p.nota, por_que: p.por_que, etapa: "reuniao", origem: "sistema",
    rodada: (p.rodada || 1) + 1, repete_de: p.id,
  };
}

// ---------- Dados da divulgação (migração 0036) ----------
export const ARTIGOS = ["A", "O"] as const;
export const horaInicio = (p: Pick<Parceiro, "hora_inicio" | "hora_collab">) => (p.hora_inicio || p.hora_collab || "").trim();
// "https://instagram.com/empresa/", "instagram.com/empresa?igsh=x", "@empresa" ou "empresa" → "@empresa".
export function normalizarInstagram(t: string) {
  const s = (t || "").trim();
  if (!s) return "";
  const m = /instagram\.com\/([^/?#\s]+)/i.exec(s);
  const nome = (m ? m[1] : s).replace(/^@+/, "").replace(/\/+$/, "").trim();
  return nome ? "@" + nome : "";
}
// "empresa.com.br" → "https://empresa.com.br". Já com http(s), fica como está.
export function normalizarSite(t: string) {
  const s = (t || "").trim();
  if (!s) return "";
  return /^https?:\/\//i.test(s) ? s : "https://" + s.replace(/^\/+/, "");
}
// O que a etapa 04 Acordo fechado pede preenchido para as imagens de divulgação. Vazio = nada falta.
export function faltaNoAcordo(p: Parceiro): string[] {
  const campos: [string, unknown][] = [
    ["empresa", p.empresa?.trim()], ["artigo", p.artigo], ["data", p.data_collab], ["hora de início", horaInicio(p)],
    ["hora de fim", p.hora_fim?.trim()], ["cupom", p.cupom?.trim()], ["landing page", p.lp_url?.trim()], ["logo", p.logo_url?.trim()],
  ];
  return campos.filter(([, v]) => !v).map(([n]) => n);
}
export const textoFaltaNoAcordo = (falta: string[]) => `Falta preencher: ${falta.join(", ")}.`;

export function proximaEtapa(e: EtapaId): EtapaId | null {
  const i = ORDEM.indexOf(e);
  return i >= 0 && i < ORDEM.length - 1 ? ORDEM[i + 1] : null;
}

// ---------- Mensagens ----------
export function primeiroNome(n: string) {
  const t = (n || "").trim().split(/\s+/)[0] || "";
  return t && (t === t.toUpperCase() || t === t.toLowerCase()) ? t[0].toUpperCase() + t.slice(1).toLowerCase() : t;
}

// {nome} e {remetente} entram sozinhos, como na planilha.
export function montarMensagem(texto: string, p: Pick<Parceiro, "nome" | "quem_aborda">) {
  return texto.replace(/\{nome\}/g, primeiroNome(p.nome)).replace(/\{remetente\}/g, p.quem_aborda || DONO);
}

// Mensagens da etapa, com a padrão (ou a escolhida no card) primeiro.
export function mensagensDaEtapa(lista: Mensagem[], etapa: EtapaId, escolhida = "") {
  const daEtapa = lista.filter((m) => m.etapa === etapa);
  const peso = (m: Mensagem) => (m.forma === escolhida ? 0 : m.padrao ? 1 : 2);
  return [...daEtapa].sort((a, b) => peso(a) - peso(b) || a.ordem - b.ordem);
}

export function digitosWhats(t: string) {
  const d = (t || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("55") && d.length >= 12) return d;
  if (d.length === 10 || d.length === 11) return "55" + d;
  return d;
}
export function linkWhats(telefone: string, msg: string) {
  const d = digitosWhats(telefone);
  return d ? `https://wa.me/${d}?text=${encodeURIComponent(msg)}` : "";
}

// ---------- Datas e alertas (POP, seção 09) ----------
const DIA = 86400000;
export function hojeISO(agora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
}
const paraData = (iso: string) => new Date(iso.slice(0, 10) + "T12:00:00Z");
export function diasAte(iso: string, agora = new Date()) {
  return Math.round((paraData(iso).getTime() - paraData(hojeISO(agora)).getTime()) / DIA);
}
// Dias úteis (segunda a sexta) entre a data e hoje.
export function diasUteisDesde(iso: string, agora = new Date()) {
  let d = paraData(iso);
  const fim = paraData(hojeISO(agora));
  let n = 0;
  while (d < fim) {
    d = new Date(d.getTime() + DIA);
    const s = d.getUTCDay();
    if (s !== 0 && s !== 6) n++;
  }
  return n;
}
export function rotuloD(iso: string | null, agora = new Date()) {
  if (!iso) return "";
  const n = diasAte(iso, agora);
  return n === 0 ? "D0 (hoje)" : n > 0 ? `D-${n}` : `D+${-n}`;
}

export type Alerta = { nivel: "atencao" | "risco"; texto: string };
const feito = (p: Parceiro, id: string) => !!p.checklist?.[id];

export function alertas(p: Parceiro, agora = new Date()): Alerta[] {
  const out: Alerta[] = [];
  const desde = p.etapa_desde || p.criado_em;
  const uteis = desde ? diasUteisDesde(desde, agora) : 0;
  const d = p.data_collab ? diasAte(p.data_collab, agora) : null;
  switch (p.etapa) {
    case "a_abordar":
      if (uteis >= 2) out.push({ nivel: "risco", texto: `Sem 1ª mensagem há ${uteis} dias úteis` });
      break;
    case "reuniao":
      // O "sim" à reunião abre o prazo de 7 dias para fechar a data.
      if (desde && -diasAte(desde, agora) >= 7 && !p.data_collab) out.push({ nivel: "risco", texto: "Acordo sem data há 7 dias ou mais" });
      break;
    case "acordo":
      if (p.data_collab && !feito(p, "sala")) out.push({ nivel: "risco", texto: "Data fechada sem sala reservada" });
      if (!p.data_collab) out.push({ nivel: "atencao", texto: "Falta registrar a data da collab" });
      if (d !== null && d < 15) out.push({ nivel: "atencao", texto: "Workshop a menos de 15 dias" });
      break;
    case "kit":
      if (uteis >= 2 && !feito(p, "kit_entregue")) out.push({ nivel: "risco", texto: "Kit não entregue 2 dias úteis depois do acordo" });
      // Só cobra de quem tem o passo no checklist (o card pode ter um checklist editado sem ele).
      if ((p.inscritos ?? 0) > 0 && !feito(p, "grupo_inscritos") && passosDoCard(p).some((s) => s.id === "grupo_inscritos")) out.push({ nivel: "risco", texto: "Inscritos sem grupo no WhatsApp" });
      if ((p.inscritos ?? 0) > 0 && feito(p, "grupo_inscritos") && !feito(p, "divulgacao") && passosDoCard(p).some((s) => s.id === "divulgacao")) out.push({ nivel: "risco", texto: "Grupo dos inscritos sem a divulgação" });
      if (d !== null && d <= 7 && (p.inscritos ?? 0) < minimoDoCard(p)) out.push({ nivel: "risco", texto: `D-7 com menos de ${minimoDoCard(p)} inscritos: plano B` });
      break;
    case "presenca":
      if (d !== null && d <= 7 && (p.inscritos ?? 0) < minimoDoCard(p)) out.push({ nivel: "risco", texto: `D-7 com menos de ${minimoDoCard(p)} inscritos: plano B` });
      break;
    case "workshop":
    case "pos":
      if (d !== null && d <= -1 && !feito(p, "relatorio")) out.push({ nivel: "risco", texto: "D+1 sem relatório ao parceiro" });
      break;
  }
  return out;
}

// Fonte única dos números do Funil, da Rotina e do Gantt: cards por coluna (mais alerta primeiro, depois o D0 mais perto)
// e cards com alerta (fora "Não seguiu"). Funil e Rotina chamam as mesmas funções.
export function agruparPorEtapa(lista: Parceiro[], agora = new Date()) {
  const m = new Map<EtapaId, Parceiro[]>();
  for (const e of ETAPAS) m.set(e.id, []);
  for (const p of lista) m.get(p.etapa)?.push(p);
  for (const l of m.values()) l.sort((a, b) => alertas(b, agora).length - alertas(a, agora).length || (a.data_collab || "9").localeCompare(b.data_collab || "9"));
  return m;
}
export const ativosDoFunil = (lista: Parceiro[]) => lista.filter((p) => p.etapa !== "descartado");
export const comAlertaDoFunil = (lista: Parceiro[], agora = new Date()) => ativosDoFunil(lista).filter((p) => alertas(p, agora).length > 0);

// Vagas da turma do Workshop em Collab (POP: até 25 convidados; meta de 20 a 25).
export const VAGAS = 25;
const ETAPAS_COM_INSCRITOS: EtapaId[] = ["kit", "presenca", "workshop", "pos", "concluido"];
// "3/25" no card: aparece quando já tem inscritos, data marcada ou o kit em diante. Antes disso não faz sentido.
export function inscritosNoCard(p: Parceiro): string | null {
  if (p.inscritos == null && !p.data_collab && !ETAPAS_COM_INSCRITOS.includes(p.etapa)) return null;
  return `${p.inscritos ?? 0}/${VAGAS}`;
}

export function progresso(p: Parceiro) {
  const passos = passosDoCard(p);
  return { feitos: passos.filter((s) => feito(p, s.id)).length, total: passos.length };
}

// ---------- Planilha → sistema ----------
// Uma linha do Registro de abordagens (aba Workshop em Collab), como o script da planilha manda.
export type LinhaPlanilha = {
  nome: string; forma?: string; quem?: string; empresa?: string; whatsapp?: string; abordado?: boolean | string;
  abordado_em?: string; resposta?: string; data_collab?: string; observacao?: string; whatsapp_extra?: string;
  segmento?: string; por_que?: string;
};

const so8 = (t: string | null | undefined) => (t || "").replace(/\D/g, "").slice(-8);
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
// ---------- Mesma pessoa em dois cards ----------
// Exemplo real: "Rilayne · Fly Sales" (sem WhatsApp) e "Rila Alves · FlySales". Mesma pessoa quando bate o WhatsApp,
// o nome inteiro, ou a empresa junto com o começo do primeiro nome. Cards da mesma sequência de "Repetir" não contam.
const soLetras = (s: string | null | undefined) => semAcento(s || "").replace(/[^a-z0-9]/g, "");
export type Pessoa = { id?: string; nome: string; empresa?: string; whatsapp?: string; repete_de?: string | null };
export function mesmaPessoa(a: Pessoa, b: Pessoa): string | null {
  const wa = so8(a.whatsapp), wb = so8(b.whatsapp);
  if (wa.length === 8 && wa === wb) return "mesmo WhatsApp";
  const na = soLetras(a.nome), nb = soLetras(b.nome);
  if (na && na === nb) return "mesmo nome";
  const ea = soLetras(a.empresa), eb = soLetras(b.empresa);
  const pa = soLetras((a.nome || "").trim().split(/\s+/)[0]), pb = soLetras((b.nome || "").trim().split(/\s+/)[0]);
  if (ea.length >= 3 && ea === eb && pa.length >= 3 && pb.length >= 3 && pa.slice(0, 3) === pb.slice(0, 3)) return "mesma empresa e nome parecido";
  return null;
}
// Primeiro card da sequência de "Repetir" (2ª collab aponta para a 1ª, a 3ª para a 2ª...).
function raiz(p: Pessoa, porId: Map<string, Pessoa>) {
  let atual = p;
  for (let i = 0; i < 50 && atual.repete_de && porId.has(atual.repete_de); i++) atual = porId.get(atual.repete_de)!;
  return atual.id || atual.repete_de || "";
}
export function possiveisRepetidos<T extends Pessoa>(p: Pessoa, lista: T[]): { p: T; motivo: string }[] {
  const porId = new Map(lista.filter((o) => o.id).map((o) => [o.id!, o as Pessoa]));
  const minhaRaiz = raiz(p, porId);
  const out: { p: T; motivo: string }[] = [];
  for (const o of lista) {
    if (p.id && o.id === p.id) continue;
    if (minhaRaiz && raiz(o, porId) === minhaRaiz) continue;
    const motivo = mesmaPessoa(p, o);
    if (motivo) out.push({ p: o, motivo });
  }
  return out;
}

export function chavePessoa(nome: string, whatsapp: string) {
  const d = so8(whatsapp);
  return d.length === 8 ? d : "n:" + semAcento(nome);
}

// "24/11/2026", "2026-11-24" ou data do Sheets → "2026-11-24". Vazio se não reconhecer.
export function dataISO(v: unknown): string {
  const s = String(v ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return "";
}
const verdade = (v: unknown) => v === true || /^(true|verdadeiro|sim|x)$/i.test(String(v ?? "").trim());

// Etapa mínima que a linha da planilha indica.
export function etapaDaPlanilha(l: LinhaPlanilha): EtapaId {
  if (dataISO(l.data_collab)) return "acordo";
  if (verdade(l.abordado) || dataISO(l.abordado_em)) return "abordado";
  return "a_abordar";
}

const CAMPOS: Array<[keyof LinhaPlanilha, keyof Parceiro]> = [
  ["nome", "nome"], ["forma", "forma_abordagem"], ["quem", "quem_aborda"], ["empresa", "empresa"], ["resposta", "resposta"],
  ["observacao", "observacao"], ["segmento", "segmento"], ["por_que", "por_que"],
];

// O que a linha da planilha muda no parceiro. Só sobrescreve um campo quando o valor da planilha mudou desde o último
// envio (assim, o que foi editado no sistema não volta ao valor antigo). A etapa só anda para a frente.
export function mesclarLinha(atual: (Partial<Parceiro> & { planilha_ultimo?: Record<string, string> }) | null, l: LinhaPlanilha) {
  const valores: Record<string, string> = {};
  for (const [de] of CAMPOS) valores[de] = String(l[de] ?? "").trim();
  valores.whatsapp = String(l.whatsapp || l.whatsapp_extra || "").trim();
  valores.abordado_em = dataISO(l.abordado_em);
  valores.data_collab = dataISO(l.data_collab);
  valores.etapa = etapaDaPlanilha(l);

  const ultimo = atual?.planilha_ultimo || {};
  const patch: Record<string, unknown> = {};
  const mudou = (k: string) => !atual || valores[k] !== (ultimo[k] ?? "");
  for (const [de, para] of CAMPOS) if (valores[de] && mudou(de)) patch[para] = valores[de];
  if (valores.whatsapp && mudou("whatsapp")) patch.whatsapp = valores.whatsapp;
  if (valores.abordado_em && mudou("abordado_em")) patch.abordado_em = valores.abordado_em;
  if (valores.data_collab && mudou("data_collab")) patch.data_collab = valores.data_collab;

  const etapaAtual = (atual?.etapa as EtapaId | undefined) || null;
  const nova = valores.etapa as EtapaId;
  if (!etapaAtual) patch.etapa = nova;
  else if (!FORA_DA_SEQUENCIA.includes(etapaAtual) && ORDEM.indexOf(nova) > ORDEM.indexOf(etapaAtual)) patch.etapa = nova;

  patch.planilha_ultimo = valores;
  return patch;
}

// ---------- Parceiro padrão (migração 0031) ----------
// Card concluído que virou "parceiro padrão": manda convidados todo mês. O controle de cada mês
// fica na tabela collab_padrao_mes (convites do mês oferecidos, quantos ele convidou, quantos vieram).
export type MesPadrao = {
  parceiro_id: string; mes: string; oferecido: boolean; oferecido_em: string | null;
  convidados: number | null; vieram: number | null; obs: string;
};
export const ehPadrao = (p: Parceiro) => !!p.padrao_desde;
// Parceiros padrão divididos em internos e externos (migração 0032).
export type TipoPadrao = "interno" | "externo";
export const TIPOS_PADRAO: { id: TipoPadrao; nome: string; plural: string }[] = [
  { id: "interno", nome: "Interno", plural: "Internos" },
  { id: "externo", nome: "Externo", plural: "Externos" },
];

// "2026-12": o mês de uma data, no horário do navegador.
export function mesDe(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
export function mudarMes(mes: string, delta: number) {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(a, m - 1 + delta, 1);
  return mesDe(d);
}
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export function rotuloMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES[m - 1]} de ${a}`;
}
export const linhaVazia = (parceiro_id: string, mes: string): MesPadrao => ({
  parceiro_id, mes, oferecido: false, oferecido_em: null, convidados: null, vieram: null, obs: "",
});
// Totais do mês para o topo da aba: quantos padrão, a quantos já oferecemos, convidados e quem veio.
export function resumoDoMes(padroes: Parceiro[], linhas: MesPadrao[], mes: string) {
  const doMes = new Map(linhas.filter((l) => l.mes === mes).map((l) => [l.parceiro_id, l]));
  let oferecidos = 0, convidados = 0, vieram = 0;
  for (const p of padroes) {
    const l = doMes.get(p.id);
    if (l?.oferecido) oferecidos++;
    convidados += l?.convidados ?? 0;
    vieram += l?.vieram ?? 0;
  }
  return { parceiros: padroes.length, oferecidos, convidados, vieram };
}
// Total de convidados que vieram desde que virou padrão (todos os meses).
export function vieramNoTotal(parceiroId: string, linhas: MesPadrao[]) {
  return linhas.filter((l) => l.parceiro_id === parceiroId).reduce((s, l) => s + (l.vieram ?? 0), 0);
}

// Gráficos da aba Parceiros padrão: convidados e quem veio em cada mês, separados em internos e externos.
// Usa o tipo do parceiro (mesmo de quem já deixou de ser padrão, para não apagar o histórico).
// Parceiro sem tipo conta em "sem".
export type SomaMes = { convidados: number; vieram: number };
export type PontoMensal = { mes: string; interno: SomaMes; externo: SomaMes; sem: SomaMes };
export function ultimosMeses(ate: string, n: number) {
  return Array.from({ length: n }, (_, i) => mudarMes(ate, i - n + 1));
}
export function serieMensal(parceiros: Parceiro[], linhas: MesPadrao[], meses: string[]): PontoMensal[] {
  const tipo = new Map(parceiros.map((p) => [p.id, p.padrao_tipo || null]));
  return meses.map((mes) => {
    const ponto: PontoMensal = { mes, interno: { convidados: 0, vieram: 0 }, externo: { convidados: 0, vieram: 0 }, sem: { convidados: 0, vieram: 0 } };
    for (const l of linhas) {
      if (l.mes !== mes || !tipo.has(l.parceiro_id)) continue;
      const alvo = ponto[tipo.get(l.parceiro_id) || "sem"];
      alvo.convidados += l.convidados ?? 0;
      alvo.vieram += l.vieram ?? 0;
    }
    return ponto;
  });
}

// ---------- Cupons do parceiro (migração 0033) ----------
// Quem usou cada cupom vem de usos_cupom (site weevoedu.com). Código compara sem diferença de maiúscula.
export type UsoCupom = {
  codigo: string; nome: string; email: string; whatsapp: string; empresa: string;
  situacao: string; turma: string; usado_em: string | null; registrado_em: string;
};
export const codigoValido = (c: string) => /^[A-Za-z0-9_-]{2,60}$/.test(c);
export function usosDoParceiro(p: Parceiro, usos: UsoCupom[]) {
  const meus = new Set((p.cupons || []).map((c) => c.toLowerCase()));
  return usos.filter((u) => meus.has(u.codigo.toLowerCase()))
    .sort((a, b) => (b.usado_em || b.registrado_em).localeCompare(a.usado_em || a.registrado_em));
}
export const mesDoUso = (u: UsoCupom) => mesDe(new Date(u.usado_em || u.registrado_em));
// Outro parceiro que já tem esse cupom (para não ligar o mesmo cupom a duas pessoas).
export function donoDoCupom(codigo: string, parceiros: Parceiro[], menos?: string) {
  const c = codigo.toLowerCase();
  return parceiros.find((p) => p.id !== menos && (p.cupons || []).some((x) => x.toLowerCase() === c)) || null;
}
