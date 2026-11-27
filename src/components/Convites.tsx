"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import CuponsPainel from "./CuponsPainel";
import ModalAgradecer from "./ModalAgradecer";
import {
  ConfigMensagem, Contato, DEFAULT_TPL1, DEFAULT_TPL2, ETAPAS_VEIO, PERFIS, SEMP, SEM_PERFIL, SEM_PONTO, STATUSES, TODOS, cleanEmpresa, contadores, rotuloPerfil, msgPedidoCupom, msgAgradecimento,
  contagemPontos, filtrar, firstName, fmtWhen, genCupom, idIndicacao, linhasExport,
  listaResponsaveis, opcoesPonto, paraCSV, paraTSV, pontoAlterado, pontoOf, renderMsg, segmentos, telefoneRepetido, waHtml,
} from "@/lib/regras";
import { possiveisDuplicados } from "@/lib/ligar-dados";
import {
  LinhaDuplicado, LinhaTime, ModalEditarDados, ModalJuntar, SeloDono, Sugestoes, TelefoneCard, marcarTime, naoEDuplicado, useAviso, useIgnorados, useLigacoes, type ContatoLig,
} from "./LigarDados";

type Rascunho = { tpl1: string; tpl2: string; data_evento: string; local: string; link: string };
type Evento = { id: number; contato_id: string | null; tipo: string; de: string | null; para: string | null; usuario_email: string | null; em: string };
type Conexao = "conectando" | "on" | "off";

const PAGINA = 150;
const CHAVE_FILTRO = "weevo-filters";
const VARIAVEIS = ["{primeiro_nome}", "{nome}", "{empresa}", "{cupom}", "{data}", "{local}", "{link}"];

const rascunhoDe = (c: ConfigMensagem): Rascunho => ({ tpl1: c.tpl1, tpl2: c.tpl2, data_evento: c.data_evento, local: c.local, link: c.link });
const mesmoTexto = (a: Rascunho, b: Rascunho) =>
  a.tpl1 === b.tpl1 && a.tpl2 === b.tpl2 && a.data_evento === b.data_evento && a.local === b.local && a.link === b.link;

function lerFiltro(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_FILTRO) || "null");
    return v && typeof v.p === "string" ? v.p : null;
  } catch {
    return null;
  }
}
function gravarFiltro(p: string) {
  try {
    localStorage.setItem(CHAVE_FILTRO, JSON.stringify({ p }));
  } catch {}
}

async function copyText(txt: string) {
  try {
    await navigator.clipboard.writeText(txt);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = txt;
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {}
    ta.remove();
    return ok;
  }
}

// Converte qualquer imagem para PNG (a cópia para a área de transferência só aceita PNG).
async function paraPng(arquivo: File): Promise<Blob> {
  if (arquivo.type === "image/png") return arquivo;
  const bmp = await createImageBitmap(arquivo);
  const cv = document.createElement("canvas");
  cv.width = bmp.width;
  cv.height = bmp.height;
  cv.getContext("2d")!.drawImage(bmp, 0, 0);
  return new Promise((ok, falha) => cv.toBlob((b) => (b ? ok(b) : falha(new Error("png"))), "image/png"));
}

function descreverEvento(e: Evento) {
  switch (e.tipo) {
    case "status": return `${e.de || "A contatar"} → ${e.para}`;
    case "ponto_contato": return `Ponto de contato: ${e.de || "sem ponto"} → ${e.para || "sem ponto"}`;
    case "cupom_criado": return e.para === "Sim" ? "Cupom criado pelo Raí" : "Cupom voltou para pendente";
    case "nome": return `Nome: ${e.de} → ${e.para}`;
    case "cupom": return `Cupom: ${e.de || "sem cupom"} → ${e.para || "sem cupom"}`;
    case "tipo": return `Perfil: ${rotuloPerfil(e.de || "")} → ${rotuloPerfil(e.para || "")}`;
    case "criacao": return `Indicação cadastrada: ${e.para}`;
    case "dados": return `${e.de ?? ""} → ${e.para ?? ""}`;
    case "do_time": return e.para || "Do time";
    case "juntado": return e.de ? `${e.para}: ${e.de}` : e.para || "Cadastros juntados";
    case "duplicado": return e.para || "Não é duplicado";
    case "dono_codigo": return `Código ${e.de}: ${e.para}`;
    case "remocao": return "Indicação removida";
    case "copia_convite": return "Copiou o convite";
    case "copia_detalhes": return "Copiou os detalhes";
    case "copia_imagem": return "Copiou a imagem";
    case "abrir_whatsapp": return "Abriu o WhatsApp";
    default:
      if (e.tipo.startsWith("crm_")) {
        const [, tabela, acao] = e.tipo.match(/^crm_(.+)_(insert|update|delete)$/) || [];
        const nomes: Record<string, string> = { anfitrioes: "ficha de anfitrião", codigos: "código", convidados: "convidado", comissoes: "comissão", edicao_anfitriao: "edição", edicoes: "edição" };
        return `CRM de Parceiros: ${nomes[tabela] || tabela} ${acao === "insert" ? "criado(a)" : acao === "delete" ? "apagado(a)" : "alterado(a)"}`;
      }
      return `${e.tipo}: ${e.de ?? ""} → ${e.para ?? ""}`;
  }
}

export default function Convites({ email, admin, operacao = false, veTudo = true, responsavel = "" }: {
  email: string; admin: boolean; operacao?: boolean; veTudo?: boolean; responsavel?: string;
}) {
  const sb = useMemo(() => criarClienteNavegador(), []);

  // dados
  const [contatos, setContatos] = useState<Contato[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [erroCarga, setErroCarga] = useState("");
  const [respAtivos, setRespAtivos] = useState<string[]>([]);
  const [nomes, setNomes] = useState<Record<string, string>>({});
  const [cfgSalva, setCfgSalva] = useState<ConfigMensagem | null>(null);
  const [conexao, setConexao] = useState<Conexao>("conectando");

  // editor
  const [rascunho, setRascunho] = useState<Rascunho>({ tpl1: DEFAULT_TPL1, tpl2: DEFAULT_TPL2, data_evento: "", local: "", link: "" });
  const [savedTxt, setSavedTxt] = useState("");
  const [editorAberto, setEditorAberto] = useState(false);
  const [enviandoImg, setEnviandoImg] = useState(false);
  const focoEditor = useRef(false);
  const cfgPendente = useRef<ConfigMensagem | null>(null);
  const cfgAtual = useRef<ConfigMensagem | null>(null);
  const tpl1Ref = useRef<HTMLTextAreaElement>(null);
  const tpl2Ref = useRef<HTMLTextAreaElement>(null);
  const ultimoTa = useRef<"tpl1" | "tpl2">("tpl1");
  const arquivoRef = useRef<HTMLInputElement>(null);

  // imagem
  const [imgUrl, setImgUrl] = useState("");
  const imgBlob = useRef<Blob | null>(null);
  const [imgBox, setImgBox] = useState(false);

  // filtros
  const [ponto, setPonto] = useState(TODOS);
  const [perfil, setPerfil] = useState("");
  const [status, setStatus] = useState("");
  const [nota, setNota] = useState(0);
  const [busca, setBusca] = useState("");
  const [workshop, setWorkshop] = useState("nao");
  const [soComTelefone, setSoComTelefone] = useState(false);
  const [soDuplicados, setSoDuplicados] = useState(false);
  const [verTime, setVerTime] = useState(false);
  const [shown, setShown] = useState(PAGINA);

  // nova indicação
  const [novoAberto, setNovoAberto] = useState(false);
  const [nNome, setNNome] = useState("");
  const [nEmpresa, setNEmpresa] = useState("");
  const [nTel, setNTel] = useState("");
  const [nSeg, setNSeg] = useState("");
  const [nTipo, setNTipo] = useState("Parceiro");
  const [nNota, setNNota] = useState("");
  const [nPonto, setNPonto] = useState("");
  const [nCupom, setNCupom] = useState("");
  const [cupomManual, setCupomManual] = useState(false);
  const [nErr, setNErr] = useState("");
  const [salvandoNovo, setSalvandoNovo] = useState(false);
  const novoRef = useRef<HTMLElement>(null);
  const nNomeRef = useRef<HTMLInputElement>(null);

  // outros
  const [armado, setArmado] = useState<string | null>(null);
  const [pedidoCupom, setPedidoCupom] = useState<Contato | null>(null);
  const [agradecer, setAgradecer] = useState<Contato | null>(null);
  const [cupomAuto, setCupomAuto] = useState<"gerando" | "criado" | "manual">("manual");
  const [hist, setHist] = useState<{ c: Contato; eventos: Evento[] | null; erro?: boolean } | null>(null);
  const [toastMsg, setToastMsg] = useState("");
  const toastT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setToastMsg(""), 2200);
  }, []);

  const [cuponsAberto, setCuponsAberto] = useState(false);
  useEffect(() => {
    if (window.location.hash === "#cupons") setCuponsAberto(true);
  }, []);
  // Quem não é admin só vê a própria carteira: se o contato passou para outra pessoa, sai da lista.
  const naCarteira = useCallback((row: Contato) => veTudo || (!!responsavel && row.ponto_contato === responsavel), [veTudo, responsavel]);
  const aplicar = useCallback((row: Contato | null) => {
    if (!row || !row.id) return;
    if (!naCarteira(row)) {
      setContatos((l) => l.filter((c) => c.id !== row.id));
      return;
    }
    setContatos((l) => {
      const i = l.findIndex((c) => c.id === row.id);
      if (i < 0) return [...l, row];
      const n = l.slice();
      n[i] = row;
      return n;
    });
  }, [naCarteira]);

  const receberCfg = useCallback((c: ConfigMensagem) => {
    const antes = cfgAtual.current;
    cfgAtual.current = c;
    setCfgSalva(c);
    if (antes && mesmoTexto(rascunhoDe(antes), rascunhoDe(c))) return; // só a imagem mudou
    if (focoEditor.current) {
      cfgPendente.current = c; // entra quando o foco sair dos campos
      return;
    }
    setRascunho(rascunhoDe(c));
    setSavedTxt("");
  }, []);

  // ---------- carga ----------
  const carregar = useCallback(async () => {
    try {
      const todos: Contato[] = [];
      for (let de = 0; ; de += 1000) {
        const { data, error } = await sb.from("contatos").select("*").order("id").range(de, de + 999);
        if (error) throw error;
        todos.push(...(data as Contato[]));
        if (data.length < 1000) break;
      }
      const [cfg, resp, us] = await Promise.all([
        sb.from("config_mensagem").select("*").eq("id", 1).maybeSingle(),
        sb.from("responsaveis").select("nome").eq("ativo", true),
        sb.from("usuarios_autorizados").select("email, nome"),
      ]);
      if (cfg.error || resp.error) throw cfg.error || resp.error;
      setContatos(todos);
      setRespAtivos((resp.data || []).map((r) => r.nome as string));
      setNomes(Object.fromEntries((us.data || []).map((u) => [u.email, u.nome || u.email])));
      if (cfg.data) receberCfg(cfg.data as ConfigMensagem);
      setErroCarga("");
      return todos;
    } catch {
      setErroCarga("Não consegui carregar os contatos. Recarregue a página.");
      return null;
    }
  }, [sb, receberCfg]);

  useEffect(() => {
    let vivo = true;
    carregar().then((todos) => {
      if (!vivo || !todos) return;
      const salvo = lerFiltro();
      if (salvo && (salvo === TODOS || contagemPontos(todos).opcoes.some(([n]) => n === salvo))) setPonto(salvo);
      setCarregado(true);
    });
    return () => {
      vivo = false;
    };
  }, [carregar]);

  // ---------- tempo real ----------
  useEffect(() => {
    let caiu = false;
    const canal = sb
      .channel("convites")
      .on("postgres_changes", { event: "*", schema: "public", table: "contatos" }, (p) => aplicar(p.new as Contato))
      .on("postgres_changes", { event: "*", schema: "public", table: "config_mensagem" }, (p) => {
        if ((p.new as ConfigMensagem)?.tpl1 !== undefined) receberCfg(p.new as ConfigMensagem);
      })
      .subscribe((st) => {
        if (st === "SUBSCRIBED") {
          setConexao("on");
          if (caiu) carregar(); // recupera o que mudou enquanto estava sem conexão
          caiu = false;
        } else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT" || st === "CLOSED") {
          setConexao("off");
          caiu = true;
        }
      });
    return () => {
      sb.removeChannel(canal);
    };
  }, [sb, aplicar, receberCfg, carregar]);

  // ---------- imagem do convite ----------
  const imagemPath = cfgSalva?.imagem_path;
  useEffect(() => {
    if (!imagemPath) return;
    let url = "";
    let vivo = true;
    sb.storage
      .from("convites")
      .download(imagemPath)
      .then(({ data }) => {
        if (!vivo || !data) return;
        imgBlob.current = new Blob([data], { type: "image/png" });
        url = URL.createObjectURL(imgBlob.current);
        setImgUrl(url);
      });
    return () => {
      vivo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [sb, imagemPath]);

  // ---------- derivados ----------
  // Dados ligados (migração 0024, só Admin e Operação): dono provável de código, dado achado no site, duplicados e time.
  const { lig, recarregarLig } = useLigacoes(veTudo);
  const { ignorados, recarregarIgn } = useIgnorados(sb, veTudo);
  const duplicados = useMemo(() => possiveisDuplicados(contatos.map((c) => ({ ...c, email: c.email || "", cargo: c.cargo || "" })), ignorados), [contatos, ignorados]);
  const depois = async () => { await carregar(); await recarregarLig(); await recarregarIgn(); };
  const { avisoEl, avisar } = useAviso(sb, depois);
  const [editarDados, setEditarDados] = useState<Contato | null>(null);
  const [juntar, setJuntar] = useState<[ContatoLig, ContatoLig] | null>(null);
  const [anfitrioes, setAnfitrioes] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!veTudo) return;
    sb.from("anfitrioes").select("contato_id").then(({ data }) => setAnfitrioes(new Set((data || []).map((a) => a.contato_id as string))));
  }, [sb, veTudo, contatos]);
  const porIdLig = useMemo(() => new Map(contatos.map((c) => [c.id, c as ContatoLig])), [contatos]);

  // "Possíveis duplicados": todos de uma vez, sem os outros filtros, para revisar.
  const rows = useMemo(
    () => soDuplicados
      ? contatos.filter((c) => !c.removido_em && duplicados.has(c.id)).sort((a, b) => a.nome.localeCompare(b.nome, "pt"))
      : filtrar(contatos, { ponto, perfil, status, nota, busca, workshop, soComTelefone, verTime }),
    [contatos, ponto, perfil, status, nota, busca, workshop, soComTelefone, verTime, soDuplicados, duplicados],
  );
  const cont = contadores(rows);
  const pontos = useMemo(() => contagemPontos(contatos), [contatos]);
  const responsaveis = useMemo(() => listaResponsaveis(respAtivos, contatos), [respAtivos, contatos]);
  const segs = useMemo(() => segmentos(contatos.filter((c) => !c.removido_em)), [contatos]);
  const usados = useMemo(() => new Set(contatos.map((c) => c.cupom).filter(Boolean) as string[]), [contatos]);
  const ativos = useMemo(() => contatos.filter((c) => !c.removido_em), [contatos]);
  const primeiro = rows[0] || ativos[0];

  // se o ponto escolhido sumiu das opções, volta para "Todos"
  useEffect(() => {
    if (carregado && ponto !== TODOS && !pontos.opcoes.some(([n]) => n === ponto)) setPonto(TODOS);
  }, [carregado, ponto, pontos]);

  // Esc fecha janelas
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setImgBox(false);
        setHist(null);
        setPedidoCupom(null);
      }
    };
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, []);

  function mudarFiltro<T>(set: (v: T) => void) {
    return (v: T) => {
      set(v);
      setShown(PAGINA);
    };
  }

  // ---------- escritas ----------
  async function rpc<T>(nome: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await sb.rpc(nome, args);
    if (error) throw error;
    return data as T;
  }

  async function registrar(c: Contato | null, tipo: string) {
    try {
      const row = await rpc<Contato | null>("registrar_acao", { p_id: c ? c.id : null, p_tipo: tipo });
      aplicar(row);
    } catch {
      toast("Não consegui salvar o status. Tente de novo.");
    }
  }

  async function copiarConvite(c: Contato) {
    const ok = await copyText(renderMsg(c, 1, rascunho));
    if (!ok) return toast("Não deu para copiar. Tente de novo.");
    toast(`Convite de ${firstName(c.nome)} copiado`);
    registrar(c, "copia_convite");
  }

  async function copiarDetalhes(c: Contato) {
    const ok = await copyText(renderMsg(c, 2, rascunho));
    if (!ok) return toast("Não deu para copiar. Tente de novo.");
    toast(`Detalhes de ${firstName(c.nome)} copiados`);
    registrar(c, "copia_detalhes");
  }

  async function copiarImagem(c: Contato | null) {
    let ok = false;
    try {
      if (!window.ClipboardItem || !navigator.clipboard?.write) throw new Error("sem suporte");
      const blob = imgBlob.current
        ? Promise.resolve(imgBlob.current)
        : sb.storage.from("convites").download(imagemPath || "").then(({ data }) => new Blob([data!], { type: "image/png" }));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      ok = true;
    } catch {
      ok = false;
    }
    if (ok) {
      toast("Imagem copiada. Cole no WhatsApp e depois cole o convite como legenda.");
      registrar(c, "copia_imagem");
    } else setImgBox(true);
  }

  async function mudarStatus(c: Contato, st: string, aviso?: string) {
    try {
      aplicar(await rpc<Contato>("mudar_status", { p_id: c.id, p_status: st }));
      if (aviso) toast(aviso);
    } catch (e) {
      toast(/precisa_cadastro_parceiro/.test(String((e as { message?: string })?.message))
        ? "\"Anfitrião ativo\" é só para parceiro cadastrado e ativo. Peça a Admin ou Operação para cadastrar no CRM de Parceiros."
        : "Não consegui salvar o status. Tente de novo.");
    }
  }

  function alternarPotencial(c: Contato) {
    if (c.status === SEMP) mudarStatus(c, "A contatar", `${firstName(c.nome)} voltou para a lista`);
    else mudarStatus(c, SEMP, `${firstName(c.nome)} marcado como sem perfil para parceria nem para cliente`);
  }

  async function mudarPerfil(c: Contato, tipo: string) {
    try {
      aplicar(await rpc<Contato>("mudar_tipo", { p_id: c.id, p_tipo: tipo }));
      toast(`${firstName(c.nome)} agora tem o perfil ${rotuloPerfil(tipo)}`);
    } catch {
      toast("Não consegui salvar o perfil. Tente de novo.");
    }
  }

  async function mudarPonto(c: Contato, p: string) {
    try {
      aplicar(await rpc<Contato>("mudar_ponto", { p_id: c.id, p_ponto: p }));
      toast(p ? `${firstName(c.nome)} agora é contato de ${p}` : `${firstName(c.nome)} ficou sem ponto de contato`);
    } catch {
      toast("Não consegui salvar o ponto de contato. Tente de novo.");
    }
  }

  async function remover(c: Contato) {
    if (armado !== c.id) {
      setArmado(c.id);
      setTimeout(() => setArmado((a) => (a === c.id ? null : a)), 4000);
      return;
    }
    setArmado(null);
    try {
      aplicar(await rpc<Contato>("remover_indicacao", { p_id: c.id }));
      toast("Indicação removida");
    } catch {
      toast("Não consegui remover. Tente de novo.");
    }
  }

  async function abrirHistorico(c: Contato) {
    setHist({ c, eventos: null });
    const { data, error } = await sb.from("eventos").select("*").eq("contato_id", c.id).order("em", { ascending: false }).limit(300);
    setHist((h) => (h && h.c.id === c.id ? { c, eventos: (data as Evento[]) || [], erro: !!error } : h));
  }

  // ---------- exportação ----------
  async function copiarAcompanhamento() {
    const linhas = linhasExport(rows);
    if (!linhas.length) return toast("Nenhuma alteração nesse filtro ainda");
    const ok = await copyText(paraTSV(linhas));
    toast(ok ? `${linhas.length} linhas copiadas. Cole na planilha.` : "Não deu para copiar.");
  }

  function baixarCSV() {
    const linhas = linhasExport(rows);
    if (!linhas.length) return toast("Nenhuma alteração nesse filtro ainda");
    const url = URL.createObjectURL(new Blob([paraCSV(linhas)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `acompanhamento-convites-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`${linhas.length} linhas no arquivo CSV.`);
  }

  // ---------- editor ----------
  function editar(campo: keyof Rascunho, valor: string) {
    setRascunho((r) => ({ ...r, [campo]: valor }));
    setSavedTxt("Alterações não salvas");
  }

  function inserirVariavel(v: string) {
    const qual = ultimoTa.current;
    const ta = (qual === "tpl1" ? tpl1Ref : tpl2Ref).current;
    if (!ta) return;
    const p = ta.selectionStart;
    const novo = ta.value.slice(0, p) + v + ta.value.slice(ta.selectionEnd);
    editar(qual, novo);
    requestAnimationFrame(() => {
      ta.focus();
      ta.selectionStart = ta.selectionEnd = p + v.length;
    });
  }

  async function salvarMensagem() {
    try {
      const c = await rpc<ConfigMensagem>("salvar_mensagem", {
        p_tpl1: rascunho.tpl1, p_tpl2: rascunho.tpl2, p_data: rascunho.data_evento, p_local: rascunho.local, p_link: rascunho.link,
      });
      cfgAtual.current = c;
      cfgPendente.current = null;
      setCfgSalva(c);
      setSavedTxt("Salvo para todo o time");
    } catch {
      setSavedTxt("Não salvou. Tente de novo.");
    }
  }

  function voltarOriginal() {
    setRascunho((r) => ({ ...r, tpl1: DEFAULT_TPL1, tpl2: DEFAULT_TPL2 }));
    setSavedTxt("Texto original restaurado. Clique em Salvar para manter.");
  }

  async function trocarImagem(arquivo: File | undefined) {
    if (!arquivo) return;
    if (!arquivo.type.startsWith("image/")) return toast("Escolha um arquivo de imagem.");
    setEnviandoImg(true);
    try {
      const png = await paraPng(arquivo);
      const path = `convite-${Date.now()}.png`;
      const up = await sb.storage.from("convites").upload(path, png, { contentType: "image/png" });
      if (up.error) throw up.error;
      receberCfg(await rpc<ConfigMensagem>("salvar_imagem", { p_path: path }));
      toast("Imagem do convite trocada para todo o time");
    } catch {
      toast("Não consegui trocar a imagem. Tente de novo.");
    }
    setEnviandoImg(false);
    if (arquivoRef.current) arquivoRef.current.value = "";
  }

  const focoEntrou = () => {
    focoEditor.current = true;
  };
  const focoSaiu = (e: React.FocusEvent<HTMLElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    focoEditor.current = false;
    const p = cfgPendente.current;
    if (p) {
      cfgPendente.current = null;
      setRascunho(rascunhoDe(p));
      setSavedTxt("Atualizado com a versão salva por outra pessoa");
    }
  };

  // ---------- nova indicação ----------
  function abrirNovo() {
    setNNome(""); setNEmpresa(""); setNTel(""); setNSeg(""); setNCupom("");
    setNTipo("Parceiro"); setNNota("");
    setNPonto(ponto !== TODOS && ponto !== SEM_PONTO ? ponto : !veTudo ? responsavel : "");
    setCupomManual(false); setNErr("");
    setNovoAberto(true);
    requestAnimationFrame(() => {
      novoRef.current?.scrollIntoView({ block: "nearest" });
      nNomeRef.current?.focus();
    });
  }

  // Pede ao weevoedu.com que crie o cupom no Stripe. Se não der, fica o caminho manual (mensagem ao Raí).
  async function gerarCupomAutomatico(c: Contato) {
    if (!c.cupom) return setCupomAuto("manual");
    setCupomAuto("gerando");
    try {
      const r = await fetch("/api/cupons/gerar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contato_id: c.id }) });
      const d = await r.json().catch(() => ({}));
      setCupomAuto(d.ok ? "criado" : "manual");
    } catch {
      setCupomAuto("manual");
    }
  }

  async function salvarNovo() {
    const nome = nNome.trim();
    const p = nPonto.trim();
    if (!nome) return setNErr("Preencha o nome da indicação.");
    if (!p) return setNErr("Escolha quem é o ponto de contato.");
    if (telefoneRepetido(nTel, contatos)) return setNErr("Esse telefone já está na base. Busque pelo nome antes de cadastrar de novo.");
    setSalvandoNovo(true);
    try {
      const row = await rpc<Contato>("criar_indicacao", {
        p_id: idIndicacao(nome), p_nome: nome, p_empresa: nEmpresa.trim(), p_telefone: nTel.trim(), p_segmento: nSeg.trim(),
        p_tipo: nTipo, p_nota: nNota === "" ? null : Number(nNota), p_ponto: p, p_cupom: nCupom.trim() || genCupom(nome, usados),
      });
      aplicar(row);
      setNovoAberto(false);
      setBusca("");
      toast(`${firstName(nome)} adicionado para ${p}`);
      setPedidoCupom(row);
      gerarCupomAutomatico(row);
    } catch (e) {
      const m = String((e as { message?: string })?.message || "");
      setNErr(m.includes("telefone_duplicado") ? "Esse telefone já está na base. Busque pelo nome antes de cadastrar de novo." : "Não consegui salvar. Tente de novo.");
    }
    setSalvandoNovo(false);
  }

  // ---------- tela ----------
  const syncTxt =
    conexao === "on" ? "Acompanhamento compartilhado com o time" : conexao === "off" ? "Sem conexão com o acompanhamento" : "Conectando acompanhamento…";

  function card(c: Contato) {
    const st = c.status;
    const dead = st === SEMP;
    const sent = st !== "A contatar" && !dead;
    const emp = cleanEmpresa(c.empresa);
    const pAtual = pontoOf(c);
    return (
      <div key={c.id} className={`row ${sent ? "sent" : ""} ${dead ? "dead" : ""}`}>
        <div className="info">
          <div className="l1">
            <span className="name">{c.nome}</span>
            <span className={`co ${emp ? "" : "vazia"}`}>{emp || "Empresa não informada"}</span>
            <span className="chips">
              {c.tipo && <span className={`chip ${c.tipo === "Parceiro" ? "parc" : "cli"}`}>{rotuloPerfil(c.tipo)}</span>}
              {c.nota != null && <span className={`chip n${c.nota}`}>Nota {c.nota}</span>}
              {c.segmento && <span className="chip">{c.segmento}</span>}
              {c.veio_workshop && <span className="chip veio">Já veio ao workshop</span>}
              {c.origem === "indicacao" && <span className="chip novo-chip">Nova indicação</span>}
              {dead && <span className="chip semtag">Sem perfil para parceria nem para cliente</span>}
            </span>
          </div>
          <div className="l2">
            <TelefoneCard telefone={c.telefone} />
            <span className="mono cup">{c.cupom || "Sem cupom"}</span>
            <button type="button" className="linkbtn lapis" onClick={() => setEditarDados(c)} aria-label={`Editar dados de ${c.nome}`}>✎ Editar dados</button>
            {c.status_atualizado_em ? (
              <button type="button" className="when" onClick={() => abrirHistorico(c)} title="Ver o histórico deste contato">
                Atualizado {fmtWhen(c.status_atualizado_em)}
              </button>
            ) : (pontoAlterado(c) || c.origem === "indicacao") && (
              <button type="button" className="when" onClick={() => abrirHistorico(c)}>Histórico</button>
            )}
          </div>
          {c.tipo === "Parceiro" && !!lig?.donos[c.id]?.length && (
            <SeloDono c={c} donos={lig.donos[c.id]} podeAgir={veTudo} depois={depois} avisar={avisar}
              editarDetalhes={() => { window.location.href = "/parceiros#anfitrioes"; }} />
          )}
          {!!lig?.sugestoes[c.id]?.length && <Sugestoes c={c} lista={lig.sugestoes[c.id]} sb={sb} depois={depois} avisar={avisar} />}
          {!!duplicados.get(c.id)?.length && (
            <LinhaDuplicado dups={duplicados.get(c.id)!} porId={porIdLig} podeAgir={veTudo}
              juntar={(o) => setJuntar([c, o])} ignorar={(o) => naoEDuplicado(sb, c, o, avisar, depois)} />
          )}
          {(c.do_time || lig?.time[c.id]) && <LinhaTime c={c} motivo={lig?.time[c.id]} sb={sb} depois={depois} avisar={avisar} />}
        </div>
        <div className="right">
          <div className="sels">
            <label className="mini">
              Contato
              <select className="ponto" value={pAtual} onChange={(e) => mudarPonto(c, e.target.value)} aria-label={`Ponto de contato de ${c.nome}`}>
                <option value="">Sem ponto de contato</option>
                {opcoesPonto(pAtual, responsaveis).map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label className="mini">
              Perfil
              <select value={c.tipo || ""} onChange={(e) => mudarPerfil(c, e.target.value)} aria-label={`Perfil de ${c.nome}`}>
                {PERFIS.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}
              </select>
            </label>
            <label className="mini">
              Status
              <select value={st} onChange={(e) => mudarStatus(c, e.target.value)} aria-label={`Status de ${c.nome}`}>
                {(STATUSES.includes(st) ? STATUSES : [st, ...STATUSES]).map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          </div>
          <div className="acts">
            <button className={`primary ${sent ? "done" : ""}`} type="button" onClick={() => copiarConvite(c)}>
              {sent ? "Copiar de novo" : "Copiar convite"}
            </button>
            <button type="button" onClick={() => copiarImagem(c)} title="Copiar a arte do convite">Copiar imagem</button>
            <button type="button" onClick={() => copiarDetalhes(c)} title="Copiar a mensagem 2, com data, local e cupom">Copiar detalhes</button>
            {ETAPAS_VEIO.includes(st) && pAtual && (
              <button type="button" onClick={() => setAgradecer(c)} title={`Agradecer ${pAtual} por ter convidado ${c.nome}`}>Agradecer quem convidou</button>
            )}
            <button type="button" className="semp" onClick={() => alternarPotencial(c)}>{dead ? "Tem perfil" : "Sem perfil"}</button>
            {c.origem === "indicacao" && (
              <button type="button" onClick={() => remover(c)}>{armado === c.id ? "Confirmar remoção" : "Remover"}</button>
            )}
            {veTudo && !c.do_time && (
              <button type="button" onClick={() => marcarTime(sb, c, true, avisar, depois)} title="Do time Weevo/Grupo SB: sai das listas de convite e de parceria">Do time</button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap">
      <header className="top">
        <div>
          <h1>Convites de Parceiros Weevo</h1>
          <p className="sub">Filtre pelo ponto de contato, copie o convite, mande os detalhes quando a pessoa topar e marque o andamento.</p>
        </div>
        <div className="top-right">
          <div className="sync" role="status">
            <span className={`dot ${conexao === "on" ? "on" : conexao === "off" ? "off" : ""}`} />
            <span>{syncTxt}</span>
          </div>
          <div className="user">
            <span>{nomes[email] || email}</span>
            {operacao && <a className="linkbtn" href="/collab">CRM novo</a>}
            {operacao && <a className="linkbtn" href="/parceiros">CRM de Parceiros</a>}
            {admin && <a className="linkbtn" href="/admin">Administração</a>}
            <form action="/auth/sair" method="post">
              <button type="submit" className="linkbtn">Sair</button>
            </form>
          </div>
        </div>
      </header>

      {carregado && !rascunho.data_evento.trim() && (
        <div className="alert">
          Preencha a <b>data do próximo workshop</b> na mensagem padrão antes de enviar. Sem ela, a mensagem sai com &quot;a definir&quot;.
        </div>
      )}
      {erroCarga && <div className="alert" role="alert">{erroCarga}</div>}
      {!veTudo && !responsavel && (
        <div className="alert" role="alert">Seu usuário ainda não está ligado a um ponto de contato, então a lista fica vazia. Peça ao Raí para ligar seu e-mail na Administração.</div>
      )}
      {!veTudo && responsavel && <p className="sub">Você vê os contatos da sua carteira: <b>{responsavel}</b>.</p>}

      <details className="editor" open={editorAberto} onToggle={(e) => setEditorAberto((e.currentTarget as HTMLDetailsElement).open)}>
        <summary>
          <span>Editar mensagem padrão de convite</span>
          <span className="hint">{editorAberto ? "Recolher" : "Abrir editor"}</span>
        </summary>
        <div className="ed-body">
          <div className="ed-fields" onFocus={focoEntrou} onBlur={focoSaiu}>
            <div className="ed-fields" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
              <label className="f" htmlFor="fData">
                Data e horário
                <input id="fData" placeholder="Ex.: 14/10 (terça), 16h às 20h" value={rascunho.data_evento} onChange={(e) => editar("data_evento", e.target.value)} />
              </label>
              <label className="f" htmlFor="fLink">
                Link de inscrição
                <input id="fLink" placeholder="weevoedu.com" value={rascunho.link} onChange={(e) => editar("link", e.target.value)} />
              </label>
            </div>
            <label className="f" htmlFor="fLocal">
              Local
              <input id="fLocal" value={rascunho.local} onChange={(e) => editar("local", e.target.value)} />
            </label>
            <label className="f" htmlFor="fTpl">
              Mensagem 1: convite (valida o interesse)
              <textarea id="fTpl" ref={tpl1Ref} value={rascunho.tpl1} onFocus={() => (ultimoTa.current = "tpl1")} onChange={(e) => editar("tpl1", e.target.value)} />
            </label>
            <label className="f" htmlFor="fTpl2">
              Mensagem 2: detalhes (enviar depois que ele topar)
              <textarea id="fTpl2" ref={tpl2Ref} value={rascunho.tpl2} onFocus={() => (ultimoTa.current = "tpl2")} onChange={(e) => editar("tpl2", e.target.value)} />
            </label>
            <div className="vars">Formatação do WhatsApp: *negrito*.</div>
            <div className="vars">
              Variáveis:
              {VARIAVEIS.map((v) => (
                <button key={v} type="button" className="var" onMouseDown={(e) => e.preventDefault()} onClick={() => inserirVariavel(v)} title={`Inserir ${v} na mensagem`}>
                  {v}
                </button>
              ))}
            </div>
            <div className="vars">Trecho entre <code>[[ ]]</code> some quando a variável dentro dele estiver vazia.</div>
            <div className="vars">Trecho entre <code>[[parceiro: ]]</code> só aparece para quem tem perfil Parceiro.</div>
            <div className="ed-actions">
              <button className="primary" type="button" onClick={salvarMensagem}>Salvar mensagem</button>
              <button type="button" onClick={voltarOriginal}>Voltar ao texto original</button>
              <span className="saved" role="status">{savedTxt}</span>
            </div>
          </div>
          <div>
            <div className="prev-title">Prévia da mensagem 1 (1º contato da lista)</div>
            <div className="preview" dangerouslySetInnerHTML={{ __html: primeiro ? waHtml(renderMsg(primeiro, 1, rascunho)) : "" }} />
            <div className="thumb">
              {imgUrl && <img src={imgUrl} alt="Arte do convite" />}
              <div>
                <div className="prev-title">Imagem enviada com o convite</div>
                <div className="upload">
                  <button type="button" onClick={() => copiarImagem(null)}>Copiar imagem</button>
                  <button type="button" onClick={() => arquivoRef.current?.click()} disabled={enviandoImg}>
                    {enviandoImg ? "Enviando..." : "Trocar imagem"}
                  </button>
                  <input ref={arquivoRef} type="file" accept="image/*" aria-label="Escolher nova imagem do convite" onChange={(e) => trocarImagem(e.target.files?.[0])} />
                </div>
              </div>
            </div>
            <div className="prev-title" style={{ marginTop: 14 }}>Prévia da mensagem 2</div>
            <div className="preview" dangerouslySetInnerHTML={{ __html: primeiro ? waHtml(renderMsg(primeiro, 2, rascunho)) : "" }} />
          </div>
        </div>
      </details>

      <div className="bar">
        <div className="busca">
          <svg className="lupa" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <path d="M16.5 16.5 21 21" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
          <input type="search" placeholder="Buscar pelo nome da pessoa ou da empresa" aria-label="Buscar pelo nome da pessoa ou da empresa"
            value={busca} onChange={(e) => mudarFiltro(setBusca)(e.target.value)} />
          {busca && <button type="button" onClick={() => mudarFiltro(setBusca)("")}>Limpar busca</button>}
        </div>
        {busca.trim() && (
          <div className="busca-aviso" role="status">
            Buscando em toda a base, sem os filtros abaixo. Eles voltam a valer quando você limpar a busca.
          </div>
        )}
        <div className={`filters ${busca.trim() ? "pausado" : ""}`}>
          <select aria-label="Ponto de contato" value={ponto} onChange={(e) => { mudarFiltro(setPonto)(e.target.value); gravarFiltro(e.target.value); }}>
            <option value={TODOS}>Todos os pontos de contato ({pontos.total})</option>
            {pontos.opcoes.map(([n, q]) => <option key={n} value={n}>{n} ({q})</option>)}
          </select>
          <select aria-label="Perfil" value={perfil} onChange={(e) => mudarFiltro(setPerfil)(e.target.value)}>
            <option value="">Todos os perfis</option>
            <option value="Parceiro">Parceiro</option>
            <option value="Cliente">Potencial cliente</option>
            <option value={SEM_PERFIL}>Nenhum perfil</option>
          </select>
          <select aria-label="Status" value={status} onChange={(e) => mudarFiltro(setStatus)(e.target.value)}>
            <option value="">Todos os status</option>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <select aria-label="Nota mínima" value={nota} onChange={(e) => mudarFiltro(setNota)(Number(e.target.value))}>
            <option value={0}>Qualquer nota</option>
            <option value={3}>Nota 3 ou mais</option>
            <option value={4}>Nota 4 ou mais</option>
            <option value={5}>Só nota 5</option>
          </select>
        </div>
        <div className="toggles">
          <label htmlFor="tVeio">
            Workshop
            <select id="tVeio" value={workshop} onChange={(e) => mudarFiltro(setWorkshop)(e.target.value)} style={{ width: "auto" }}>
              <option value="nao">Ainda não vieram</option>
              <option value="sim">Só quem já veio</option>
              <option value="">Todos</option>
            </select>
          </label>
          <label htmlFor="tFone">
            <input type="checkbox" id="tFone" checked={soComTelefone} onChange={(e) => mudarFiltro(setSoComTelefone)(e.target.checked)} /> Só quem tem telefone
          </label>
          <label htmlFor="tDup" title="Mostra todos os possíveis duplicados de uma vez, sem os outros filtros">
            <input type="checkbox" id="tDup" checked={soDuplicados} onChange={(e) => mudarFiltro(setSoDuplicados)(e.target.checked)} /> Possíveis duplicados ({duplicados.size})
          </label>
          <label htmlFor="tTime" title="Quem é do time Weevo/Grupo SB fica fora da lista de convites">
            <input type="checkbox" id="tTime" checked={verTime} onChange={(e) => mudarFiltro(setVerTime)(e.target.checked)} /> Só quem é do time
          </label>
          <span className="spacer" />
          <button type="button" onClick={copiarAcompanhamento}>Copiar acompanhamento</button>
          <button type="button" onClick={baixarCSV}>Baixar CSV</button>
          <button type="button" onClick={() => setCuponsAberto(true)}>Cupons</button>
          <button type="button" className="primary" onClick={abrirNovo}>+ Nova indicação</button>
        </div>
        <div className="stats">
          <div className="stat"><b>{cont.contatos}</b> contatos</div>
          <div className="stat"><b>{cont.contatados}</b> já contatados</div>
          <div className="stat"><b>{cont.interessados}</b> aceitaram o convite</div>
          <div className="stat"><b>{cont.inscritos}</b> se inscreveram</div>
          <div className="stat"><b>{cont.vieram}</b> foram ao workshop</div>
          <div className="stat"><b>{cont.indicaram}</b> indicaram</div>
          <div className="stat"><b>{cont.semPerfil}</b> sem perfil</div>
        </div>
      </div>

      {novoAberto && (
        <section className="novo" ref={novoRef} aria-labelledby="novoTitle">
          <h2 id="novoTitle">Nova indicação de parceiro</h2>
          <div className="novo-grid">
            <label className="f wide" htmlFor="nNome">
              Nome *
              <input id="nNome" ref={nNomeRef} autoComplete="off" value={nNome}
                onChange={(e) => { setNNome(e.target.value); if (!cupomManual) setNCupom(genCupom(e.target.value, usados)); }} />
            </label>
            <label className="f wide" htmlFor="nEmpresa">
              Empresa
              <input id="nEmpresa" autoComplete="off" value={nEmpresa} onChange={(e) => setNEmpresa(e.target.value)} />
            </label>
            <label className="f" htmlFor="nTel">
              Telefone
              <input id="nTel" inputMode="tel" placeholder="(84) 99999-9999" value={nTel} onChange={(e) => setNTel(e.target.value)} />
            </label>
            <label className="f" htmlFor="nSeg">
              Segmento
              <input id="nSeg" list="segList" autoComplete="off" value={nSeg} onChange={(e) => setNSeg(e.target.value)} />
              <datalist id="segList">{segs.map((s) => <option key={s} value={s} />)}</datalist>
            </label>
            <label className="f" htmlFor="nTipo">
              Perfil
              <select id="nTipo" value={nTipo} onChange={(e) => setNTipo(e.target.value)}>
                {PERFIS.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}
              </select>
            </label>
            <label className="f" htmlFor="nNota">
              Possibilidade (0 a 5)
              <select id="nNota" value={nNota} onChange={(e) => setNNota(e.target.value)}>
                <option value="">Sem nota</option>
                {[5, 4, 3, 2, 1, 0].map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
            <label className="f wide" htmlFor="nPonto">
              Ponto de contato *
              <input id="nPonto" list="pontoList" autoComplete="off" value={nPonto} onChange={(e) => setNPonto(e.target.value)} />
              <datalist id="pontoList">{responsaveis.map((p) => <option key={p} value={p} />)}</datalist>
            </label>
            <label className="f wide" htmlFor="nCupom">
              Cupom (gerado pelo nome)
              <input id="nCupom" autoComplete="off" value={nCupom} onChange={(e) => { setNCupom(e.target.value); setCupomManual(!!e.target.value); }} />
            </label>
          </div>
          <div className="novo-actions">
            <button type="button" className="primary" onClick={salvarNovo} disabled={salvandoNovo}>Salvar indicação</button>
            <button type="button" onClick={() => setNovoAberto(false)}>Cancelar</button>
            <span className="err" role="alert">{nErr}</span>
          </div>
        </section>
      )}

      <div className="list">
        {!carregado && !erroCarga ? (
          <div className="carregando">Carregando contatos…</div>
        ) : rows.length ? (
          rows.slice(0, shown).map(card)
        ) : (
          <div className="empty">Nenhum contato com esses filtros. Troque o filtro &quot;Workshop&quot; para &quot;Todos&quot; ou troque o ponto de contato.</div>
        )}
      </div>
      {rows.length > shown && (
        <button className="more" type="button" onClick={() => setShown((s) => s + PAGINA)}>
          Mostrar mais ({rows.length - shown} restantes)
        </button>
      )}

      {imgBox && (
        <div className="imgbox" role="dialog" aria-modal="true" aria-label="Imagem do convite" onClick={(e) => e.target === e.currentTarget && setImgBox(false)}>
          <div className="imgbox-in">
            {imgUrl && <img src={imgUrl} alt="Arte do convite" />}
            <p>Não deu para copiar a imagem direto. No computador, clique com o botão direito e escolha &quot;Copiar imagem&quot;. No celular, toque e segure para salvar.</p>
            <button type="button" onClick={() => setImgBox(false)} autoFocus>Fechar</button>
          </div>
        </div>
      )}

      {hist && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="histTitle" onClick={(e) => e.target === e.currentTarget && setHist(null)}>
          <div className="modal-in">
            <h2 id="histTitle">Histórico de {hist.c.nome}</h2>
            {hist.eventos === null ? (
              <p className="sub">Carregando…</p>
            ) : hist.erro ? (
              <p className="err">Não consegui carregar o histórico. Tente de novo.</p>
            ) : hist.eventos.length === 0 ? (
              <p className="sub">Nenhuma alteração registrada ainda.</p>
            ) : (
              <ul className="hist">
                {hist.eventos.map((e) => (
                  <li key={e.id}>
                    <span className="h-when">{fmtWhen(e.em)}</span> · {e.usuario_email === "importacao" ? "Importação" : nomes[e.usuario_email || ""] || e.usuario_email || "?"} · {descreverEvento(e)}
                  </li>
                ))}
              </ul>
            )}
            <button type="button" onClick={() => setHist(null)} autoFocus>Fechar</button>
          </div>
        </div>
      )}

      {pedidoCupom && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="cupomTitle">
          <div className="modal-in">
            {cupomAuto === "gerando" ? (
              <>
                <h2 id="cupomTitle">Indicação salva</h2>
                <p className="sub" role="status">Criando o cupom <b className="mono">{pedidoCupom.cupom}</b> na plataforma de inscrição…</p>
              </>
            ) : cupomAuto === "criado" ? (
              <>
                <h2 id="cupomTitle">Indicação salva e cupom criado</h2>
                <p className="sub" role="status">
                  O cupom <b className="mono">{pedidoCupom.cupom}</b> já está ativo (100% de desconto, 1 uso). Pode mandar o convite para {firstName(pedidoCupom.nome)}.
                </p>
                <div className="novo-actions">
                  <button type="button" className="primary" autoFocus
                    onClick={async () => toast((await copyText(pedidoCupom.cupom || "")) ? "Cupom copiado" : "Não deu para copiar. Tente de novo.")}>
                    Copiar cupom
                  </button>
                  <button type="button" onClick={() => setPedidoCupom(null)}>Fechar</button>
                </div>
              </>
            ) : (
            <>
            <h2 id="cupomTitle">Indicação salva. Agora peça o cupom ao Raí</h2>
            <p className="sub">Envie esta mensagem para o Raí no WhatsApp. Ele cria o cupom de {firstName(pedidoCupom.nome)} na plataforma de inscrição.</p>
            <div className="preview" dangerouslySetInnerHTML={{ __html: waHtml(msgPedidoCupom(pedidoCupom)) }} />
            <div className="novo-actions">
              <button type="button" className="primary" autoFocus
                onClick={async () => toast((await copyText(msgPedidoCupom(pedidoCupom))) ? "Mensagem copiada. Cole no WhatsApp do Raí." : "Não deu para copiar. Tente de novo.")}>
                Copiar mensagem
              </button>
              <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(msgPedidoCupom(pedidoCupom))}`} target="_blank" rel="noopener">
                Abrir no WhatsApp
              </a>
              <button type="button" onClick={() => setPedidoCupom(null)}>Fechar</button>
            </div>
            </>
            )}
          </div>
        </div>
      )}

      {agradecer && (
        <ModalAgradecer para={pontoOf(agradecer)} telefone="" texto={msgAgradecimento(agradecer, contatos)} toast={toast} fechar={() => setAgradecer(null)} />
      )}

      {cuponsAberto && (
        <CuponsPainel sb={sb} admin={admin} veTudo={veTudo} contatos={contatos} toast={toast} fechar={() => setCuponsAberto(false)} aoMudarContatos={async () => { await carregar(); }} />
      )}

      {editarDados && (
        <ModalEditarDados c={editarDados} sb={sb} sugestoes={lig?.sugestoes[editarDados.id]} fechar={() => setEditarDados(null)} depois={depois} avisar={avisar} />
      )}
      {juntar && <ModalJuntar a={juntar[0]} b={juntar[1]} anfitrioes={anfitrioes} sb={sb} fechar={() => setJuntar(null)} depois={depois} avisar={avisar} />}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
      {avisoEl}
    </div>
  );
}
