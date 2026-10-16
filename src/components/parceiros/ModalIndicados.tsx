"use client";
import { useMemo, useState } from "react";
import { foiPresente } from "@/lib/parceiros";
import { erroAmigavel, type ContatoMin, type Ctx } from "./Crm";

// Quem o parceiro (anfitrião) indicou. Abre quando o card vai para "Já indicou pessoas" e pelo botão "Indicados" do card.
// Cada indicado vira convidado do parceiro (conta na aba Anfitriões e no "Agradecer") e mantém o ponto de contato dele.
// Migração 0018: ligar_indicados, indicar_novo e tirar_indicado.
export default function ModalIndicados({ ctx, c, fechar }: { ctx: Ctx; c: ContatoMin; fechar: () => void }) {
  const { d, sb, toast, recarregar, nomeDe } = ctx;
  const [busca, setBusca] = useState("");
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [novo, setNovo] = useState({ nome: "", whatsapp: "" });
  const [salvando, setSalvando] = useState(false);
  const primeiro = c.nome.split(" ")[0];

  const ligados = useMemo(
    () => d.convidados.filter((v) => v.anfitriao_id === c.id && v.etapa !== "Desistiu")
      .sort((x, y) => Number(foiPresente(y)) - Number(foiPresente(x)) || x.nome.localeCompare(y.nome, "pt")),
    [d.convidados, c.id],
  );
  const jaLigados = new Set(ligados.map((v) => v.contato_id).filter(Boolean));
  const q = busca.trim().toLowerCase();
  const achados = q.length < 2 ? [] : d.contatos
    .filter((x) => !x.removido_em && x.id !== c.id && !jaLigados.has(x.id) && !escolhidos.includes(x.id)
      && (x.nome + " " + x.empresa + " " + x.telefone).toLowerCase().includes(q))
    .slice(0, 10);

  async function salvar() {
    if (!escolhidos.length) return fechar();
    setSalvando(true);
    const { data, error } = await sb.rpc("ligar_indicados", { p_anfitriao_contato: c.id, p_contatos: escolhidos });
    setSalvando(false);
    if (error) return toast(erroAmigavel(error));
    toast(`${data ?? escolhidos.length} ${data === 1 ? "pessoa ligada" : "pessoas ligadas"} a ${primeiro}. Já contam na aba Anfitriões.`);
    fechar();
    await recarregar();
  }

  async function cadastrar() {
    setSalvando(true);
    const { error } = await sb.rpc("indicar_novo", { p_anfitriao_contato: c.id, p_nome: novo.nome, p_whatsapp: novo.whatsapp });
    setSalvando(false);
    if (error) return toast(erroAmigavel(error));
    toast(`${novo.nome.split(" ")[0]} ligado a ${primeiro}.`);
    setNovo({ nome: "", whatsapp: "" });
    await recarregar();
  }

  async function tirar(id: string, nome: string) {
    const { error } = await sb.rpc("tirar_indicado", { p_convidado: id });
    if (error) return toast(erroAmigavel(error));
    toast(`${nome.split(" ")[0]} saiu da lista de indicados de ${primeiro}.`);
    await recarregar();
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="indTitle" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in">
        <h2 id="indTitle">Quem {primeiro} indicou?</h2>
        <p className="sub">
          Cada pessoa vira convidada de {primeiro} na aba Anfitriões, para você agradecer. O ponto de contato dela continua o mesmo.
        </p>

        {ligados.length > 0 && (
          <>
            <h3 style={{ fontSize: 15, margin: "12px 0 4px" }}>Já ligados ({ligados.length})</h3>
            <ul className="hist">
              {ligados.map((v) => (
                <li key={v.id}>
                  <b>{v.nome}</b> <span className="sub">{v.etapa}{v.codigo ? ` · cupom ${v.codigo}` : ""}</span>{" "}
                  {v.etapa !== "Comprou a imersão" && (
                    <button type="button" className="linkbtn" onClick={() => tirar(v.id, v.nome)} aria-label={`Tirar ${v.nome} dos indicados`}>Tirar</button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}

        <label className="f">Buscar na base
          <input type="search" autoFocus placeholder="Nome, empresa ou telefone" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
        {achados.length > 0 && (
          <ul className="hist">
            {achados.map((x) => (
              <li key={x.id}>
                <button type="button" className="linkbtn" onClick={() => { setEscolhidos((e) => [...e, x.id]); setBusca(""); }}>
                  {x.nome}{x.empresa ? ` (${x.empresa})` : ""}
                </button>{" "}
                <span className="sub">{x.ponto_contato || "sem ponto de contato"} · {x.status}</span>
              </li>
            ))}
          </ul>
        )}
        {q.length >= 2 && achados.length === 0 && <p className="sub">Ninguém com esse nome na base. Cadastre abaixo.</p>}
        {escolhidos.length > 0 && (
          <div className="kb-chips" style={{ margin: "8px 0" }}>
            {escolhidos.map((id) => (
              <button key={id} type="button" className="chip chip-btn parc" onClick={() => setEscolhidos((e) => e.filter((x) => x !== id))}
                aria-label={`Desmarcar ${nomeDe(id)}`}>
                {nomeDe(id)} ✕
              </button>
            ))}
          </div>
        )}

        <h3 style={{ fontSize: 15, margin: "12px 0 4px" }}>Não está na base? Cadastro rápido</h3>
        <div className="ficha-grid">
          <label className="f">Nome<input value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} /></label>
          <label className="f">WhatsApp<input inputMode="tel" placeholder="(84) 99999-9999" value={novo.whatsapp} onChange={(e) => setNovo({ ...novo, whatsapp: e.target.value })} /></label>
        </div>
        <button type="button" disabled={salvando || !novo.nome.trim() || !novo.whatsapp.trim()} onClick={cadastrar}>Cadastrar e ligar a {primeiro}</button>

        <div className="novo-actions">
          <button type="button" className="primary" disabled={salvando} onClick={salvar}>
            {escolhidos.length ? `Ligar ${escolhidos.length} ${escolhidos.length === 1 ? "pessoa" : "pessoas"}` : "Fechar"}
          </button>
          {escolhidos.length > 0 && <button type="button" onClick={fechar}>Cancelar</button>}
        </div>
      </div>
    </div>
  );
}
