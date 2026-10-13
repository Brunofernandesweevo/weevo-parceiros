"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TIPOS_CRIAVEIS, TIPOS_CUPOM, catalogoCupons, descRegra, type Anfitriao, type Codigo, type CupomAvulso, type CupomPonto, type TipoCupom } from "@/lib/parceiros";
import { genCupom, type Contato } from "@/lib/regras";
import { baixarCSV, copyText } from "@/lib/navegador";
import { origemDoCodigo, resumoPorQuem, type UsoCupom } from "@/lib/usos-cupom";

// Painel de cupons da página de convites. Cada pessoa vê os cupons da própria carteira e as cortesias que criou;
// Admin e Operação veem tudo e também geram pacotes de anfitrião.
type Props = {
  sb: SupabaseClient;
  admin: boolean;
  veTudo: boolean;
  contatos: Contato[];
  toast: (m: string) => void;
  fechar: () => void;
  aoMudarContatos: () => Promise<void> | void;
};

const MOTIVOS: Record<string, string> = {
  nao_configurado: "A ligação com a landing page ainda não foi configurada. O cupom ficou salvo como pendente.",
  lp_sem_senha: "A landing page ainda não tem a senha de integração. O cupom ficou salvo como pendente.",
  senha_invalida: "A landing page recusou a senha de integração. O cupom ficou salvo como pendente.",
};

const resumoLeads = (res: { usos?: number; convidados?: number; contatos?: number }, verbo: string) =>
  `${res.usos ?? 0} usos de cupom ${verbo}` +
  (res.convidados ? ` · ${res.convidados} convidado(s) de parceiros no funil` : "") +
  (res.contatos ? ` · ${res.contatos} contato(s) da base avançaram no funil` : "");

function erroAmigavel(e: unknown) {
  const m = String((e as { message?: string })?.message || e || "");
  if (/fora_da_carteira|row-level security|permission/i.test(m)) return "Esse contato não está na sua carteira.";
  if (/anfitriao_nao_ativo/.test(m)) return "Só parceiro com situação Ativo recebe códigos.";
  if (/pkey|codigo_em_uso/.test(m)) return "Esse código já existe. Escolha outro.";
  if (/check|codigo_livre/.test(m)) return "Confira desconto e motivo (código livre exige motivo e é só para o admin).";
  return "Não consegui salvar. Tente de novo.";
}

export default function CuponsPainel({ sb, admin, veTudo, contatos, toast, fechar, aoMudarContatos }: Props) {
  const [codigos, setCodigos] = useState<Codigo[]>([]);
  const [anfitrioes, setAnfitrioes] = useState<Anfitriao[]>([]);
  const [avulsos, setAvulsos] = useState<CupomAvulso[]>([]);
  const [doPonto, setDoPonto] = useState<CupomPonto[]>([]);
  const [busca, setBusca] = useState("");
  const [fTipo, setFTipo] = useState<"" | TipoCupom>("");
  const [fLp, setFLp] = useState("");
  const [mostrar, setMostrar] = useState(100);
  const [criando, setCriando] = useState(false);
  const [usos, setUsos] = useState<UsoCupom[]>([]);
  const [verUsos, setVerUsos] = useState(false);
  const [importando, setImportando] = useState(false);

  const carregar = useCallback(async () => {
    const [a, c, v, u, p] = await Promise.all([
      veTudo ? sb.from("anfitrioes").select("*") : Promise.resolve({ data: [] }),
      veTudo ? sb.from("codigos").select("*").order("numero") : Promise.resolve({ data: [] }),
      sb.from("cupons_avulsos").select("*").order("criado_em", { ascending: false }),
      sb.from("usos_cupom").select("*").order("usado_em", { ascending: false }),
      sb.from("cupons_ponto").select("*").order("criado_em", { ascending: false }),
    ]);
    setAnfitrioes((a.data as Anfitriao[]) || []);
    setCodigos((c.data as Codigo[]) || []);
    setAvulsos((v.data as CupomAvulso[]) || []);
    setUsos((u.data as UsoCupom[]) || []);
    setDoPonto((p.data as CupomPonto[]) || []);
  }, [sb, veTudo]);
  useEffect(() => { carregar(); }, [carregar]);

  const porId = useMemo(() => new Map(contatos.map((c) => [c.id, c])), [contatos]);
  const nomeDe = useCallback((id: string) => { const c = porId.get(id); return c ? c.nome + (c.empresa ? ` (${c.empresa})` : "") : id; }, [porId]);
  const todos = useMemo(() => catalogoCupons(contatos, codigos, avulsos, nomeDe, doPonto), [contatos, codigos, avulsos, nomeDe, doPonto]);
  const usosPorCodigo = useMemo(() => {
    const m = new Map<string, UsoCupom[]>();
    for (const u of usos) m.set(u.codigo.toLowerCase(), [...(m.get(u.codigo.toLowerCase()) || []), u]);
    return m;
  }, [usos]);
  const resumo = useMemo(() => resumoPorQuem(usos, origemDoCodigo(contatos, codigos, avulsos, nomeDe, doPonto)), [usos, contatos, codigos, avulsos, nomeDe, doPonto]);
  const tipos = TIPOS_CUPOM.filter((t) => veTudo || t.valor !== "pacote");
  const linhas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return todos
      .filter((l) => (!fTipo || l.tipo === fTipo) && (!fLp || l.lp === fLp))
      .filter((l) => !q || `${l.codigo} ${l.paraQuem}`.toLowerCase().includes(q))
      .sort((a, b) => Number(a.lp === "criado") - Number(b.lp === "criado") || a.codigo.localeCompare(b.codigo));
  }, [todos, busca, fTipo, fLp]);

  async function chamar(url: string, corpo: unknown) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }).catch(() => null);
    return r ? await r.json().catch(() => ({})) : {};
  }

  async function criarConviteNaLP(contatoId: string) {
    const res = await chamar("/api/cupons/gerar", { contato_id: contatoId });
    await aoMudarContatos();
    toast(res.ok ? `Cupom ${res.codigo} ${res.ja_existia ? "já existia e foi marcado como criado" : "criado na landing page"}` : MOTIVOS[res.motivo] || "Não consegui criar na landing page agora.");
  }

  async function criarCortesiaNaLP(codigo: string) {
    const res = await chamar("/api/cupons/cortesia", { codigo });
    await carregar();
    toast(res.ok ? `Cortesia ${codigo} ${res.ja_existia ? "já existia na landing page" : "criada na landing page"}` : MOTIVOS[res.motivo] || "Não consegui criar na landing page agora.");
  }

  async function enviarPacotes() {
    const r = await fetch("/api/parceiros/stripe", { method: "POST" }).catch(() => null);
    const res = r ? await r.json().catch(() => ({})) : {};
    await carregar();
    toast(res.ok ? `Landing page: ${res.criados ?? 0} criados, ${res.ja_existiam ?? 0} já existiam, ${res.falhas ?? 0} falhas` : MOTIVOS[res.motivo] || "Não consegui falar com a landing page.");
  }

  async function atualizarUsos() {
    setImportando(true);
    const r = await fetch("/api/cupons/atualizar-usos", { method: "POST" }).catch(() => null);
    const res = r ? await r.json().catch(() => ({})) : {};
    setImportando(false);
    if (!res.ok) return toast(res.motivo === "nao_configurado" ? "A busca automática no weevoedu.com ainda não foi configurada. Use a importação do CSV por enquanto."
      : res.motivo === "senha_invalida" ? "O weevoedu.com recusou a senha da busca de leads."
      : res.motivo === "lp_sem_senha" ? "O weevoedu.com ainda não tem a senha da busca de leads."
      : "Não consegui falar com o weevoedu.com agora. Tente de novo.");
    await Promise.all([carregar(), aoMudarContatos()]);
    setVerUsos(true);
    toast(resumoLeads(res, "atualizados"));
  }

  async function importarLeads(arquivo: File | undefined) {
    if (!arquivo) return;
    setImportando(true);
    const r = await fetch("/api/cupons/importar-leads", { method: "POST", headers: { "Content-Type": "text/csv" }, body: await arquivo.text() }).catch(() => null);
    const res = r ? await r.json().catch(() => ({})) : {};
    setImportando(false);
    if (!res.ok) return toast(res.motivo === "sem_coluna_cupom" ? "Esse arquivo não tem a coluna \"cupom\". Baixe de novo no admin/dash." : "Não consegui importar. Tente de novo.");
    await Promise.all([carregar(), aoMudarContatos()]);
    setVerUsos(true);
    toast(resumoLeads(res, "importados"));
  }

  function exportar() {
    baixarCSV(`cupons-${new Date().toISOString().slice(0, 10)}.csv`, ["Código", "Tipo", "Para quem", "Desconto", "Usos", "Validade", "Landing page", "Situação"],
      linhas.map((l) => [l.codigo, TIPOS_CUPOM.find((t) => t.valor === l.tipo)?.rotulo, l.paraQuem, l.desconto, l.usos, l.validade, l.lp, l.situacao]));
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="painelCupons" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in largo">
        <div className="novo-actions" style={{ justifyContent: "space-between" }}>
          <h2 id="painelCupons">Cupons</h2>
          <button type="button" onClick={fechar}>Fechar</button>
        </div>
        <p className="sub">{veTudo ? "Todos os cupons do sistema." : "Cupons dos contatos da sua carteira e as cortesias que você criou."} O código sai sempre no padrão.</p>

        <div className="stats">
          {tipos.map((t) => (
            <button key={t.valor} type="button" className={`stat ${fTipo === t.valor ? "ativa" : ""}`} onClick={() => setFTipo(fTipo === t.valor ? "" : t.valor)} title={t.explica}>
              <b>{todos.filter((l) => l.tipo === t.valor).length}</b> {t.rotulo}
            </button>
          ))}
        </div>
        <div className="crm-barra">
          <input type="search" placeholder="Buscar código ou pessoa" aria-label="Buscar cupom" value={busca} onChange={(e) => { setBusca(e.target.value); setMostrar(100); }} />
          <select aria-label="Situação na landing page" value={fLp} onChange={(e) => setFLp(e.target.value)}>
            <option value="">Landing page: todos</option>
            <option value="pendente">Pendentes</option>
            <option value="criado">Criados</option>
            <option value="erro">Com erro</option>
            <option value="expirado">Expirados</option>
          </select>
          <button type="button" className="primary" onClick={() => setCriando(true)}>+ Criar cupom</button>
          <button type="button" onClick={exportar}>Baixar CSV</button>
          {veTudo && <button type="button" onClick={enviarPacotes}>Enviar pacotes e cortesias pendentes</button>}
          <button type="button" className={verUsos ? "primary" : ""} onClick={() => setVerUsos(!verUsos)}>Convites usados ({usos.length})</button>
          {veTudo && <button type="button" disabled={importando} onClick={atualizarUsos} title="Busca agora no weevoedu.com quem usou cada cupom. Acontece sozinho a cada 5 minutos.">{importando ? "Atualizando..." : "Atualizar convites usados"}</button>}
          {veTudo && (
            <label className="btn" title="Reserva: CSV baixado no admin/dash do weevoedu.com (precisa da coluna cupom)">
              {importando ? "Importando..." : "Importar CSV"}
              <input type="file" accept=".csv,text/csv" hidden disabled={importando} onChange={(e) => { importarLeads(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          )}
        </div>

        {verUsos && (
          <div className="tbl-wrap">
            <p className="sub">Quem se inscreveu no weevoedu.com usando cupom, agrupado por quem convidou. Convite ao parceiro conta para o ponto de contato; pacote, para o anfitrião.</p>
            {resumo.length === 0 ? <p className="sub">Nenhum uso registrado ainda.{veTudo ? " Use \"Atualizar convites usados\"." : ""}</p> : (
              <table className="admin-table">
                <thead><tr><th>Quem convidou</th><th>Tipo</th><th>Convites usados</th><th>Códigos</th></tr></thead>
                <tbody>
                  {resumo.map((l) => (
                    <tr key={l.tipo + l.quem}>
                      <td><b>{l.quem}</b></td>
                      <td>{l.tipo === "fora" ? <span className="chip">fora do sistema</span> : <span className={`chip tipo-${l.tipo}`}>{TIPOS_CUPOM.find((t) => t.valor === l.tipo)?.rotulo}</span>}</td>
                      <td>{l.usos}</td>
                      <td className="sub mono">{l.codigos.join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        <div className="tbl-wrap">
          <table className="admin-table">
            <thead><tr><th>Código</th><th>Tipo</th><th>Para quem</th><th>Desconto</th><th>Usos</th><th>Usado por</th><th>Validade</th><th>Landing page</th></tr></thead>
            <tbody>
              {linhas.slice(0, mostrar).map((l) => (
                <tr key={l.tipo + l.codigo}>
                  <td><span className="mono"><b>{l.codigo}</b></span> <button type="button" className="linkbtn" onClick={async () => toast((await copyText(l.codigo)) ? "Código copiado" : "Não deu para copiar.")}>Copiar</button></td>
                  <td><span className={`chip tipo-${l.tipo}`}>{TIPOS_CUPOM.find((t) => t.valor === l.tipo)?.rotulo}</span></td>
                  <td>{l.paraQuem}<div className="sub">{l.situacao}</div></td>
                  <td>{l.desconto}</td>
                  <td>{l.usos}</td>
                  <td>{(usosPorCodigo.get(l.codigo.toLowerCase()) || []).map((u) => (
                    <div key={u.chave}>{u.nome || u.email}<span className="sub"> · {u.usado_em ? new Date(u.usado_em).toLocaleDateString("pt-BR") : ""}{u.valor_pago ? ` · R$ ${u.valor_pago}` : ""}</span></div>
                  ))}</td>
                  <td className="sub">{l.validade}</td>
                  <td>
                    <span className={`chip lp-${l.lp}`}>{l.lp}</span>{" "}
                    {l.lp === "pendente" && l.tipo === "convite_parceiro" && <button type="button" className="linkbtn" onClick={() => criarConviteNaLP(l.ref)}>criar agora</button>}
                    {(l.lp === "pendente" || l.lp === "erro") && l.tipo === "cortesia" && <button type="button" className="linkbtn" onClick={() => criarCortesiaNaLP(l.codigo)}>criar agora</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {linhas.length === 0 && <p className="sub">Nenhum cupom com esses filtros.</p>}
        {linhas.length > mostrar && <button type="button" className="more" onClick={() => setMostrar(mostrar + 100)}>Mostrar mais ({linhas.length - mostrar} restantes)</button>}

        {criando && (
          <CriarCupom sb={sb} admin={admin} veTudo={veTudo} contatos={contatos} anfitrioes={anfitrioes} usadosBase={todos.map((l) => l.codigo)} nomeDe={nomeDe}
            fechar={() => setCriando(false)} toast={toast}
            criarConviteNaLP={criarConviteNaLP} criarCortesiaNaLP={criarCortesiaNaLP} enviarPacotes={enviarPacotes} recarregar={carregar} />
        )}
      </div>
    </div>
  );
}

function CriarCupom({ sb, admin, veTudo, contatos, anfitrioes, usadosBase, nomeDe, fechar, toast, criarConviteNaLP, criarCortesiaNaLP, enviarPacotes, recarregar }: {
  sb: SupabaseClient; admin: boolean; veTudo: boolean; contatos: Contato[]; anfitrioes: Anfitriao[]; usadosBase: string[];
  nomeDe: (id: string) => string; fechar: () => void; toast: (m: string) => void;
  criarConviteNaLP: (id: string) => Promise<void>; criarCortesiaNaLP: (c: string) => Promise<void>; enviarPacotes: () => Promise<void>; recarregar: () => Promise<void>;
}) {
  const [tipo, setTipo] = useState<TipoCupom | null>(null);
  const [erro, setErro] = useState("");
  const usados = useMemo(() => new Set(usadosBase), [usadosBase]);

  const [q, setQ] = useState("");
  const [contatoId, setContatoId] = useState<string | null>(null);
  const contato = contatoId ? contatos.find((c) => c.id === contatoId) : null;
  const achados = q.trim().length < 2 ? [] : contatos.filter((c) => !c.removido_em && `${c.nome} ${c.empresa} ${c.telefone}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 10);
  const cupomSugerido = contato && !contato.cupom ? genCupom(contato.nome, usados, "Convidado") : contato?.cupom || "";

  const [anfId, setAnfId] = useState("");
  const anf = anfitrioes.find((a) => a.contato_id === anfId);

  const [cli, setCli] = useState({ nome: "", empresa: "", whatsapp: "" });
  const [modo, setModo] = useState<"100" | "50" | "livre">("100");
  const [livreTipo, setLivreTipo] = useState<"percent" | "valor">("percent");
  const [livreValor, setLivreValor] = useState("");
  const [usos, setUsos] = useState("1");
  const [ilimitado, setIlimitado] = useState(false);
  const [validade, setValidade] = useState("");
  const [codigoLivre, setCodigoLivre] = useState(false);
  const [codigoManual, setCodigoManual] = useState("");
  const [motivo, setMotivo] = useState("");
  const codigoPadrao = cli.nome.trim() ? genCupom(cli.nome, usados, "Cortesia") : "";
  const codigoFinal = codigoLivre ? codigoManual.trim() : codigoPadrao;

  async function criarConvite() {
    if (!contato) return setErro("Escolha a pessoa.");
    if (!contato.cupom) {
      const { error } = await sb.rpc("definir_cupom", { p_id: contato.id, p_cupom: cupomSugerido });
      if (error) return setErro(erroAmigavel(error));
    }
    await criarConviteNaLP(contato.id);
    fechar();
  }

  async function pacote(fn: "gerar_codigos" | "codigo_extra") {
    if (!anf) return setErro("Escolha o anfitrião.");
    const { error } = await sb.rpc(fn, { p_anfitriao: anf.contato_id });
    if (error) return setErro(erroAmigavel(error));
    await enviarPacotes();
    fechar();
  }

  async function criarCortesia() {
    setErro("");
    if (!cli.nome.trim()) return setErro("Preencha o nome do cliente.");
    const tipoDesc = modo === "livre" ? livreTipo : "percent";
    const valor = modo === "livre" ? Number(String(livreValor).replace(",", ".")) : Number(modo);
    if (!(valor > 0) || (tipoDesc === "percent" && valor > 100) || (tipoDesc === "valor" && valor > 797)) return setErro("Desconto inválido: até 100% ou até R$ 797.");
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(codigoFinal)) return setErro("Código inválido: use letras, números, _ ou -, de 3 a 40 caracteres.");
    if (codigoLivre && !motivo.trim()) return setErro("Código livre é exceção: escreva o motivo.");
    const { data: emUso } = await sb.rpc("codigo_em_uso", { p_codigo: codigoFinal });
    if (emUso) return setErro("Esse código já existe. Escolha outro.");
    const { error } = await sb.from("cupons_avulsos").insert({
      codigo: codigoFinal, nome: cli.nome.trim(), empresa: cli.empresa.trim(), whatsapp: cli.whatsapp.trim(),
      tipo_desconto: tipoDesc, valor, max_usos: ilimitado ? null : Math.max(1, Number(usos) || 1),
      expira_em: validade ? `${validade}T23:59:59-03:00` : null, codigo_livre: codigoLivre, motivo: motivo.trim(),
    });
    if (error) return setErro(erroAmigavel(error));
    await recarregar();
    await criarCortesiaNaLP(codigoFinal);
    fechar();
  }

  const tipos = TIPOS_CRIAVEIS.filter((t) => veTudo || t.valor !== "pacote");

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="criarCupom" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in largo">
        <h2 id="criarCupom">Criar cupom{tipo ? ` · ${TIPOS_CUPOM.find((t) => t.valor === tipo)?.rotulo}` : ""}</h2>

        {!tipo && (
          <>
            <p className="sub">Para quem é este cupom?</p>
            <div className="tipos-cupom">
              {tipos.map((t) => (
                <button key={t.valor} type="button" className="tipo-card" onClick={() => { setTipo(t.valor); setErro(""); }}>
                  <b>{t.rotulo}</b>
                  <span>{t.explica}</span>
                  <span className="mono">{t.padrao}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {tipo === "convite_parceiro" && (
          <>
            <label className="f">Pessoa {veTudo ? "da base" : "da sua carteira"} (nome, empresa ou telefone)
              <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setContatoId(null); }} />
            </label>
            {contato ? (
              <p className="sub">
                <b>{contato.nome}</b>{contato.empresa ? ` (${contato.empresa})` : ""} ·{" "}
                {contato.cupom ? <>já tem o cupom <b className="mono">{contato.cupom}</b>{contato.cupom_criado_em ? " (criado na landing page)" : " (pendente na landing page)"}</> : <>vai receber <b className="mono">{cupomSugerido}</b></>}
                {" · "}<button type="button" className="linkbtn" onClick={() => setContatoId(null)}>trocar</button>
              </p>
            ) : achados.length > 0 && (
              <ul className="hist">
                {achados.map((c) => <li key={c.id}><button type="button" className="linkbtn" onClick={() => setContatoId(c.id)}>{c.nome}{c.empresa ? ` (${c.empresa})` : ""}</button> <span className="sub mono">{c.cupom || "sem cupom"}</span></li>)}
              </ul>
            )}
            <p className="sub">100% de desconto, 1 uso, sem validade. Se a pessoa não está na lista, cadastre em &quot;+ Nova indicação&quot;.</p>
            <div className="novo-actions">
              <button type="button" className="primary" onClick={criarConvite} disabled={!contato || !!contato?.cupom_criado_em}>
                {contato?.cupom_criado_em ? "Já está criado" : "Criar na landing page"}
              </button>
            </div>
          </>
        )}

        {tipo === "pacote" && (
          <>
            <label className="f">Anfitrião
              <select value={anfId} onChange={(e) => setAnfId(e.target.value)}>
                <option value="">Escolha</option>
                {anfitrioes.filter((a) => a.situacao === "ativo").map((a) => <option key={a.contato_id} value={a.contato_id}>{nomeDe(a.contato_id)}</option>)}
              </select>
            </label>
            {anfitrioes.filter((a) => a.situacao === "ativo").length === 0 && <p className="sub">Nenhum anfitrião ativo. Cadastre ou ative um parceiro no CRM de Parceiros.</p>}
            {anf && (
              <>
                <p className="sub">Regra: <b>{descRegra(anf)}</b>. Códigos <span className="mono">Convidados_{anf.base_codigo}_NN</span>.</p>
                <div className="novo-actions">
                  <button type="button" className="primary" onClick={() => pacote("gerar_codigos")}>Gerar o pacote{anf.periodicidade === "mensal" ? " do mês" : ""}</button>
                  <button type="button" onClick={() => pacote("codigo_extra")}>+ 1 código extra ({anf.desconto_extra}%)</button>
                </div>
              </>
            )}
          </>
        )}

        {tipo === "cortesia" && (
          <>
            <div className="ficha-grid">
              <label className="f">Nome do cliente *<input autoFocus value={cli.nome} onChange={(e) => setCli({ ...cli, nome: e.target.value })} /></label>
              <label className="f">Empresa<input value={cli.empresa} onChange={(e) => setCli({ ...cli, empresa: e.target.value })} /></label>
              <label className="f">WhatsApp<input inputMode="tel" value={cli.whatsapp} onChange={(e) => setCli({ ...cli, whatsapp: e.target.value })} /></label>
            </div>
            <fieldset className="icp">
              <legend>Desconto</legend>
              <label><input type="radio" name="modo" checked={modo === "100"} onChange={() => setModo("100")} /> 100% (cortesia total)</label>
              <label><input type="radio" name="modo" checked={modo === "50"} onChange={() => setModo("50")} /> 50%</label>
              <label><input type="radio" name="modo" checked={modo === "livre"} onChange={() => setModo("livre")} /> Outro valor</label>
              {modo === "livre" && (
                <div className="crm-barra">
                  <select aria-label="Tipo de desconto" value={livreTipo} onChange={(e) => setLivreTipo(e.target.value as "percent" | "valor")}>
                    <option value="percent">em %</option>
                    <option value="valor">em R$</option>
                  </select>
                  <input aria-label="Valor do desconto" inputMode="decimal" placeholder={livreTipo === "percent" ? "Ex.: 30" : "Ex.: 300"} value={livreValor} onChange={(e) => setLivreValor(e.target.value)} />
                </div>
              )}
            </fieldset>
            <div className="ficha-grid">
              <label className="f">Usos<input type="number" min={1} value={usos} disabled={ilimitado} onChange={(e) => setUsos(e.target.value)} /></label>
              <label className="f" style={{ alignSelf: "end" }}><span><input type="checkbox" style={{ width: "auto" }} checked={ilimitado} onChange={(e) => setIlimitado(e.target.checked)} /> Sem limite de usos</span></label>
              <label className="f">Válido até (opcional)<input type="date" value={validade} onChange={(e) => setValidade(e.target.value)} /></label>
            </div>
            <p className="sub">Código: <b className="mono">{codigoFinal || "Cortesia_Nome_Sobrenome"}</b></p>
            {admin ? (
              <details>
                <summary className="linkbtn">Usar código livre (exceção)</summary>
                <label className="f"><span><input type="checkbox" style={{ width: "auto" }} checked={codigoLivre} onChange={(e) => setCodigoLivre(e.target.checked)} /> Quero digitar o código</span></label>
                {codigoLivre && (
                  <div className="ficha-grid">
                    <label className="f">Código<input value={codigoManual} onChange={(e) => setCodigoManual(e.target.value.replace(/[^A-Za-z0-9_-]/g, ""))} maxLength={40} /></label>
                    <label className="f">Motivo da exceção *<input value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
                  </div>
                )}
              </details>
            ) : <p className="sub">O código segue sempre o padrão. Código livre só com o admin.</p>}
            <div className="novo-actions"><button type="button" className="primary" onClick={criarCortesia}>Criar cortesia</button></div>
          </>
        )}

        {erro && <p className="err" role="alert">{erro}</p>}
        <div className="novo-actions">
          {tipo && <button type="button" onClick={() => { setTipo(null); setErro(""); }}>Voltar</button>}
          <button type="button" onClick={fechar}>Fechar</button>
        </div>
      </div>
    </div>
  );
}
