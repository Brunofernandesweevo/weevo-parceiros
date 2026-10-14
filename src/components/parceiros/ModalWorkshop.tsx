"use client";

import { useState } from "react";
import { PERFIS, phoneDigits } from "@/lib/regras";
import { ICP_CRITERIOS, dadosFaltando, icpPontosContato, type CampoIcp } from "@/lib/workshop";
import { erroAmigavel, type ContatoMin, type Ctx } from "./Crm";

// ICP sugerido pela pesquisa da rotina pós-workshop: o Bruno confere, corrige e confirma.
export function ModalIcp({ c, sb, toast, recarregar, fechar }: Pick<Ctx, "sb" | "toast" | "recarregar"> & { c: ContatoMin; fechar: () => void }) {
  const icp = c.icp || {};
  const [marcados, setMarcados] = useState<Record<CampoIcp, boolean>>(
    Object.fromEntries(ICP_CRITERIOS.map((i) => [i.campo, i.campo === "icp_viu_workshop" ? icp[i.campo] !== false : icp[i.campo] === true])) as Record<CampoIcp, boolean>,
  );
  const [tipo, setTipo] = useState(c.tipo || icp.perfil || "");
  const [nota, setNota] = useState(icp.nota || "");
  const [salvando, setSalvando] = useState(false);
  const total = Object.values(marcados).filter(Boolean).length;

  async function confirmar() {
    setSalvando(true);
    const { error } = await sb.rpc("confirmar_icp", { p_id: c.id, p_icp: { ...marcados, nota }, p_tipo: tipo });
    setSalvando(false);
    if (error) return toast(erroAmigavel(error));
    toast(`ICP de ${c.nome.split(" ")[0]} confirmado (${total}/5).`);
    await recarregar();
    fechar();
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="icpTitle" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in">
        <h2 id="icpTitle">ICP de {c.nome}</h2>
        <p className="sub">
          {[c.empresa, c.cargo].filter(Boolean).join(" · ") || "Empresa não informada"}
          {c.email ? ` · ${c.email}` : ""}
          {phoneDigits(c.telefone) ? ` · ${c.telefone}` : ""}
        </p>
        {c.icp_confirmado_em ? (
          <p className="sub">Confirmado em {new Date(c.icp_confirmado_em).toLocaleDateString("pt-BR")}. Pode corrigir e confirmar de novo.</p>
        ) : c.icp ? (
          <p className="sub"><b>Sugestão da pesquisa ({icpPontosContato(icp)}/5).</b> Confira e confirme.</p>
        ) : (
          <p className="sub">Ainda sem pesquisa. Marque o que você souber.</p>
        )}
        {icp.resumo && <div className="preview">{icp.resumo}</div>}
        {!!icp.fontes?.length && (
          <p className="sub">Fontes: {icp.fontes.map((f, k) => <a key={f} href={f} target="_blank" rel="noopener noreferrer">{k > 0 ? ", " : ""}{new URL(f).hostname}</a>)}</p>
        )}
        <fieldset className="icp">
          <legend>ICP do parceiro ({total}/5)</legend>
          {ICP_CRITERIOS.map((i) => (
            <label key={i.campo} style={{ alignItems: "flex-start" }}>
              <input type="checkbox" checked={marcados[i.campo]} onChange={(e) => setMarcados({ ...marcados, [i.campo]: e.target.checked })} />
              <span>
                {i.rotulo}
                {!c.icp_confirmado_em && icp[i.campo] == null && c.icp && <span className="chip" style={{ marginLeft: 6 }}>não achei</span>}
                {icp.motivos?.[i.campo] && <><br /><span className="sub">{icp.motivos[i.campo]}</span></>}
              </span>
            </label>
          ))}
        </fieldset>
        <label className="f">Perfil
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {PERFIS.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}{icp.perfil === p.valor && p.valor ? " (sugerido)" : ""}</option>)}
          </select>
        </label>
        <label className="f">Observação (opcional)
          <textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)} />
        </label>
        <div className="novo-actions">
          <button type="button" className="primary" disabled={salvando} onClick={confirmar}>Confirmar ICP</button>
          <button type="button" onClick={fechar}>Fechar</button>
        </div>
      </div>
    </div>
  );
}

// Completa os dados de quem entrou pelo workshop sem nome completo, WhatsApp ou empresa.
export function ModalDados({ c, sb, toast, recarregar, fechar }: Pick<Ctx, "sb" | "toast" | "recarregar"> & { c: ContatoMin; fechar: () => void }) {
  const [f, setF] = useState({ nome: c.nome, telefone: c.telefone, email: c.email, empresa: c.empresa, cargo: c.cargo });
  const [salvando, setSalvando] = useState(false);
  const falta = dadosFaltando(f);

  async function salvar() {
    setSalvando(true);
    const { error } = await sb.rpc("completar_dados", { p_id: c.id, p_nome: f.nome, p_telefone: f.telefone, p_email: f.email, p_empresa: f.empresa, p_cargo: f.cargo });
    setSalvando(false);
    if (error) return toast(erroAmigavel(error));
    toast(falta.length ? `Salvo. Ainda falta: ${falta.join(", ")}.` : `Dados de ${f.nome.split(" ")[0]} completos.`);
    await recarregar();
    fechar();
  }

  const campo = (k: keyof typeof f, rotulo: string, tipo = "text") => (
    <label className="f">{rotulo}
      <input type={tipo} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="dadosTitle" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in">
        <h2 id="dadosTitle">Completar dados</h2>
        <p className="sub">{falta.length ? `Falta: ${falta.join(", ")}.` : "Tudo preenchido."} Confira no weevoedu.com ou pergunte a quem convidou.</p>
        {campo("nome", "Nome completo")}
        {campo("telefone", "WhatsApp", "tel")}
        {campo("email", "E-mail", "email")}
        {campo("empresa", "Empresa")}
        {campo("cargo", "Cargo")}
        <div className="novo-actions">
          <button type="button" className="primary" disabled={salvando} onClick={salvar}>Salvar</button>
          <button type="button" onClick={fechar}>Fechar</button>
        </div>
      </div>
    </div>
  );
}
