"use client";

import { useMemo, useState } from "react";
import { cleanEmpresa } from "@/lib/regras";
import { INICIO_ACESSOS, diaMes, lerListaColada, linhasDePresenca, presencasDe, semDuplicados, type Lead, type PresencaRecebida } from "@/lib/turmas";
import { hojeSP } from "@/lib/parceiros";
import { erroAmigavel, type Ctx } from "./Crm";

// Presença de uma turma: quem marcou esta turma, se entrou na sala (registro de acessos) ou se foi marcado à mão.
// A presença manual serve para turmas antigas, antes do registro de acessos (09/10/2026), e para corrigir faltas
// no registro. Também dá para colar uma lista de nomes ou WhatsApps.
export default function PresencaTurma({ d, sb, recarregar, toast, data, leads }: Ctx & { data: string; leads: Lead[] }) {
  const [colar, setColar] = useState("");
  const [salvando, setSalvando] = useState(false);
  const doDia = useMemo(() => d.presencas.filter((p) => p.data === data), [d.presencas, data]);
  const marcaram = useMemo(() => semDuplicados(leads).filter((g) => g.turma === data).sort((a, b) => a.nome.localeCompare(b.nome, "pt")), [leads, data]);
  const reconhecidas = new Set<number>();
  const linhas = marcaram.map((g) => {
    const ps = presencasDe(g, doDia);
    for (const p of ps) reconhecidas.add(p.id);
    return { g, acesso: ps.some((p) => p.fonte === "acesso"), manual: ps.filter((p) => p.fonte === "manual") };
  });
  const outras = doDia.filter((p) => !reconhecidas.has(p.id));
  const antigo = data < INICIO_ACESSOS;

  async function gravar(lista: PresencaRecebida[]) {
    const rows = linhasDePresenca(lista, "manual", hojeSP());
    if (!rows.length) return toast("Nada para marcar. Confira os nomes ou WhatsApps.");
    setSalvando(true);
    const { error } = await sb.from("presencas").upsert(rows, { onConflict: "chave", ignoreDuplicates: true });
    setSalvando(false);
    if (error) return toast(/presencas/.test(error.message) ? "Falta aplicar a migração 0021 no Supabase." : erroAmigavel(error));
    await recarregar();
    return true;
  }
  async function tirar(ids: number[]) {
    setSalvando(true);
    const { error } = await sb.from("presencas").delete().in("id", ids);
    setSalvando(false);
    if (error) return toast(erroAmigavel(error));
    await recarregar();
  }
  async function marcar(g: (typeof linhas)[number]["g"], sim: boolean, manual: { id: number }[]) {
    if (!sim) return tirar(manual.map((p) => p.id));
    if (await gravar([{ dia: data, nome: g.nome, whatsapp: g.lead.whatsapp || g.lead.whatsapp_questionario || "" }])) toast(`${g.nome.split(" ")[0]} marcado como presente.`);
  }
  async function colarLista() {
    const lista = lerListaColada(colar, data);
    if (await gravar(lista)) { setColar(""); toast(`${lista.length} ${lista.length === 1 ? "presença marcada" : "presenças marcadas"}.`); }
  }

  return (
    <section className="admin-sec">
      <h2>Presença na turma de {diaMes(data)}</h2>
      <p className="sub">
        {antigo
          ? "Esta turma é anterior ao registro de entrada na sala (09/10/2026). Marque aqui quem veio; sem marcação, os convidados ficam como \"A confirmar\"."
          : "Quem entrou na sala aparece sozinho, pela rotina pós-workshop. Marque à mão só quem veio e não aparece no registro."}
        {" "}O questionário prévio não conta como presença.
      </p>
      {linhas.length === 0 ? <p className="sub">Ninguém marcou esta turma com cupom.</p> : (
        <div className="tbl-wrap">
          <table className="admin-table">
            <thead><tr><th>Quem marcou esta turma</th><th>Cupom</th><th>WhatsApp</th><th>Presença</th></tr></thead>
            <tbody>
              {linhas.map(({ g, acesso, manual }) => (
                <tr key={g.lead.chave}>
                  <td><b>{g.nome}</b>{cleanEmpresa(g.lead.empresa || "") ? <div className="sub">{cleanEmpresa(g.lead.empresa || "")}</div> : null}</td>
                  <td className="mono">{g.lead.codigo}</td>
                  <td>{g.lead.whatsapp}</td>
                  <td>
                    {acesso ? <span className="chip n5">Entrou na sala</span> : (
                      <label className="mini" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <input type="checkbox" style={{ width: "auto" }} disabled={salvando} checked={manual.length > 0}
                          onChange={(e) => marcar(g, e.target.checked, manual)} />
                        Veio (marcado à mão)
                      </label>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {outras.length > 0 && (
        <>
          <p className="sub" style={{ marginTop: 10 }}>Também estiveram nesta data ({outras.length}), sem inscrição com cupom para esta turma:</p>
          <div className="tbl-wrap">
            <table className="admin-table">
              <tbody>
                {outras.map((p) => (
                  <tr key={p.id}>
                    <td>{p.nome || <span className="sub">sem nome</span>}</td>
                    <td>{p.whatsapp}</td>
                    <td>{p.fonte === "acesso" ? "entrou na sala" : "marcado à mão"}</td>
                    <td>{p.fonte === "manual" && <button type="button" className="linkbtn" disabled={salvando} onClick={() => tirar([p.id])}>Tirar</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <label className="f" style={{ marginTop: 12 }}>Colar lista de quem veio (uma pessoa por linha: nome, WhatsApp ou os dois)
        <textarea rows={4} value={colar} onChange={(e) => setColar(e.target.value)} placeholder={"Maria Clara Dias, (84) 98888-7777\nJoão Lima"} />
      </label>
      <div className="novo-actions">
        <button type="button" onClick={colarLista} disabled={salvando || !colar.trim()}>Marcar presença</button>
      </div>
    </section>
  );
}
