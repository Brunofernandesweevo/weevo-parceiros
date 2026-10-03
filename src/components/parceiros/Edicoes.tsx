"use client";

import { useState } from "react";
import { Convidado, Edicao, dataBR, diasEntre, foiPresente, hojeSP, listaD2, mesDe, relatorioD1 } from "@/lib/parceiros";
import { fmtWhen } from "@/lib/regras";
import { copyText } from "@/lib/navegador";
import { erroAmigavel, type Ctx } from "./Crm";

const VAO = ["Inscrito", "Confirmado"];

export default function Edicoes(ctx: Ctx) {
  const { d, sb, recarregar, toast, nomeDe } = ctx;
  const hoje = hojeSP();
  const proxima = d.edicoes.find((e) => e.data >= hoje) || d.edicoes[d.edicoes.length - 1];
  const [sel, setSel] = useState<number | null>(proxima?.id ?? null);
  const [nova, setNova] = useState(false);
  const [f, setF] = useState({ data: "", horario: "16h", local: "Weevo, R. Lafayete Lamartine, 1945, Candelária, Natal/RN", capacidade: String(d.config?.capacidade_padrao ?? 40) });

  const ed = d.edicoes.find((e) => e.id === sel) || null;
  const daEd = ed ? d.convidados.filter((c) => c.edicao_id === ed.id && c.etapa !== "Desistiu") : [];
  const confirmados = daEd.filter((c) => c.etapa === "Confirmado" || (c.confirmado_em && VAO.includes(c.etapa)));
  const anfs = [...new Set(daEd.map((c) => c.anfitriao_id))];

  async function criar() {
    if (!f.data) return toast("Escolha a data.");
    const { data, error } = await sb.from("edicoes").insert({ data: f.data, horario: f.horario, local: f.local, capacidade: Number(f.capacidade) || 40 }).select("id").single();
    if (error) return toast(erroAmigavel(error));
    await recarregar();
    setSel(data.id);
    setNova(false);
    toast("Edição criada");
  }

  async function salvarEd(campos: Partial<Edicao>) {
    if (!ed) return;
    const { error } = await sb.from("edicoes").update(campos).eq("id", ed.id);
    if (error) return toast(erroAmigavel(error));
    await recarregar();
  }

  async function marcar(aid: string, campo: "lista_d2_em" | "relatorio_d1_em") {
    if (!ed) return;
    const { error } = await sb.from("edicao_anfitriao").upsert({ edicao_id: ed.id, anfitriao_id: aid, [campo]: new Date().toISOString() });
    if (error) return toast(erroAmigavel(error));
    await recarregar();
  }

  async function presenca(c: Convidado, etapa: Convidado["etapa"]) {
    const { error } = await sb.from("convidados").update({ etapa }).eq("id", c.id);
    if (error) return toast(erroAmigavel(error));
    await recarregar();
  }

  async function copiar(txt: string, aviso: string) {
    toast((await copyText(txt)) ? aviso : "Não deu para copiar.");
  }

  return (
    <>
      <div className="crm-barra">
        <select aria-label="Edição" value={sel ?? ""} onChange={(e) => setSel(Number(e.target.value))}>
          {d.edicoes.length === 0 && <option value="">Nenhuma edição</option>}
          {d.edicoes.map((e) => {
            const n = d.convidados.filter((c) => c.edicao_id === e.id && c.etapa !== "Desistiu" && c.etapa !== "Convite enviado").length;
            return <option key={e.id} value={e.id}>{dataBR(e.data)}/{e.data.slice(2, 4)} · {n} inscrito(s){e.data < hoje ? " · realizada" : ""}</option>;
          })}
        </select>
        <button type="button" className="primary" onClick={() => setNova(!nova)}>+ Nova edição</button>
      </div>

      {nova && (
        <section className="admin-sec">
          <h2>Nova edição</h2>
          <div className="ficha-grid">
            <label className="f">Data<input type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></label>
            <label className="f">Horário<input value={f.horario} onChange={(e) => setF({ ...f, horario: e.target.value })} /></label>
            <label className="f">Capacidade<input type="number" value={f.capacidade} onChange={(e) => setF({ ...f, capacidade: e.target.value })} /></label>
            <label className="f">Local<input value={f.local} onChange={(e) => setF({ ...f, local: e.target.value })} /></label>
          </div>
          <div className="novo-actions"><button type="button" className="primary" onClick={criar}>Criar edição</button><button type="button" onClick={() => setNova(false)}>Cancelar</button></div>
        </section>
      )}

      {!ed ? (
        <div className="empty">Cadastre a primeira edição do workshop.</div>
      ) : (
        <>
          <div className="stats">
            <div className="stat"><b>{daEd.filter((c) => c.etapa !== "Convite enviado").length}/{ed.capacidade}</b> lugares ocupados</div>
            <div className="stat"><b>{confirmados.length}</b> confirmados</div>
            <div className="stat"><b>{daEd.filter(foiPresente).length}</b> presentes</div>
            <div className="stat"><b>{daEd.filter((c) => c.etapa === "Comprou a imersão").length}</b> imersões</div>
            <div className="stat"><b>{ed.data < hoje ? "realizada" : diasEntre(hoje, ed.data) === 0 ? "hoje" : `faltam ${diasEntre(hoje, ed.data)} dias`}</b></div>
          </div>

          <section className="admin-sec">
            <h2>Dados da edição</h2>
            <div className="ficha-grid">
              <label className="f">Horário<input defaultValue={ed.horario} key={`h${ed.id}`} onBlur={(e) => e.target.value !== ed.horario && salvarEd({ horario: e.target.value })} /></label>
              <label className="f">Capacidade<input type="number" defaultValue={ed.capacidade} key={`c${ed.id}`} onBlur={(e) => Number(e.target.value) !== ed.capacidade && salvarEd({ capacidade: Number(e.target.value) || 40 })} /></label>
              <label className="f">Local<input defaultValue={ed.local} key={`l${ed.id}`} onBlur={(e) => e.target.value !== ed.local && salvarEd({ local: e.target.value })} /></label>
            </div>
            <p className="sub">Origem: aqui aparecem só os convidados de anfitriões (público quente). Os inscritos por anúncio ficam na landing page.</p>
          </section>

          <section className="admin-sec">
            <h2>Anfitriões desta edição</h2>
            {anfs.length === 0 ? <p className="sub">Nenhum convidado de anfitrião nesta edição.</p> : (
              <div className="tbl-wrap">
                <table className="admin-table">
                  <thead><tr><th>Anfitrião</th><th>Inscritos</th><th>Confirmados</th><th>Lista D-2</th><th>Relatório D+1</th></tr></thead>
                  <tbody>
                    {anfs.map((aid) => {
                      const meus = daEd.filter((c) => c.anfitriao_id === aid);
                      const conf = meus.filter((c) => c.confirmado_em || c.etapa === "Confirmado");
                      const reg = d.ea.find((x) => x.edicao_id === ed.id && x.anfitriao_id === aid);
                      const nome = d.porId.get(aid)?.nome || "";
                      const livres = d.codigos.filter((c) => c.anfitriao_id === aid && c.mes === mesDe(hoje) && c.situacao === "livre").length;
                      return (
                        <tr key={aid}>
                          <td>{nomeDe(aid)}</td>
                          <td>{meus.filter((c) => c.etapa !== "Convite enviado").length}</td>
                          <td>{conf.length}</td>
                          <td>
                            <button type="button" className="linkbtn" onClick={() => copiar(listaD2(nome, ed, conf.length ? conf : meus), "Lista D-2 copiada")}>Copiar</button>{" "}
                            {reg?.lista_d2_em ? <span className="sub">enviada {fmtWhen(reg.lista_d2_em)}</span> : <button type="button" className="linkbtn" onClick={() => marcar(aid, "lista_d2_em")}>marcar enviada</button>}
                          </td>
                          <td>
                            <button type="button" className="linkbtn" onClick={() => copiar(relatorioD1(nome, ed, meus, livres), "Relatório D+1 copiado")}>Copiar</button>{" "}
                            {reg?.relatorio_d1_em ? <span className="sub">enviado {fmtWhen(reg.relatorio_d1_em)}</span> : <button type="button" className="linkbtn" onClick={() => marcar(aid, "relatorio_d1_em")}>marcar enviado</button>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="admin-sec">
            <h2>Check-in</h2>
            {daEd.length === 0 ? <p className="sub">Ninguém nesta edição.</p> : (
              <div className="tbl-wrap">
                <table className="admin-table">
                  <thead><tr><th>Convidado</th><th>Anfitrião</th><th>Etapa</th><th>Presença</th></tr></thead>
                  <tbody>
                    {daEd.sort((a, b) => a.nome.localeCompare(b.nome, "pt")).map((c) => (
                      <tr key={c.id}>
                        <td><b>{c.nome}</b><div className="sub">{c.empresa}</div></td>
                        <td>{d.porId.get(c.anfitriao_id)?.empresa || nomeDe(c.anfitriao_id)}</td>
                        <td>{c.etapa}</td>
                        <td>
                          <div className="regua">
                            <button type="button" className={foiPresente(c) ? "feito" : ""} aria-pressed={foiPresente(c)} onClick={() => !foiPresente(c) && presenca(c, "Presente")}>Presente</button>
                            <button type="button" className={c.etapa === "Ausente" ? "feito falta" : ""} aria-pressed={c.etapa === "Ausente"} onClick={() => c.etapa !== "Ausente" && presenca(c, "Ausente")}>Ausente</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}
