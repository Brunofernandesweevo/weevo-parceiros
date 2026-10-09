"use client";

import { useMemo, useState } from "react";
import { Convidado, ETAPAS_CONVIDADO, agradecimentoAnfitriao, dataBR, foiPresente, hojeSP, toqueConvidado } from "@/lib/parceiros";
import { baixarCSV, copyText } from "@/lib/navegador";
import { erroAmigavel, type Ctx } from "./Crm";
import ModalAgradecer from "../ModalAgradecer";

// Régua: cada botão marca (ou desmarca) que o toque foi feito agora.
const REGUA: { campo: keyof Convidado; rotulo: string; titulo: string }[] = [
  { campo: "toque_d5_em", rotulo: "D-5", titulo: "Aquecimento: vídeo e pergunta da tarefa" },
  { campo: "toque_d3_em", rotulo: "D-3", titulo: "Lugares confirmados e prazo de remarcação" },
  { campo: "toque_d2_em", rotulo: "D-2", titulo: "Logística: endereço e horário" },
  { campo: "ligacao_d1_em", rotulo: "D-1", titulo: "Ligação de 2 minutos" },
  { campo: "toque_d0_em", rotulo: "D0", titulo: "Mesa pronta, 2 horas antes" },
  { campo: "closer_em", rotulo: "Closer", titulo: "Closer ligou em até 48h" },
];

const TOQUES = [
  { tipo: "d5", rotulo: "D-5 aquecimento" },
  { tipo: "d3", rotulo: "D-3 lugares" },
  { tipo: "d2", rotulo: "D-2 logística" },
  { tipo: "d0", rotulo: "D0 mesa pronta" },
  { tipo: "ausente", rotulo: "Sentimos sua falta" },
] as const;

export default function Convidados(ctx: Ctx) {
  const { d, sb, recarregar, toast, nomeDe, filtroInicial } = ctx;
  const hoje = hojeSP();
  const [fAnf, setFAnf] = useState(filtroInicial && d.anfitrioes.some((a) => a.contato_id === filtroInicial) ? filtroInicial : "");
  const [fEd, setFEd] = useState("");
  const [fEtapa, setFEtapa] = useState("");
  const [busca, setBusca] = useState("");
  const [novo, setNovo] = useState(false);
  const [agradecer, setAgradecer] = useState<Convidado | null>(null);

  const edData = useMemo(() => new Map(d.edicoes.map((e) => [e.id, e])), [d.edicoes]);
  const linhas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return d.convidados
      .filter((c) => (!fAnf || c.anfitriao_id === fAnf) && (!fEd || String(c.edicao_id || "") === fEd) && (!fEtapa || c.etapa === fEtapa))
      .filter((c) => !q || `${c.nome} ${c.empresa} ${c.whatsapp} ${c.codigo || ""}`.toLowerCase().includes(q))
      .sort((a, b) => (b.criado_em || "").localeCompare(a.criado_em || ""));
  }, [d.convidados, fAnf, fEd, fEtapa, busca]);

  async function atualizar(c: Convidado, campos: Partial<Convidado>, aviso?: string) {
    const { error } = await sb.from("convidados").update(campos).eq("id", c.id);
    if (error) return toast(erroAmigavel(error));
    await recarregar();
    if (aviso) toast(aviso);
  }

  async function copiarToque(c: Convidado, tipo: (typeof TOQUES)[number]["tipo"]) {
    const ed = c.edicao_id ? edData.get(c.edicao_id) : undefined;
    if (!ed) return toast("Defina a edição do convidado primeiro.");
    const confirmados = d.convidados.filter((x) => x.edicao_id === ed.id && ["Confirmado", "Presente"].includes(x.etapa)).length;
    const emp = d.porId.get(c.anfitriao_id)?.empresa || "";
    toast((await copyText(toqueConvidado(tipo, c, ed, emp, confirmados))) ? `Mensagem para ${c.nome.split(" ")[0]} copiada` : "Não deu para copiar.");
  }

  // Códigos do anfitrião que ainda não foram usados por nenhum convidado.
  const livresDe = (anfitriaoId: string) =>
    d.codigos.filter((x) => x.anfitriao_id === anfitriaoId && (x.situacao === "livre" || x.situacao === "enviado") && !d.convidados.some((v) => v.codigo === x.codigo)).length;

  function exportar() {
    baixarCSV(`convidados-${hoje}.csv`, ["Nome", "Empresa", "Cargo", "Dono", "WhatsApp", "E-mail", "Anfitrião", "Código", "Edição", "Etapa", "NPS", "Comprou em", "Valor"],
      linhas.map((c) => [c.nome, c.empresa, c.cargo, c.dono == null ? "" : c.dono ? "Sim" : "Não", c.whatsapp, c.email, nomeDe(c.anfitriao_id), c.codigo || "",
        c.edicao_id ? dataBR(edData.get(c.edicao_id)?.data || "") : "", c.etapa, c.nps ?? "", c.comprou_em || "", c.valor_imersao ?? ""]));
  }

  return (
    <>
      <div className="crm-barra">
        <input type="search" placeholder="Buscar nome, empresa, WhatsApp ou código" aria-label="Buscar convidado" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select aria-label="Anfitrião" value={fAnf} onChange={(e) => setFAnf(e.target.value)}>
          <option value="">Todos os anfitriões</option>
          {d.anfitrioes.map((a) => <option key={a.contato_id} value={a.contato_id}>{nomeDe(a.contato_id)}</option>)}
        </select>
        <select aria-label="Edição" value={fEd} onChange={(e) => setFEd(e.target.value)}>
          <option value="">Todas as edições</option>
          {d.edicoes.map((e) => <option key={e.id} value={String(e.id)}>{dataBR(e.data)}/{e.data.slice(2, 4)}</option>)}
        </select>
        <select aria-label="Etapa" value={fEtapa} onChange={(e) => setFEtapa(e.target.value)}>
          <option value="">Todas as etapas</option>
          {ETAPAS_CONVIDADO.map((e) => <option key={e}>{e}</option>)}
        </select>
      </div>
      <div className="crm-barra">
        <button type="button" className="primary" onClick={() => setNovo(true)} disabled={!d.anfitrioes.length}>+ Novo convidado</button>
        <button type="button" onClick={exportar}>Baixar CSV</button>
        <span className="sub">{linhas.length} convidado(s). Inscrições pela landing page com o código entram sozinhas.</span>
      </div>

      {linhas.length === 0 ? (
        <div className="empty">Nenhum convidado com esses filtros.</div>
      ) : (
        <div className="tbl-wrap">
          <table className="admin-table convidados">
            <thead>
              <tr><th>Convidado</th><th>Anfitrião e código</th><th>Edição</th><th>Etapa</th><th>Dono?</th><th>Régua</th><th>NPS</th><th>Compra</th><th>Mensagem</th></tr>
            </thead>
            <tbody>
              {linhas.map((c) => (
                <tr key={c.id}>
                  <td><b>{c.nome}</b><div className="sub">{[c.empresa, c.cargo].filter(Boolean).join(" · ")}</div><div className="sub mono">{c.whatsapp}</div></td>
                  <td>{nomeDe(c.anfitriao_id)}<div className="sub mono">{c.codigo || "sem código"}</div></td>
                  <td>
                    <select aria-label={`Edição de ${c.nome}`} value={c.edicao_id ? String(c.edicao_id) : ""} onChange={(e) => atualizar(c, { edicao_id: e.target.value ? Number(e.target.value) : null })}>
                      <option value="">Definir</option>
                      {d.edicoes.map((e) => <option key={e.id} value={String(e.id)}>{dataBR(e.data)}</option>)}
                    </select>
                  </td>
                  <td>
                    <select aria-label={`Etapa de ${c.nome}`} value={c.etapa} onChange={(e) => atualizar(c, { etapa: e.target.value as Convidado["etapa"] }, e.target.value === "Desistiu" && c.codigo ? `Código ${c.codigo} devolvido ao anfitrião` : undefined)}>
                      {ETAPAS_CONVIDADO.map((e) => <option key={e}>{e}</option>)}
                    </select>
                  </td>
                  <td>
                    <select aria-label={`${c.nome} é dono ou sócio`} value={c.dono == null ? "" : c.dono ? "s" : "n"} onChange={(e) => atualizar(c, { dono: e.target.value === "" ? null : e.target.value === "s" })}>
                      <option value="">Conferir</option><option value="s">Sim</option><option value="n">Não</option>
                    </select>
                  </td>
                  <td>
                    <div className="regua">
                      {REGUA.map((r) => (
                        <button key={r.campo} type="button" className={c[r.campo] ? "feito" : ""} title={`${r.titulo}${c[r.campo] ? " (feito)" : ""}`} aria-pressed={!!c[r.campo]}
                          onClick={() => atualizar(c, { [r.campo]: c[r.campo] ? null : new Date().toISOString() } as Partial<Convidado>)}>
                          {r.rotulo}
                        </button>
                      ))}
                      <button type="button" className={c.confirmado_em ? "feito" : ""} title="Respondeu CONFIRMADO" aria-pressed={!!c.confirmado_em}
                        onClick={() => atualizar(c, c.confirmado_em ? { confirmado_em: null } : { confirmado_em: new Date().toISOString(), ...(c.etapa === "Inscrito" ? { etapa: "Confirmado" as const } : {}) })}>
                        OK
                      </button>
                    </div>
                  </td>
                  <td>
                    <input aria-label={`NPS de ${c.nome}`} type="number" min={0} max={10} style={{ width: 64 }} defaultValue={c.nps ?? ""}
                      onBlur={(e) => { const v = e.target.value === "" ? null : Math.max(0, Math.min(10, Number(e.target.value))); if (v !== c.nps) atualizar(c, { nps: v }); }} />
                  </td>
                  <td>
                    {c.etapa === "Comprou a imersão" ? (
                      <>
                        <input aria-label={`Data da compra de ${c.nome}`} type="date" defaultValue={c.comprou_em || ""} onBlur={(e) => e.target.value !== (c.comprou_em || "") && atualizar(c, { comprou_em: e.target.value || null })} />
                        <input aria-label={`Valor da compra de ${c.nome}`} type="number" placeholder="3997" style={{ width: 90 }} defaultValue={c.valor_imersao ?? ""} onBlur={(e) => { const v = e.target.value ? Number(e.target.value) : null; if (v !== c.valor_imersao) atualizar(c, { valor_imersao: v }); }} />
                      </>
                    ) : <span className="sub">não</span>}
                  </td>
                  <td>
                    <select aria-label={`Copiar mensagem para ${c.nome}`} value="" onChange={(e) => e.target.value && copiarToque(c, e.target.value as (typeof TOQUES)[number]["tipo"])}>
                      <option value="">Copiar…</option>
                      {TOQUES.map((t) => <option key={t.tipo} value={t.tipo}>{t.rotulo}</option>)}
                    </select>
                    {foiPresente(c) && (
                      <button type="button" style={{ marginTop: 6, display: "flex" }} onClick={() => setAgradecer(c)} title={`Agradecer ${nomeDe(c.anfitriao_id)} por ter convidado ${c.nome}`}>
                        Agradecer anfitrião
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="sub">Régua: clique para marcar o toque como feito (clique de novo para desfazer). &quot;OK&quot; = respondeu CONFIRMADO. Marcar &quot;Desistiu&quot; devolve o código ao anfitrião.</p>

      {agradecer && (
        <ModalAgradecer
          para={nomeDe(agradecer.anfitriao_id)}
          telefone={d.porId.get(agradecer.anfitriao_id)?.telefone || ""}
          texto={agradecimentoAnfitriao(nomeDe(agradecer.anfitriao_id), agradecer, d.convidados, agradecer.edicao_id ? edData.get(agradecer.edicao_id) : undefined, livresDe(agradecer.anfitriao_id))}
          toast={toast}
          fechar={() => setAgradecer(null)}
        />
      )}
      {novo && <NovoConvidado {...ctx} fechar={() => setNovo(false)} anfitriaoInicial={fAnf} />}
    </>
  );
}

function NovoConvidado({ d, sb, recarregar, toast, nomeDe, fechar, anfitriaoInicial }: Ctx & { fechar: () => void; anfitriaoInicial: string }) {
  const hoje = hojeSP();
  const ativos = d.anfitrioes.filter((a) => a.situacao === "ativo" || a.contato_id === anfitriaoInicial);
  const [anf, setAnf] = useState(anfitriaoInicial || ativos[0]?.contato_id || "");
  const livres = d.codigos.filter((c) => c.anfitriao_id === anf && (c.situacao === "livre" || c.situacao === "enviado") && !d.convidados.some((x) => x.codigo === c.codigo));
  const [codigo, setCodigo] = useState("");
  const [edicao, setEdicao] = useState(String(d.edicoes.find((e) => e.data >= hoje)?.id || ""));
  const [f, setF] = useState({ nome: "", whatsapp: "", email: "", empresa: "", cargo: "", funcionarios: "" });
  const [etapa, setEtapa] = useState<Convidado["etapa"]>("Convite enviado");
  const [erro, setErro] = useState("");

  async function salvar() {
    if (!anf) return setErro("Escolha o anfitrião.");
    if (!f.nome.trim()) return setErro("Preencha o nome do convidado.");
    const { error } = await sb.from("convidados").insert({
      anfitriao_id: anf, codigo: codigo || (livres[0]?.codigo ?? null), edicao_id: edicao ? Number(edicao) : null, etapa,
      ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])),
    });
    if (error) return setErro(erroAmigavel(error));
    await recarregar();
    toast("Convidado cadastrado");
    fechar();
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="novoConv" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in">
        <h2 id="novoConv">Novo convidado</h2>
        <label className="f">Anfitrião
          <select value={anf} onChange={(e) => { setAnf(e.target.value); setCodigo(""); }}>
            {ativos.map((a) => <option key={a.contato_id} value={a.contato_id}>{nomeDe(a.contato_id)}</option>)}
          </select>
        </label>
        <label className="f">Código ({livres.length} livre(s))
          <select value={codigo} onChange={(e) => setCodigo(e.target.value)}>
            <option value="">{livres[0] ? `Próximo livre (${livres[0].codigo})` : "Sem código livre"}</option>
            {livres.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo}</option>)}
          </select>
        </label>
        <label className="f">Edição
          <select value={edicao} onChange={(e) => setEdicao(e.target.value)}>
            <option value="">Definir depois</option>
            {d.edicoes.map((e) => <option key={e.id} value={String(e.id)}>{dataBR(e.data)}/{e.data.slice(2, 4)}</option>)}
          </select>
        </label>
        <div className="ficha-grid">
          {([["nome", "Nome *"], ["whatsapp", "WhatsApp"], ["email", "E-mail"], ["empresa", "Empresa"], ["cargo", "Cargo"], ["funcionarios", "Funcionários"]] as const).map(([k, r]) => (
            <label key={k} className="f">{r}<input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
          ))}
        </div>
        <label className="f">Etapa
          <select value={etapa} onChange={(e) => setEtapa(e.target.value as Convidado["etapa"])}>
            {ETAPAS_CONVIDADO.filter((x) => x !== "Desistiu").map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
        {erro && <p className="err" role="alert">{erro}</p>}
        <div className="novo-actions">
          <button type="button" className="primary" onClick={salvar}>Cadastrar</button>
          <button type="button" onClick={fechar}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
