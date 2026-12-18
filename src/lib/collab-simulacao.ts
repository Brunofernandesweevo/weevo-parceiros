// Modo simulação do CRM novo (/collab/simulacao): um "banco de mentira" no navegador, com parceiros fictícios,
// para ver e testar as telas antes de aplicar a migração 0026. Nada vai para o Supabase.
// Imita só o pedaço do cliente do Supabase que as telas usam: select, insert, update, eq, in, order, range, limit, single.
import type { SupabaseClient } from "@supabase/supabase-js";

type Linha = Record<string, unknown>;
type Banco = Record<string, Linha[]>;
type Resposta = { data: unknown; error: { message: string } | null };

const CHAVE = "weevo-collab-simulacao";
const agora = () => new Date().toISOString();
const dia = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const quando = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString(); };
const novoId = () => (globalThis.crypto?.randomUUID?.() ?? String(Math.random()).slice(2));

const PADRAO_PARCEIRO: Linha = {
  nome: "", empresa: "", whatsapp: "", segmento: "", motivacao: "A descobrir", quem_aborda: "Márcio", forma_abordagem: "",
  etapa: "a_abordar", resposta: "", abordado_em: null, data_collab: null, hora_collab: "", contrapartida: "", cupom: "",
  lp_url: "", inscritos: null, presentes: null, observacao: "", por_que: "", nota: null, checklist: {}, checklist_itens: {}, sim_em: null, acordo_em: null, reuniao_data: null, reuniao_hora: "", artigo: "", logo_url: "", instagram: "", site: "", hora_inicio: "", hora_fim: "", padrao_desde: null, padrao_tipo: null, cupons: [], motivo_saida: "",
  origem: "sistema", chave_planilha: null, planilha_ultimo: {}, atualizado_por: "simulacao", rodada: 1, repete_de: null,
};

// Todos os nomes, empresas e telefones abaixo são inventados.
function parceiro(dados: Linha, desde: number): Linha {
  return { ...PADRAO_PARCEIRO, id: novoId(), criado_em: quando(desde - 3), atualizado_em: quando(desde), etapa_desde: quando(desde), ...dados };
}

function inicial(): Banco {
  const parceiros = [
    parceiro({ nome: "Carla Mendes", empresa: "Contábil Exemplo", whatsapp: "84 90000-0001", segmento: "Contabilidade", nota: 9, por_que: "Escritório com mais de 200 clientes donos de empresa", origem: "planilha" }, -4),
    parceiro({ nome: "Rafael Lima", empresa: "Agência Modelo", whatsapp: "84 90000-0002", segmento: "Marketing", motivacao: "Status", forma_abordagem: "Workshop em Collab", checklist: { icp: dia(-1), motivacao: dia(-1) } }, 0),
    parceiro({ nome: "Juliana Rocha", empresa: "Consultoria Teste RH", whatsapp: "84 90000-0003", segmento: "Recursos humanos", motivacao: "Social", origem: "sugestao" }, -1),
    parceiro({ nome: "Pedro Alves", empresa: "Associação Fictícia", whatsapp: "84 90000-0004", segmento: "Associação comercial", motivacao: "Social", forma_abordagem: "Workshop em Collab", abordado_em: dia(-2), resposta: "Pediu para falar semana que vem", checklist: { icp: dia(-3), motivacao: dia(-3), forma: dia(-3), enviar: dia(-2) } }, -2),
    parceiro({ nome: "Marina Souza", empresa: "Software Exemplo", whatsapp: "84 90000-0005", segmento: "Tecnologia", motivacao: "Dinheiro", quem_aborda: "Raí", forma_abordagem: "Collab: sigo a conversa que o Raí começou", abordado_em: dia(-5), resposta: "Topou conversar", checklist: { respondeu: dia(-4), como_funciona: dia(-4) } }, -4),
    parceiro({ nome: "Bruno Teixeira", empresa: "Clínica Modelo", whatsapp: "84 90000-0006", segmento: "Saúde", motivacao: "Status", abordado_em: dia(-12), resposta: "Aceitou a reunião", sim_em: dia(-9), reuniao_data: dia(0), reuniao_hora: "14:00", checklist: { sala_livre: dia(-8) } }, -9),
    parceiro({ nome: "Fernanda Dias", empresa: "Escritório Jurídico Teste", whatsapp: "84 90000-0007", segmento: "Jurídico", motivacao: "Dinheiro", abordado_em: dia(-15), data_collab: dia(20), hora_collab: "14h", contrapartida: "10% de comissão", sim_em: dia(-6), acordo_em: dia(-1), checklist: { data_registrada: dia(-1) } }, -1),
    parceiro({ nome: "Lucas Prado", empresa: "Distribuidora Exemplo", whatsapp: "84 90000-0008", segmento: "Distribuição", motivacao: "Social", abordado_em: dia(-20), data_collab: dia(9), hora_collab: "8h30", contrapartida: "20% de crédito em qualquer produto da Weevo", cupom: "CONVIDADO_DISTRIBUIDORA", inscritos: 8, acordo_em: dia(-6), checklist: { cupom: dia(-3), lp: dia(-3), sala: dia(-6), assinou: dia(-6) } }, -4),
    parceiro({ nome: "Tatiane Freitas", empresa: "Rede de Lojas Teste", whatsapp: "84 90000-0009", segmento: "Varejo", motivacao: "Status", abordado_em: dia(-30), data_collab: dia(5), hora_collab: "14h", contrapartida: "10% de comissão", cupom: "CONVIDADO_LOJASTESTE", inscritos: 18, acordo_em: dia(-16), checklist: { regua: dia(-2), kit_entregue: dia(-14), lp: dia(-14), d7: dia(-2) } }, -6),
    parceiro({ nome: "André Campos", empresa: "Imobiliária Modelo", whatsapp: "84 90000-0010", segmento: "Imobiliário", motivacao: "Dinheiro", abordado_em: dia(-40), data_collab: dia(-2), hora_collab: "8h30", contrapartida: "10% de comissão", cupom: "CONVIDADO_IMOBMODELO", inscritos: 22, presentes: 17, checklist: { ligacao: dia(-1) } }, -2),
    parceiro({ nome: "Sofia Martins", empresa: "Coworking Exemplo", whatsapp: "84 90000-0011", segmento: "Coworking", motivacao: "Social", abordado_em: dia(-60), data_collab: dia(-25), inscritos: 24, presentes: 19, observacao: "Quer repetir em março" }, -20),
    parceiro({ nome: "Gustavo Reis", empresa: "Gráfica Teste", whatsapp: "84 90000-0012", segmento: "Indústria", abordado_em: dia(-18), resposta: "Sem agenda neste semestre", motivo_saida: "Sem agenda neste semestre" }, -10),
  ];
  parceiros[parceiros.length - 1].etapa = "descartado";
  const etapas = ["a_abordar", "a_abordar", "a_abordar", "abordado", "abordado", "reuniao", "acordo", "kit", "presenca", "pos", "concluido"];
  etapas.forEach((e, i) => { parceiros[i].etapa = e; });

  const historico = parceiros.map((p) => ({ id: novoId(), parceiro_id: p.id, tipo: "criado", de: "", para: p.etapa, usuario_email: "simulacao", em: p.criado_em }));

  const mensagens = [
    { id: 1, forma: "Workshop em Collab", etapa: "a_abordar", padrao: true, ordem: 1,
      texto: "Oi, {nome}, tudo bem? Aqui é o {remetente}, da Weevo. A gente fez há pouco um workshop Gestão com IA numa turma só para os convidados de uma parceira, e o resultado foi muito bom. Pensei em fazer o mesmo com você: uma turma exclusiva para os seus clientes, sem custo para eles, com o convite saindo em seu nome. Faz sentido a gente conversar 15 minutos sobre isso?" },
    { id: 2, forma: "Workshop segmentado (Plano)", etapa: "a_abordar", padrao: false, ordem: 2,
      texto: "Oi, {nome}, tudo bem? Aqui é o {remetente}, da Weevo, de Natal. A gente faz workshops práticos de IA para donos de empresa no RN. Pensei em uma ideia para o público de vocês: um workshop em parceria, sem custo para vocês. Faz sentido? E você é a pessoa certa para falar disso? Se não for, me indica quem é." },
    { id: 3, forma: "Collab: sigo a conversa que o Raí começou", etapa: "a_abordar", padrao: false, ordem: 3,
      texto: "Oi, {nome}, tudo certo? Aqui é o {remetente}, da Weevo. Prazer!\n\nO Raí me falou de você e da ideia de fazer uma turma do workshop Gestão com IA só com os seus clientes.\n\nTenho uma apresentação curtinha que mostra o que os seus clientes recebem, o que você ganha com a parceria e qual é a sua parte, que é bem simples. Posso te mandar por aqui?" },
    { id: 4, forma: "Collab: como funciona (continuação da conversa)", etapa: "abordado", padrao: false, ordem: 4,
      texto: "{nome}, segue como funciona o Workshop em Collab, a turma exclusiva para os seus clientes.\n\n*O workshop:* Gestão com IA, presencial, 4 horas, aqui na sede da Weevo (R. Lafayete Lamartine, 1945, Candelária). É mão na massa: cada dono sai com o mapa do que hoje depende dele, o próprio critério de decisão documentado e a primeira versão de uma solução com IA já rodando.\n\n*A turma:* só para os seus convidados, até 25 pessoas.\n\n*Depois do workshop:* cada convidado que participou ganha uma sessão individual de 1 hora com a gente, para olhar o caso da empresa dele.\n\n*Custo:* o workshop sai por R$ 797 por pessoa. Nessa turma não tem custo nenhum, nem para você nem para os seus convidados.\n\n*Sua parte:* escolher a data com a gente e convidar seus clientes em seu nome. A gente cria um cupom com o seu nome para eles se inscreverem. O resto fica com a Weevo.\n\nQual semana fica melhor pra você?" },
  ];

  const perfil = (chave: string, nome: string, empresa: string, segmento: string, nota: number, motivo: string, potencial = "Sim") => ({
    chave, nome, empresa, telefone: `84 9000${chave}`, perfil: "Dono de empresa", nota, icp: "Sim", situacao_icp: "Confirmado",
    segmento, potencial_collab: potencial, motivo_collab: motivo, resumo: "", excluido: "", motivos_icp: "", ponto_contato: "", dados: {},
  });
  const perfis = [
    perfil("1-1001", "Helena Barros", "Contabilidade Exemplo Norte", "Contabilidade", 10, "Carteira grande de clientes PME e contato semanal com eles"),
    perfil("1-1002", "Diego Nunes", "Associação Modelo de Lojistas", "Associação comercial", 9, "Reúne 150 lojistas e faz eventos mensais"),
    perfil("1-1003", "Patrícia Lopes", "Agência Teste Digital", "Marketing", 8, "Atende 40 empresas locais"),
    perfil("1-1004", "Rodrigo Pires", "Consultoria Fiscal Fictícia", "Contabilidade", 8, "Clientes donos de empresa B2B"),
    perfil("1-1005", "Aline Castro", "Software de Gestão Exemplo", "Tecnologia", 7, "Base de clientes PME no RN"),
    perfil("1-1006", "Marcelo Duarte", "Escritório de Advocacia Modelo", "Jurídico", 7, "Contato próximo com empresários"),
    perfil("1-1007", "Bianca Ferraz", "Coworking Teste", "Coworking", 6, "Comunidade de 80 empreendedores"),
    perfil("1-1008", "Thiago Moura", "Loja de Exemplo", "Varejo", 4, "", "Não"),
  ];
  const ajustes = [{ chave: "meta", valor: { quantidade: 3, ate: "2026-12-23" } }];
  return { collab_parceiros: parceiros, collab_historico: historico, collab_mensagens: mensagens, collab_perfis: perfis, collab_ajustes: ajustes };
}

let banco: Banco | null = null;
function abrir(): Banco {
  if (banco) return banco;
  try { const s = localStorage.getItem(CHAVE); if (s) banco = JSON.parse(s); } catch {}
  return (banco ??= inicial());
}
function guardar() { try { localStorage.setItem(CHAVE, JSON.stringify(banco)); } catch {} }

export function recomecarSimulacao() {
  banco = inicial();
  guardar();
}

class Consulta implements PromiseLike<Resposta> {
  private op: "select" | "insert" | "update" | "delete" = "select";
  private dados: Linha | Linha[] | null = null;
  private filtros: ((l: Linha) => boolean)[] = [];
  private ordem: { col: string; asc: boolean }[] = [];
  private de = 0;
  private ate = Infinity;
  private unico = false;
  constructor(private tabela: string) {}

  select() { return this; }
  insert(d: Linha | Linha[]) { this.op = "insert"; this.dados = d; return this; }
  update(d: Linha) { this.op = "update"; this.dados = d; return this; }
  delete() { this.op = "delete"; return this; }
  eq(col: string, v: unknown) { this.filtros.push((l) => l[col] === v); return this; }
  in(col: string, vs: unknown[]) { this.filtros.push((l) => vs.includes(l[col])); return this; }
  // Só o que o CRM usa: "codigo.ilike.X,codigo.ilike.Y" (igual sem diferença de maiúscula).
  or(expr: string) {
    const conds = expr.split(",").map((c) => { const [col, , ...v] = c.split("."); return { col, v: v.join(".").toLowerCase() }; });
    this.filtros.push((l) => conds.some(({ col, v }) => String(l[col] ?? "").toLowerCase() === v));
    return this;
  }
  order(col: string, o?: { ascending?: boolean }) { this.ordem.push({ col, asc: o?.ascending !== false }); return this; }
  range(a: number, b: number) { this.de = a; this.ate = b + 1; return this; }
  limit(n: number) { this.ate = this.de + n; return this; }
  single() { this.unico = true; return this; }

  then<A = Resposta, B = never>(ok?: ((r: Resposta) => A | PromiseLike<A>) | null, falha?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve().then(() => this.executar()).then(ok, falha);
  }

  private executar(): Resposta {
    const db = abrir();
    const tab = (db[this.tabela] ??= []);
    let saida: Linha[];
    if (this.op === "insert") {
      const novos = (Array.isArray(this.dados) ? this.dados : [this.dados!]).map((d) => this.preparar(d));
      if (this.tabela === "collab_mensagens") {
        const repetida = novos.find((n) => tab.some((t) => t.forma === n.forma));
        if (repetida) return { data: null, error: { message: "duplicate key value violates unique constraint" } };
      }
      tab.push(...novos);
      if (this.tabela === "collab_parceiros") for (const n of novos) this.historico(n.id as string, "criado", "", n.etapa as string);
      saida = novos;
    } else if (this.op === "delete") {
      saida = tab.filter((l) => this.filtros.every((f) => f(l)));
      db[this.tabela] = tab.filter((l) => !saida.includes(l));
      if (this.tabela === "collab_parceiros") {
        const ids = new Set(saida.map((l) => l.id));
        db.collab_historico = (db.collab_historico || []).filter((h) => !ids.has(h.parceiro_id));
        for (const l of db.collab_parceiros) if (ids.has(l.repete_de)) l.repete_de = null;
        db.collab_padrao_mes = (db.collab_padrao_mes || []).filter((m) => !ids.has(m.parceiro_id));
      }
    } else if (this.op === "update") {
      saida = tab.filter((l) => this.filtros.every((f) => f(l)));
      for (const l of saida) {
        const antes = l.etapa;
        Object.assign(l, this.dados);
        if (this.tabela === "collab_parceiros") {
          l.atualizado_em = agora();
          if (antes !== l.etapa) { l.etapa_desde = agora(); this.historico(l.id as string, "etapa", antes as string, l.etapa as string); }
          // Como o banco (migração 0034): ao entrar na coluna, preenche a data do sim ou do acordo se estiver vazia.
          if (antes !== l.etapa && l.etapa === "reuniao" && !l.sim_em) l.sim_em = agora().slice(0, 10);
          if (antes !== l.etapa && l.etapa === "acordo" && !l.acordo_em) l.acordo_em = agora().slice(0, 10);
        }
      }
    } else {
      saida = tab.filter((l) => this.filtros.every((f) => f(l)));
      for (const { col, asc } of [...this.ordem].reverse()) {
        saida.sort((a, b) => String(a[col] ?? "").localeCompare(String(b[col] ?? ""), "pt-BR", { numeric: true }) * (asc ? 1 : -1));
      }
      saida = saida.slice(this.de, this.ate);
    }
    if (this.op !== "select") guardar();
    const copia = JSON.parse(JSON.stringify(saida)) as Linha[];
    if (this.unico) return copia.length ? { data: copia[0], error: null } : { data: null, error: { message: "Nenhuma linha encontrada" } };
    return { data: copia, error: null };
  }

  private preparar(d: Linha): Linha {
    if (this.tabela === "collab_parceiros") return { ...PADRAO_PARCEIRO, id: novoId(), criado_em: agora(), atualizado_em: agora(), etapa_desde: agora(), ...d };
    if (this.tabela === "collab_mensagens") {
      const ids = (abrir().collab_mensagens || []).map((m) => Number(m.id));
      return { padrao: false, ordem: 50, ...d, id: Math.max(0, ...ids) + 1 };
    }
    return { id: novoId(), ...d };
  }

  private historico(parceiro_id: string, tipo: string, de: string, para: string) {
    const db = abrir();
    (db.collab_historico ??= []).push({ id: novoId(), parceiro_id, tipo, de, para, usuario_email: "simulacao", em: agora() });
  }
}

// Imagens anexadas na simulação: ficam só na memória e somem ao recarregar a página.
const arquivos = new Map<string, Blob>();
const pasta = {
  upload: async (caminho: string, b: Blob) => { arquivos.set(caminho, b); return { data: { path: caminho }, error: null }; },
  download: async (caminho: string) => {
    const data = arquivos.get(caminho) ?? null;
    return { data, error: data ? null : { message: "Arquivo não encontrado" } };
  },
  getPublicUrl: (caminho: string) => {
    const b = arquivos.get(caminho);
    return { data: { publicUrl: b ? URL.createObjectURL(b) : "" } };
  },
};

export function criarClienteSimulado(): SupabaseClient {
  return { from: (tabela: string) => new Consulta(tabela), storage: { from: () => pasta } } as unknown as SupabaseClient;
}
