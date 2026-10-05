"use client";

import { useMemo, useState } from "react";
import { Comissao, dataBR, demonstrativo, nomeMes, reais } from "@/lib/parceiros";
import { baixarCSV, copyText } from "@/lib/navegador";
import { erroAmigavel, type Ctx } from "./Crm";

const STATUS: Record<Comissao["status"], string> = { prevista: "Prevista", aprovada: "Aprovada", paga: "Paga", cancelada: "Cancelada" };

export default function Comissoes({ d, sb, admin, recarregar, toast, nomeDe }: Ctx) {
  const meses = useMemo(() => [...new Set(d.comissoes.map((c) => c.competencia))].sort().reverse(), [d.comissoes]);
  const [mes, setMes] = useState(meses[0] || "");
  const [fStatus, setFStatus] = useState("");
  const conv = useMemo(() => new Map(d.convidados.map((c) => [c.id, c])), [d.convidados]);
  const linhas = d.comissoes.filter((c) => (!mes || c.competencia === mes) && (!fStatus || c.status === fStatus));
  const porAnf = [...new Set(linhas.map((c) => c.anfitriao_id))];
  const soma = (st: Comissao["status"][]) => linhas.filter((c) => st.includes(c.status) && c.tipo !== "matricula").reduce((t, c) => t + Number(c.valor), 0);
  const matriculas = linhas.filter((c) => c.tipo === "matricula" && c.status !== "cancelada" && c.status !== "paga").length;

  async function mudar(c: Comissao, status: Comissao["status"]) {
    const { error } = await sb.from("comissoes").update({ status }).eq("id", c.id);
    if (error) return toast(erroAmigavel(error));
    await recarregar();
    toast(`Comissão ${STATUS[status].toLowerCase()}`);
  }

  async function copiarDemonstrativo(aid: string) {
    const itens = linhas.filter((c) => c.anfitriao_id === aid && c.status !== "cancelada").map((c) => ({
      convidado: conv.get(c.convidado_id)?.nome || "", valor: Number(c.valor), data: conv.get(c.convidado_id)?.comprou_em || null,
    }));
    toast((await copyText(demonstrativo(d.porId.get(aid)?.nome || "", mes || linhas[0]?.competencia || "", itens))) ? "Demonstrativo copiado" : "Não deu para copiar.");
  }

  return (
    <>
      <div className="crm-barra">
        <select aria-label="Mês da venda" value={mes} onChange={(e) => setMes(e.target.value)}>
          <option value="">Todos os meses</option>
          {meses.map((m) => <option key={m} value={m}>{nomeMes(m)} de {m.slice(0, 4)}</option>)}
        </select>
        <select aria-label="Situação" value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
          <option value="">Todas as situações</option>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button type="button" onClick={() => baixarCSV(`comissoes-${mes || "todas"}.csv`, ["Anfitrião", "Convidado", "Compra", "Base", "%", "Valor", "Situação", "Paga em"],
          linhas.map((c) => [nomeDe(c.anfitriao_id), conv.get(c.convidado_id)?.nome || "", conv.get(c.convidado_id)?.comprou_em || "", c.base, c.percentual, c.valor, STATUS[c.status], c.paga_em || ""]))}>
          Baixar CSV
        </button>
      </div>

      <div className="stats">
        <div className="stat"><b>{reais(soma(["prevista"]))}</b> previstas</div>
        <div className="stat"><b>{reais(soma(["aprovada"]))}</b> aprovadas (pagar dia 10)</div>
        <div className="stat"><b>{reais(soma(["paga"]))}</b> pagas</div>
        <div className="stat"><b>{matriculas}</b> matrícula(s) da equipe a entregar</div>
      </div>

      {!admin && <p className="sub">Só o admin aprova e marca comissões como pagas.</p>}

      {linhas.length === 0 ? (
        <div className="empty">Nenhuma retribuição. Ela nasce sozinha quando um convidado de parceiro (comissão ou matrícula da equipe) compra a imersão em até {d.config?.prazo_compra_dias ?? 30} dias.</div>
      ) : (
        porAnf.map((aid) => (
          <section key={aid} className="admin-sec">
            <div className="novo-actions" style={{ justifyContent: "space-between" }}>
              <h2>{nomeDe(aid)}</h2>
              <button type="button" onClick={() => copiarDemonstrativo(aid)}>Copiar demonstrativo</button>
            </div>
            <div className="tbl-wrap">
              <table className="admin-table">
                <thead><tr><th>Convidado</th><th>Compra</th><th>Valor</th><th>Situação</th><th></th></tr></thead>
                <tbody>
                  {linhas.filter((c) => c.anfitriao_id === aid).map((c) => {
                    const cv = conv.get(c.convidado_id);
                    return (
                      <tr key={c.id}>
                        <td>{cv?.nome}{c.observacao && <div className="sub">{c.observacao}</div>}</td>
                        <td>{cv?.comprou_em ? dataBR(cv.comprou_em) : ""}</td>
                        <td>{c.tipo === "matricula" ? <b>1 matrícula da equipe</b> : <>{reais(Number(c.valor))} <span className="sub">({c.percentual}% de {reais(Number(c.base))})</span></>}</td>
                        <td>{c.tipo === "matricula" && c.status === "paga" ? "Entregue" : STATUS[c.status]}{c.paga_em ? ` em ${dataBR(c.paga_em)}` : ""}</td>
                        <td>
                          {admin && c.status === "prevista" && <button type="button" className="linkbtn" onClick={() => mudar(c, "aprovada")}>Aprovar</button>}{" "}
                          {admin && c.status === "aprovada" && <button type="button" className="linkbtn" onClick={() => mudar(c, "paga")}>{c.tipo === "matricula" ? "Marcar entregue" : "Marcar paga"}</button>}{" "}
                          {admin && (c.status === "prevista" || c.status === "aprovada") && <button type="button" className="linkbtn" onClick={() => mudar(c, "cancelada")}>Cancelar</button>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ))
      )}
      <p className="sub">
        Regras: comissão de 20% de R$ {d.config?.valor_imersao ?? 3997}, ou 1 matrícula da equipe do parceiro, por imersão comprada por convidado dele em até {d.config?.prazo_compra_dias ?? 30} dias da edição. Comissão paga no dia 10 do mês seguinte, com demonstrativo.
        Nunca se paga por recrutar parceiro. A origem da venda é fixada pelo código e não se sobrescreve.
      </p>
    </>
  );
}
