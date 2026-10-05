"use client";

import { useMemo, useState } from "react";
import { TIPOS_CUPOM, catalogoCupons, descRegra, type TipoCupom } from "@/lib/parceiros";
import { genCupom } from "@/lib/regras";
import { baixarCSV, copyText } from "@/lib/navegador";
import { erroAmigavel, type Ctx } from "./Crm";

const LP_ROTULO = { criado: "criado", pendente: "pendente", erro: "erro", expirado: "expirado" } as const;

export default function Cupons(ctx: Ctx) {
  const { d, toast, recarregar, nomeDe } = ctx;
  const [busca, setBusca] = useState("");
  const [fTipo, setFTipo] = useState<"" | TipoCupom>("");
  const [fLp, setFLp] = useState("");
  const [mostrar, setMostrar] = useState(150);
  const [criar, setCriar] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const todos = useMemo(() => catalogoCupons(d.contatos, d.codigos, d.avulsos, nomeDe), [d, nomeDe]);
  const linhas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return todos
      .filter((l) => (!fTipo || l.tipo === fTipo) && (!fLp || l.lp === fLp))
      .filter((l) => !q || `${l.codigo} ${l.paraQuem}`.toLowerCase().includes(q))
      .sort((a, b) => Number(a.lp === "criado") - Number(b.lp === "criado") || a.codigo.localeCompare(b.codigo));
  }, [todos, busca, fTipo, fLp]);
  const conta = (t: TipoCupom) => todos.filter((l) => l.tipo === t).length;

  async function enviarPendentes() {
    setOcupado(true);
    const r = await fetch("/api/parceiros/stripe", { method: "POST" }).catch(() => null);
    const res = r ? await r.json().catch(() => ({})) : {};
    setOcupado(false);
    await recarregar();
    const motivos: Record<string, string> = {
      nao_configurado: "Ligação com a landing page não configurada aqui (CUPONS_API_TOKEN).",
      lp_sem_senha: "A landing page ainda não tem a senha de integração (COUPON_CREATE_API_TOKEN no Railway).",
      senha_invalida: "A landing page recusou a senha de integração.",
    };
    if (!res.ok) return toast(motivos[res.motivo] || "Não consegui falar com a landing page. Tente de novo.");
    toast(`Landing page: ${res.criados ?? 0} criados, ${res.ja_existiam ?? 0} já existiam, ${res.falhas ?? 0} falhas`);
  }

  async function criarConviteNaLP(contatoId: string) {
    const r = await fetch("/api/cupons/gerar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contato_id: contatoId }) }).catch(() => null);
    const res = r ? await r.json().catch(() => ({})) : {};
    await recarregar();
    toast(res.ok ? `Cupom ${res.codigo} ${res.ja_existia ? "já existia e foi marcado como criado" : "criado na landing page"}` : "Não consegui criar na landing page agora. Confira a configuração ou crie à mão.");
  }

  function exportar() {
    baixarCSV(`cupons-${new Date().toISOString().slice(0, 10)}.csv`, ["Código", "Tipo", "Para quem", "Desconto", "Usos", "Validade", "Landing page", "Situação"],
      linhas.map((l) => [l.codigo, TIPOS_CUPOM.find((t) => t.valor === l.tipo)?.rotulo, l.paraQuem, l.desconto, l.usos, l.validade, l.lp, l.situacao]));
  }

  return (
    <>
      <div className="stats">
        {TIPOS_CUPOM.map((t) => (
          <button key={t.valor} type="button" className={`stat ${fTipo === t.valor ? "ativa" : ""}`} onClick={() => setFTipo(fTipo === t.valor ? "" : t.valor)} title={t.explica}>
            <b>{conta(t.valor)}</b> {t.rotulo}
          </button>
        ))}
      </div>
      <div className="crm-barra">
        <input type="search" placeholder="Buscar código ou pessoa" aria-label="Buscar cupom" value={busca} onChange={(e) => { setBusca(e.target.value); setMostrar(150); }} />
        <select aria-label="Tipo de cupom" value={fTipo} onChange={(e) => setFTipo(e.target.value as "" | TipoCupom)}>
          <option value="">Todos os tipos</option>
          {TIPOS_CUPOM.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
        </select>
        <select aria-label="Situação na landing page" value={fLp} onChange={(e) => setFLp(e.target.value)}>
          <option value="">Landing page: todos</option>
          <option value="pendente">Pendentes</option>
          <option value="criado">Criados</option>
          <option value="erro">Com erro</option>
          <option value="expirado">Expirados</option>
        </select>
        <button type="button" className="primary" onClick={() => setCriar(true)}>+ Criar cupom</button>
      </div>
      <div className="crm-barra">
        <button type="button" onClick={enviarPendentes} disabled={ocupado}>Enviar pacotes e cortesias pendentes para a landing page</button>
        <button type="button" onClick={exportar}>Baixar CSV</button>
        <span className="sub">{linhas.length} cupom(ns). O nome do tipo vai junto para a página de cupons do weevoedu.com.</span>
      </div>

      <div className="tbl-wrap">
        <table className="admin-table">
          <thead><tr><th>Código</th><th>Tipo</th><th>Para quem</th><th>Desconto</th><th>Usos</th><th>Validade</th><th>Landing page</th></tr></thead>
          <tbody>
            {linhas.slice(0, mostrar).map((l) => (
              <tr key={l.tipo + l.codigo}>
                <td><span className="mono"><b>{l.codigo}</b></span> <button type="button" className="linkbtn" onClick={async () => toast((await copyText(l.codigo)) ? "Código copiado" : "Não deu para copiar.")}>Copiar</button></td>
                <td><span className={`chip tipo-${l.tipo}`}>{TIPOS_CUPOM.find((t) => t.valor === l.tipo)?.rotulo}</span></td>
                <td>{l.paraQuem}<div className="sub">{l.situacao}</div></td>
                <td>{l.desconto}</td>
                <td>{l.usos}</td>
                <td className="sub">{l.validade}</td>
                <td>
                  <span className={`chip lp-${l.lp}`}>{LP_ROTULO[l.lp]}</span>{" "}
                  {l.tipo === "convite_parceiro" && l.lp === "pendente" && (
                    <button type="button" className="linkbtn" onClick={() => criarConviteNaLP(l.ref)}>criar agora</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {linhas.length > mostrar && <button type="button" className="more" onClick={() => setMostrar(mostrar + 150)}>Mostrar mais ({linhas.length - mostrar} restantes)</button>}

      {criar && <CriarCupom {...ctx} fechar={() => setCriar(false)} criarConviteNaLP={criarConviteNaLP} enviarPendentes={enviarPendentes} />}
    </>
  );
}

// ---------- criação guiada ----------

function CriarCupom({ d, sb, admin, recarregar, toast, nomeDe, irPara, fechar, criarConviteNaLP, enviarPendentes }:
  Ctx & { fechar: () => void; criarConviteNaLP: (id: string) => Promise<void>; enviarPendentes: () => Promise<void> }) {
  const [tipo, setTipo] = useState<TipoCupom | null>(null);
  const [erro, setErro] = useState("");
  const usados = useMemo(() => new Set([
    ...d.contatos.map((c) => c.cupom).filter(Boolean) as string[], ...d.codigos.map((c) => c.codigo), ...d.avulsos.map((c) => c.codigo),
  ]), [d]);

  // A · convite ao parceiro
  const [q, setQ] = useState("");
  const [contatoId, setContatoId] = useState<string | null>(null);
  const contato = contatoId ? d.porId.get(contatoId) : null;
  const achados = q.trim().length < 2 ? [] : d.contatos.filter((c) => !c.removido_em && `${c.nome} ${c.empresa} ${c.telefone}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 10);
  const cupomSugerido = contato && !contato.cupom ? genCupom(contato.nome, usados, "Convidado") : contato?.cupom || "";

  // B · pacote do anfitrião
  const [anfId, setAnfId] = useState("");
  const anf = d.anfitrioes.find((a) => a.contato_id === anfId);

  // C · cortesia Weevo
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
    await recarregar();
    await enviarPendentes();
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
    await enviarPendentes();
    toast(`Cortesia ${codigoFinal} criada`);
    fechar();
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="criarCupom" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in largo">
        <h2 id="criarCupom">Criar cupom{tipo ? ` · ${TIPOS_CUPOM.find((t) => t.valor === tipo)?.rotulo}` : ""}</h2>

        {!tipo && (
          <>
            <p className="sub">Para quem é este cupom?</p>
            <div className="tipos-cupom">
              {TIPOS_CUPOM.map((t) => (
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
            <label className="f">Pessoa da base (nome, empresa ou telefone)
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
            <p className="sub">100% de desconto, 1 uso, sem validade. Se a pessoa não está na base, cadastre na tela de convites (+ Nova indicação) ou como parceiro.</p>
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
                {d.anfitrioes.filter((a) => a.situacao === "ativo").map((a) => <option key={a.contato_id} value={a.contato_id}>{nomeDe(a.contato_id)}</option>)}
              </select>
            </label>
            {d.anfitrioes.filter((a) => a.situacao === "ativo").length === 0 && (
              <p className="sub">Nenhum anfitrião ativo. <button type="button" className="linkbtn" onClick={() => { fechar(); irPara("anfitrioes"); }}>Cadastre ou ative um parceiro</button> primeiro.</p>
            )}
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
              <label className="f">Usos
                <input type="number" min={1} value={usos} disabled={ilimitado} onChange={(e) => setUsos(e.target.value)} />
              </label>
              <label className="f" style={{ alignSelf: "end" }}>
                <span><input type="checkbox" style={{ width: "auto" }} checked={ilimitado} onChange={(e) => setIlimitado(e.target.checked)} /> Sem limite de usos</span>
              </label>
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
            <div className="novo-actions">
              <button type="button" className="primary" onClick={criarCortesia}>Criar cortesia</button>
            </div>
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
