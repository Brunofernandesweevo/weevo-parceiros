"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { criarClienteNavegador } from "@/lib/supabase/client";
import type { Anfitriao, Codigo, Comissao, Convidado, CupomAnfitriao, CupomAvulso, CupomPonto, Edicao, EdicaoAnfitriao } from "@/lib/parceiros";
import { ETAPAS_VEIO } from "@/lib/regras";
import { dataDaTurma } from "@/lib/usos-cupom";
import type { Presenca } from "@/lib/turmas";
import { MENSAGENS_PADRAO, type ChaveMensagem, type Envios, type IcpContato, type TipoEnvio } from "@/lib/workshop";
import Painel from "./Painel";
import Parceiros from "./Parceiros";
import Convidados from "./Convidados";
import Edicoes from "./Edicoes";
import Comissoes from "./Comissoes";
import Funil from "./Funil";

export type ContatoMin = {
  id: string; nome: string; empresa: string; telefone: string; tipo: string; status: string; ponto_contato: string; segmento: string;
  nota: number | null; cupom: string | null; cupom_criado_em: string | null; status_atualizado_em: string | null; veio_workshop: boolean; removido_em: string | null;
  // Migração 0013 (participantes do workshop). Vazios se ela ainda não foi aplicada.
  email: string; cargo: string; origem: string; data_workshop: string | null; icp: IcpContato | null; icp_confirmado_em: string | null;
  // Migração 0024: do time Weevo/Grupo SB e cadastro duplicado juntado a outro.
  do_time?: boolean; juntado_a?: string | null;
};
const COLS_CONTATO = "id, nome, empresa, telefone, tipo, status, ponto_contato, segmento, nota, cupom, cupom_criado_em, status_atualizado_em, veio_workshop, removido_em";
const COLS_0013 = ", email, cargo, origem, data_workshop, icp, icp_confirmado_em";
const COLS_0024 = ", do_time, juntado_a";
export type Config = {
  valor_imersao: number; percentual_comissao: number; prazo_compra_dias: number; cortesias_parceiro: number;
  desconto_parceiro: number; presentes_cliente: number; desconto_cliente: number; capacidade_padrao: number; desconto_extra_parceiro: number;
};
export type Dados = {
  anfitrioes: Anfitriao[];
  contatos: ContatoMin[];
  porId: Map<string, ContatoMin>;
  edicoes: Edicao[];
  codigos: Codigo[];
  convidados: Convidado[];
  ea: EdicaoAnfitriao[];
  comissoes: Comissao[];
  avulsos: CupomAvulso[];
  cuponsPonto: CupomPonto[];
  // Cupom único de cada anfitrião (migração 0020) e quantas pessoas usaram cada código no weevoedu.com.
  cuponsAnfitriao: CupomAnfitriao[];
  usosPorCodigo: Map<string, number>;
  // Data do workshop (AAAA-MM-DD) de cada cupom usado no weevoedu.com, pelo código em minúsculas.
  turmaDoCupom: Map<string, string>;
  // Primeira vez que cada contato chegou a "Foi ao workshop" (ou adiante), pelo histórico.
  veioEm: Map<string, string>;
  // Mensagem de parceria (migração 0014): textos editáveis e quando cada mensagem foi enviada a cada contato.
  mensagens: Record<ChaveMensagem, string>;
  envios: Map<string, Envios>;
  // Cupons usados no weevoedu.com por WhatsApp (8 últimos dígitos) e códigos de fora ligados a anfitriões (migração 0016).
  usosPorTel: Map<string, { codigo: string; whatsapp: string; usado_em: string | null }[]>;
  externos: Map<string, string>;
  // Códigos de fora ligados a um ponto de contato (migração 0022), pelo código em minúsculas.
  codigosDePonto: Map<string, string>;
  config: Config | null;
  responsaveis: string[];
  // Migração 0021: WhatsApp de cada ponto de contato e quem esteve em cada turma (entrada na sala ou marcada à mão).
  telefonePonto: Map<string, string>;
  presencas: (Presenca & { id: number })[];
};
export type Ctx = {
  d: Dados;
  sb: SupabaseClient;
  admin: boolean;
  recarregar: () => Promise<void>;
  toast: (m: string) => void;
  nomeDe: (contatoId: string) => string;
  irPara: (aba: Aba, filtro?: string) => void;
  filtroInicial: string;
};

const ABAS = [
  { id: "painel", rotulo: "Painel" },
  { id: "funil", rotulo: "Funil" },
  { id: "anfitrioes", rotulo: "Parceiros" },
  { id: "convidados", rotulo: "Convidados" },
  { id: "edicoes", rotulo: "Turmas" },
  { id: "comissoes", rotulo: "Comissões" },
] as const;
export type Aba = (typeof ABAS)[number]["id"];

type Consulta = ReturnType<ReturnType<SupabaseClient["from"]>["select"]>;

async function todos<T>(sb: SupabaseClient, tabela: string, colunas = "*", ordem = "criado_em", filtro = (q: Consulta) => q): Promise<T[]> {
  const out: T[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await filtro(sb.from(tabela).select(colunas)).order(ordem).range(de, de + 999);
    if (error) throw error;
    out.push(...((data as T[]) || []));
    if (!data || data.length < 1000) return out;
  }
}

export default function Crm({ email, admin }: { email: string; admin: boolean }) {
  const sb = useMemo(() => criarClienteNavegador(), []);
  const [d, setD] = useState<Dados | null>(null);
  const [erro, setErro] = useState("");
  const [aba, setAba] = useState<Aba>("painel");
  const [filtroInicial, setFiltroInicial] = useState("");
  const [msg, setMsg] = useState("");
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const toast = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(t.current);
    t.current = setTimeout(() => setMsg(""), 2600);
  }, []);

  const recarregar = useCallback(async () => {
    try {
      const [anfitrioes, contatos, edicoes, codigos, convidados, comissoes, ea, avulsos, cfg, resp] = await Promise.all([
        todos<Anfitriao>(sb, "anfitrioes"),
        todos<ContatoMin>(sb, "contatos", COLS_CONTATO + COLS_0013 + COLS_0024, "id").catch(() => todos<ContatoMin>(sb, "contatos", COLS_CONTATO + COLS_0013, "id")).catch(() =>
          todos<ContatoMin>(sb, "contatos", COLS_CONTATO, "id").then((l) =>
            l.map((c) => ({ ...c, email: "", cargo: "", origem: "", data_workshop: null, icp: null, icp_confirmado_em: null })))),
        todos<Edicao>(sb, "edicoes", "*", "data"),
        todos<Codigo>(sb, "codigos", "*", "numero"),
        todos<Convidado>(sb, "convidados"),
        todos<Comissao>(sb, "comissoes"),
        todos<EdicaoAnfitriao>(sb, "edicao_anfitriao", "*", "edicao_id"),
        todos<CupomAvulso>(sb, "cupons_avulsos"),
        sb.from("config_programa").select("*").eq("id", 1).maybeSingle(),
        sb.from("responsaveis").select("nome").eq("ativo", true).order("nome"),
      ]);
      // Dados da aba Parceiros. Se ainda não existirem no banco (migração 0012), o resto do CRM continua funcionando.
      const [cuponsPonto, usos, veio, textos, enviados, ext, cuponsAnfitriao, presencas, telefones] = await Promise.all([
        todos<CupomPonto>(sb, "cupons_ponto", "*", "codigo").catch(() => []),
        todos<{ codigo: string; turma: string; usado_em: string | null; whatsapp: string }>(sb, "usos_cupom", "codigo, turma, usado_em, whatsapp", "id").catch(() => []),
        todos<{ contato_id: string; em: string }>(sb, "eventos", "contato_id, em", "id", (q) => q.eq("tipo", "status").in("para", ETAPAS_VEIO)).catch(() => []),
        todos<{ chave: ChaveMensagem; texto: string }>(sb, "mensagens_parceria", "chave, texto", "chave").catch(() => []),
        todos<{ contato_id: string; tipo: TipoEnvio; em: string }>(sb, "eventos", "contato_id, tipo, em", "id",
          (q) => q.in("tipo", ["parceria_audio", "parceria_lembrete1", "parceria_lembrete2"])).catch(() => []),
        todos<{ codigo: string; anfitriao_id: string | null; ponto_contato?: string | null }>(sb, "codigos_externos", "*", "codigo").catch(() => []),
        todos<CupomAnfitriao>(sb, "cupons_anfitriao", "*", "codigo").catch(() => []),
        todos<Presenca & { id: number }>(sb, "presencas", "id, data, nome, whatsapp, email, fonte", "id").catch(() => []),
        todos<{ nome: string; telefone: string }>(sb, "responsaveis", "nome, telefone", "nome").catch(() => []),
      ]);
      const usosPorCodigo = new Map<string, number>();
      for (const u of usos) usosPorCodigo.set(u.codigo.toLowerCase(), (usosPorCodigo.get(u.codigo.toLowerCase()) || 0) + 1);
      // Quem usou cada cupom, pelos 8 últimos dígitos do WhatsApp (para mostrar quem indicou cada contato).
      const usosPorTel = new Map<string, { codigo: string; whatsapp: string; usado_em: string | null }[]>();
      for (const u of usos) {
        const k = (u.whatsapp || "").replace(/\D/g, "").slice(-8);
        if (k.length === 8) usosPorTel.set(k, [...(usosPorTel.get(k) || []), u]);
      }
      const externos = new Map(ext.filter((e) => e.anfitriao_id).map((e) => [e.codigo.toLowerCase(), e.anfitriao_id!]));
      const codigosDePonto = new Map(ext.filter((e) => e.ponto_contato).map((e) => [e.codigo.toLowerCase(), e.ponto_contato!]));
      const mensagens = { ...MENSAGENS_PADRAO };
      for (const t of textos) mensagens[t.chave] = t.texto;
      const envios = new Map<string, Envios>();
      for (const e of enviados) envios.set(e.contato_id, { ...envios.get(e.contato_id), [e.tipo]: e.em });
      const turmaDoCupom = new Map<string, string>();
      for (const u of usos) {
        const t = dataDaTurma(u.turma, u.turma, u.usado_em);
        if (t) turmaDoCupom.set(u.codigo.toLowerCase(), t);
      }
      const veioEm = new Map<string, string>();
      for (const e of veio) if (!veioEm.has(e.contato_id) || e.em < veioEm.get(e.contato_id)!) veioEm.set(e.contato_id, e.em);
      setD({
        anfitrioes, contatos, porId: new Map(contatos.map((c) => [c.id, c])), edicoes, codigos, convidados, comissoes, ea, avulsos,
        cuponsPonto, cuponsAnfitriao, usosPorCodigo, turmaDoCupom, veioEm, mensagens, envios, usosPorTel, externos, codigosDePonto,
        config: (cfg.data as Config) || null, responsaveis: (resp.data || []).map((r) => r.nome as string),
        telefonePonto: new Map(telefones.filter((r) => r.telefone).map((r) => [r.nome, r.telefone])), presencas,
      });
      setErro("");
    } catch {
      setErro("Não consegui carregar os dados. Recarregue a página.");
    }
  }, [sb]);

  useEffect(() => {
    recarregar();
    const h = window.location.hash.slice(1) as Aba;
    if (ABAS.some((a) => a.id === h)) setAba(h);
  }, [recarregar]);

  const irPara = useCallback((a: Aba, filtro = "") => {
    setFiltroInicial(filtro);
    setAba(a);
    window.history.replaceState(null, "", `#${a}`);
    window.scrollTo({ top: 0 });
  }, []);

  const nomeDe = useCallback((id: string) => {
    const c = d?.porId.get(id);
    return c ? c.nome + (c.empresa ? ` (${c.empresa})` : "") : id;
  }, [d]);

  return (
    <div className="wrap">
      <header className="top">
        <div>
          <h1>CRM de Parceiros</h1>
          <p className="sub">Parceiros, cupons, convidados, edições e retribuições. Visível só para Admin e Operação.</p>
        </div>
        <div className="top-right">
          <div className="user">
            <span>{email}</span>
            <a className="linkbtn" href="/collab" style={{ background: "#177D81", color: "#fff", borderColor: "#177D81" }}>Ir para o CRM novo</a>
            <a className="linkbtn" href="/">Convites</a>
            {admin && <a className="linkbtn" href="/admin">Administração</a>}
          </div>
        </div>
      </header>

      <nav className="abas" aria-label="Seções do CRM de Parceiros">
        {ABAS.map((a) => (
          <button key={a.id} type="button" className={aba === a.id ? "ativa" : ""} aria-current={aba === a.id ? "page" : undefined} onClick={() => irPara(a.id)}>
            {a.rotulo}
          </button>
        ))}
        <span className="spacer" />
        <button type="button" onClick={() => recarregar().then(() => toast("Dados atualizados"))}>Atualizar</button>
      </nav>

      {erro && <div className="alert" role="alert">{erro}</div>}
      {!d ? (
        <div className="carregando">Carregando…</div>
      ) : (
        (() => {
          const ctx: Ctx = { d, sb, admin, recarregar, toast, nomeDe, irPara, filtroInicial };
          if (aba === "anfitrioes") return <Parceiros {...ctx} />;
          if (aba === "convidados") return <Convidados {...ctx} />;
          if (aba === "edicoes") return <Edicoes {...ctx} />;
          if (aba === "comissoes") return <Comissoes {...ctx} />;
          if (aba === "funil") return <Funil {...ctx} />;
          return <Painel {...ctx} />;
        })()
      )}

      {msg && <div className="toast" role="status">{msg}</div>}
    </div>
  );
}

// Mensagem amigável para erros do banco.
export function erroAmigavel(e: unknown) {
  const m = String((e as { message?: string })?.message || e || "");
  if (/duplicate key.*base_codigo/i.test(m)) return "Já existe um anfitrião com esse código base. Escolha outro.";
  if (/duplicate key.*anfitrioes_pkey/i.test(m)) return "Esse contato já é anfitrião.";
  if (/duplicate key.*edicoes_data/i.test(m)) return "Já existe uma turma nessa data.";
  if (/duplicate key.*convidados_codigo/i.test(m)) return "Esse código já está com outro convidado.";
  if (/anfitriao_nao_ativo/.test(m)) return "Só parceiro com situação Ativo recebe códigos.";
  const ja = /telefone_ja_na_base:(\S+)/.exec(m);
  if (ja) return "Esse telefone já está na base. Use a opção \"Já está na base\" e busque pelo nome.";
  if (/nome_vazio/.test(m)) return "Preencha o nome.";
  if (/desconto_invalido/.test(m)) return "O desconto precisa ser de 1 a 100%.";
  if (/whatsapp_invalido/.test(m)) return "Confira o WhatsApp: com DDD, pelo menos 10 números.";
  if (/sem_anfitriao/.test(m)) return "Não consegui cadastrar essa pessoa como anfitriã. Confira a etapa dela no Funil.";
  if (/cupons_avulsos_pkey|codigo_em_uso/.test(m)) return "Esse código já existe. Escolha outro.";
  if (/cupons_avulsos.*check|codigo_livre/.test(m)) return "Confira desconto e motivo (código livre exige motivo e é só para o admin).";
  if (/base_codigo_check/.test(m)) return "O código base aceita só letras e números, de 2 a 24 caracteres.";
  if (/precisa_cadastro_parceiro/.test(m)) return "Para ir a \"Anfitrião ativo\", cadastre e ative a pessoa como parceiro.";
  if (/base_de_anfitriao/.test(m)) return "Já existe um anfitrião com esse nome no código. Fale com o admin.";
  if (/base_de_ponto_contato/.test(m)) return "Esse nome no código já é usado nos cupons de um ponto de contato. Escolha outro.";
  if (/ponto_invalido/.test(m)) return "Escolha um ponto de contato.";
  if (/quantidade_invalida/.test(m)) return "A quantidade (ou o limite de usos) precisa ser 1 ou mais (a quantidade vai até 20).";
  if (/contato_do_time/.test(m)) return "Essa pessoa está marcada como do time Weevo/Grupo SB e não recebe cupom de parceiro.";
  if (/contato_nao_encontrado/.test(m)) return "Não achei esse contato (pode ter sido excluído). Recarregue a página.";
  // A tela chamou uma função que não existe no banco: falta colar a migração no Supabase.
  const semFuncao = /Could not find the function public\.(\w+)/.exec(m);
  if (semFuncao || /PGRST202/.test(m)) return `Falta aplicar a atualização do banco no Supabase (a função ${semFuncao?.[1] || ""} não existe lá). Cole o SQL da migração mais recente e tente de novo.`;
  if (/so_admin/.test(m)) return "Só o admin pode fazer isso.";
  if (/texto_vazio/.test(m)) return "O texto não pode ficar vazio.";
  if (/anfitriao_nao_encontrado/.test(m)) return "Não achei esse anfitrião. Recarregue a página.";
  if (/codigo_invalido/.test(m)) return "Código inválido.";
  if (/e_anfitriao/.test(m)) return "Essa pessoa é anfitriã cadastrada. Para tirar, mude a situação dela na ficha do parceiro.";
  if (/comissao_precisa_ser_aprovada/.test(m)) return "Aprove a comissão antes de marcar como paga.";
  if (/so_operacao|row-level security|permission denied/i.test(m)) return "Seu usuário não tem permissão para isso. Só Admin e Operação podem.";
  // Erro sem tradução: mostra o detalhe para dar para saber o que houve.
  return m ? `Não consegui salvar. Detalhe: ${m.slice(0, 160)}` : "Não consegui salvar. Tente de novo.";
}
