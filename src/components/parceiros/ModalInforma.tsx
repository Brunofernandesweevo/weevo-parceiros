"use client";

import { useMemo, useRef, useState } from "react";
import { copyText } from "@/lib/navegador";
import { cleanEmpresa, phoneDigits } from "@/lib/regras";
import {
  VEIO, diaMes, filtrarPorTurmas, mensagemInforma, podeEnviar, proximasAbertas, quandoTurma, turmaDaEdicao, turmaPadrao, turmasDoFiltro,
  type ConvidadoInforma, type StatusConvidado,
} from "@/lib/turmas";
import { erroAmigavel, type Ctx } from "./Crm";

const CHIP: Record<StatusConvidado, string> = { "Veio": "n5", "Veio em outro dia": "veio", "A confirmar": "n3", "Não veio": "n1" };

// Janela "Agradecer / Informar": retorno ao ponto de contato ou ao anfitrião sobre os convidados dele (quem veio, quem
// não veio) e as próximas turmas abertas. Só entram os convidados das turmas escolhidas no filtro (a mais recente com
// presença vem marcada). A mensagem sai pronta e editável; nada é enviado sozinho.
// Anfitrião: o WhatsApp vem do cadastro dele (telefoneFixo) e aoEnviar guarda o dia do agradecimento (uma vez).
export default function ModalInforma({ d, sb, admin, recarregar, toast, irPara, ponto, convidados, fechar, telefoneFixo, aoEnviar }: Ctx & {
  ponto: string; convidados: ConvidadoInforma[]; fechar: () => void; telefoneFixo?: string; aoEnviar?: () => void;
}) {
  const proximas = useMemo(() => proximasAbertas(d.edicoes.map(turmaDaEdicao)), [d.edicoes]);
  // "A confirmar" começa fora da mensagem; os demais, dentro.
  const turmasFiltro = useMemo(() => turmasDoFiltro(convidados), [convidados]);
  const [filtro, setFiltro] = useState(() => {
    const p = turmaPadrao(convidados, new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date()));
    return new Set(p ? [p] : []);
  });
  const visiveis = filtrarPorTurmas(convidados, filtro);
  const [incluir, setIncluir] = useState(() => new Set(convidados.filter((c) => c.status !== "A confirmar").map((c) => c.id)));
  const [turmasSel, setTurmasSel] = useState(() => new Set(proximas.slice(0, 2).map((t) => t.data)));
  const [editado, setEditado] = useState<string | null>(null);
  const fixo = telefoneFixo !== undefined;
  const [telefone, setTelefone] = useState(fixo ? telefoneFixo : d.telefonePonto.get(ponto) || "");
  const enviado = useRef(false);
  const registrar = () => { if (enviado.current || !aoEnviar) return; enviado.current = true; aoEnviar(); };
  const [salvandoTel, setSalvandoTel] = useState(false);

  const escolhidos = visiveis.filter((c) => incluir.has(c.id));
  const gerada = mensagemInforma({
    ponto,
    vieram: escolhidos.filter((c) => !c.proprioPonto && VEIO.includes(c.status)).map((c) => c.nome),
    // Quem está marcado e não tem presença entra como "não conseguiu ir".
    faltaram: escolhidos.filter((c) => !c.proprioPonto && !VEIO.includes(c.status)).map((c) => c.nome),
    pontoVeio: escolhidos.some((c) => c.proprioPonto && VEIO.includes(c.status)),
    turmas: proximas.filter((t) => turmasSel.has(t.data)),
  });
  const texto = editado ?? gerada;
  const liberado = podeEnviar(proximas.length, turmasSel.size, texto);
  const ph = phoneDigits(telefone);

  const alternar = <T,>(s: Set<T>, v: T, sim: boolean) => { const n = new Set(s); if (sim) n.add(v); else n.delete(v); return n; };
  const mudarIncluir = (id: string, sim: boolean) => { setIncluir((s) => alternar(s, id, sim)); setEditado(null); };
  const mudarTurma = (data: string, sim: boolean) => { setTurmasSel((s) => alternar(s, data, sim)); setEditado(null); };
  const mudarFiltro = (data: string, sim: boolean) => { setFiltro((s) => alternar(s, data, sim)); setEditado(null); };

  async function salvarTelefone() {
    setSalvandoTel(true);
    const { error } = await sb.from("responsaveis").update({ telefone: telefone.trim() }).eq("nome", ponto);
    setSalvandoTel(false);
    if (error) return toast(/telefone/.test(error.message) ? "Falta aplicar a migração 0021 no Supabase." : erroAmigavel(error));
    await recarregar();
    toast("WhatsApp salvo");
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="infTitle" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in largo">
        <h2 id="infTitle">Agradecer / Informar {ponto}</h2>
        <p className="sub">Escolha quem entra na mensagem e quais turmas oferecer. Nada é enviado sozinho: copie ou abra o WhatsApp.</p>

        {turmasFiltro.length > 0 && (
          <>
            <h3>Turmas</h3>
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 8 }}>
              {turmasFiltro.map((t) => (
                <label key={t.data} className="mini" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <input type="checkbox" style={{ width: "auto" }} checked={filtro.has(t.data)} onChange={(e) => mudarFiltro(t.data, e.target.checked)} />
                  {diaMes(t.data)} <span className="sub">({t.vieram}/{t.total})</span>
                </label>
              ))}
            </div>
          </>
        )}
        {visiveis.length === 0 ? <p className="sub">Marque pelo menos uma turma para ver os convidados.</p> : (
        <div className="tbl-wrap">
          <table className="admin-table">
            <thead><tr><th>Incluir</th><th>Convidado</th><th>Turma marcada</th><th>Status</th></tr></thead>
            <tbody>
              {visiveis.map((c) => (
                <tr key={c.id} className={c.status === "A confirmar" ? "agr-pendente" : ""}>
                  <td><input type="checkbox" style={{ width: "auto" }} checked={incluir.has(c.id)} aria-label={`Incluir ${c.nome} na mensagem`} onChange={(e) => mudarIncluir(c.id, e.target.checked)} /></td>
                  <td><b>{c.nome}</b>{c.proprioPonto && <span className="chip"> o próprio ponto de contato</span>}{cleanEmpresa(c.empresa) ? <div className="sub">{cleanEmpresa(c.empresa)}</div> : null}</td>
                  <td>{c.turma ? diaMes(c.turma) : <span className="sub">sem turma</span>}</td>
                  <td><span className={`chip ${CHIP[c.status]}`}>{c.status}{c.status === "Veio em outro dia" && c.dataPresenca ? ` (${diaMes(c.dataPresenca)})` : ""}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        {visiveis.some((c) => c.status === "A confirmar") && (
          <p className="sub">&quot;A confirmar&quot;: a turma ainda não encerrou ou é anterior ao registro de entrada na sala, sem presença marcada. Se marcar, entra como quem não conseguiu ir.</p>
        )}

        <h3 style={{ marginTop: 14 }}>Próximas turmas na mensagem</h3>
        {proximas.length === 0 ? (
          <div className="alert" role="alert">
            Nenhuma turma aberta cadastrada. Cadastre as próximas turmas para liberar o envio.{" "}
            <button type="button" className="linkbtn" onClick={() => { fechar(); irPara("edicoes"); }}>Abrir Turmas do workshop</button>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
            {proximas.map((t) => (
              <label key={t.data} className="mini" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input type="checkbox" style={{ width: "auto" }} checked={turmasSel.has(t.data)} onChange={(e) => mudarTurma(t.data, e.target.checked)} />
                {quandoTurma(t)}{t.modalidade === "online" ? " (online)" : ""}
              </label>
            ))}
          </div>
        )}

        <label className="f" style={{ marginTop: 14 }}>Mensagem
          <textarea rows={10} value={texto} onChange={(e) => setEditado(e.target.value)} />
        </label>
        {editado !== null && <button type="button" className="linkbtn" onClick={() => setEditado(null)}>Refazer a mensagem com as escolhas acima</button>}

        {!fixo && (
        <div className="ficha-grid" style={{ marginTop: 10 }}>
          <label className="f">WhatsApp de {ponto}
            <input value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="(84) 99999-9999" />
          </label>
        </div>
        )}
        {aoEnviar && <p className="sub">Ao copiar ou abrir o WhatsApp, o agradecimento fica registrado com a data de hoje.</p>}
        {!fixo && admin && telefone.trim() !== (d.telefonePonto.get(ponto) || "") && (
          <button type="button" className="linkbtn" disabled={salvandoTel} onClick={salvarTelefone}>{salvandoTel ? "Salvando…" : "Salvar este WhatsApp"}</button>
        )}
        {!ph && <p className="sub">Sem o WhatsApp de {ponto}, o WhatsApp vai pedir para você escolher a conversa.</p>}

        <div className="novo-actions">
          <button type="button" className="primary" disabled={!liberado}
            onClick={async () => { const ok = await copyText(texto); if (ok) registrar(); toast(ok ? "Mensagem copiada. Cole no WhatsApp." : "Não deu para copiar. Tente de novo."); }}>
            Copiar mensagem
          </button>
          <button type="button" disabled={!liberado} onClick={() => { registrar(); window.open(`https://wa.me/${ph}?text=${encodeURIComponent(texto)}`, "_blank", "noopener"); }}>
            Abrir no WhatsApp
          </button>
          <button type="button" onClick={fechar}>Fechar</button>
        </div>
      </div>
    </div>
  );
}

