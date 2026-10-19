"use client";

import { useState } from "react";
import { Convidado, Edicao, diasEntre, foiPresente, hojeSP, listaD2, mesDe, relatorioD1 } from "@/lib/parceiros";
import { fmtWhen } from "@/lib/regras";
import { copyText } from "@/lib/navegador";
import { STATUS_TURMA, diaMes, horaTexto, statusDaTurma, turmaDaEdicao, type StatusTurma } from "@/lib/turmas";
import { erroAmigavel, type Ctx } from "./Crm";
import PresencaTurma from "./PresencaTurma";
import { useLeads } from "./usarLeads";

const VAO = ["Inscrito", "Confirmado"];
const ROTULO_STATUS: Record<StatusTurma, string> = { aberta: "Aberta", lotada: "Lotada", encerrada: "Encerrada", cancelada: "Cancelada" };
const CHIP_STATUS: Record<StatusTurma, string> = { aberta: "lp-criado", lotada: "lp-pendente", encerrada: "", cancelada: "lp-erro" };
const NOVA = { data: "", inicio: "", modalidade: "presencial", local: "", vagas: "", status: "aberta" };

// Turmas do workshop: fonte única de data e horário. Cada turma tem início, modalidade, local ou link, vagas e status
// (vira "encerrada" sozinha 4 horas depois do início). Embaixo, a presença de quem marcou a turma.
export default function Edicoes(ctx: Ctx) {
  const { d, sb, recarregar, toast, nomeDe } = ctx;
  const hoje = hojeSP();
  const proxima = d.edicoes.find((e) => e.data >= hoje) || d.edicoes[d.edicoes.length - 1];
  const [sel, setSel] = useState<number | null>(proxima?.id ?? null);
  const [nova, setNova] = useState(false);
  const [editando, setEditando] = useState<number | null>(null);
  const [f, setF] = useState(NOVA);
  const leads = useLeads(sb, d);
  const statusDe = (e: Edicao) => statusDaTurma(turmaDaEdicao(e));
  const ordenadas = [...d.edicoes].sort((a, b) => b.data.localeCompare(a.data));

  const ed = d.edicoes.find((e) => e.id === sel) || null;
  const daEd = ed ? d.convidados.filter((c) => c.edicao_id === ed.id && c.etapa !== "Desistiu") : [];
  const confirmados = daEd.filter((c) => c.etapa === "Confirmado" || (c.confirmado_em && VAO.includes(c.etapa)));
  const anfs = [...new Set(daEd.map((c) => c.anfitriao_id))];

  // Quantas pessoas estão ligadas à turma (convidados, presenças, cupons e contatos com essa data).
  // Com alguém ligado a turma não pode ser removida nem mudar de data, para ninguém ficar sem turma.
  function ligados(e: Edicao) {
    return d.convidados.filter((c) => c.edicao_id === e.id).length
      + d.presencas.filter((p) => p.data === e.data).length
      + [...d.turmaDoCupom.values()].filter((dt) => dt === e.data).length
      + d.contatos.filter((c) => c.data_workshop === e.data && !c.removido_em).length;
  }

  function abrirNova() {
    setEditando(null);
    setF(NOVA);
    setNova(!nova || editando != null);
  }

  function abrirEdicao(e: Edicao) {
    setEditando(e.id);
    setF({ data: e.data, inicio: (e.inicio || "").slice(0, 5), modalidade: e.modalidade || "presencial", local: e.local || "",
      vagas: e.capacidade == null ? "" : String(e.capacidade), status: e.status || "aberta" });
    setNova(true);
  }

  function fechar() {
    setNova(false);
    setEditando(null);
    setF(NOVA);
  }

  async function salvarForm() {
    if (!f.data) return toast("Escolha a data.");
    if (!f.inicio) return toast("Preencha o horário de início.");
    const vagas = f.vagas.trim() ? Number(f.vagas) : null;
    if (vagas != null && !(vagas >= 1)) return toast("Vagas precisa ser 1 ou mais, ou fique em branco.");
    const campos = { data: f.data, inicio: f.inicio, modalidade: f.modalidade, local: f.local.trim(), capacidade: vagas, status: f.status };
    const antiga = editando != null ? d.edicoes.find((e) => e.id === editando) : null;
    if (antiga && antiga.data !== f.data && ligados(antiga) > 0)
      return toast(`Essa turma já tem ${ligados(antiga)} pessoa(s) ligada(s). Para trocar o dia, crie a nova turma e marque esta como Cancelada.`);
    const { data, error } = antiga
      ? await sb.from("edicoes").update(campos).eq("id", antiga.id).select("id").single()
      : await sb.from("edicoes").insert(campos).select("id").single();
    if (error) return toast(/inicio|modalidade|status/.test(error.message) ? "Falta aplicar a migração 0021 no Supabase." : erroAmigavel(error));
    await recarregar();
    setSel(data.id);
    fechar();
    toast(antiga ? "Turma salva" : "Turma criada");
  }

  async function remover(e: Edicao) {
    const n = ligados(e);
    if (n > 0) return toast(`Não dá para remover: ${n} pessoa(s) ligada(s) a esta turma. Marque como Cancelada.`);
    if (!window.confirm(`Remover a turma de ${diaMes(e.data)}/${e.data.slice(2, 4)}? Isso não pode ser desfeito.`)) return;
    const { error } = await sb.from("edicoes").delete().eq("id", e.id).select("id").single();
    if (error) return toast(/foreign key|violates/i.test(error.message) ? "Não dá para remover: há convidados ligados a esta turma. Marque como Cancelada."
      : /0 rows|PGRST116/i.test(error.message + (error as { code?: string }).code) ? "Falta aplicar a migração 0023 no Supabase." : erroAmigavel(error));
    if (editando === e.id) fechar();
    if (sel === e.id) setSel(null);
    await recarregar();
    toast("Turma removida");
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
        <p className="sub" style={{ margin: 0 }}>Data e horário de cada turma valem para todo o sistema (mensagens, presença e Agradecer / Informar).</p>
        <span className="spacer" />
        <button type="button" className="primary" onClick={abrirNova}>+ Nova turma</button>
      </div>

      {nova && (
        <section className="admin-sec">
          <h2>{editando != null ? "Editar turma" : "Nova turma"}</h2>
          <div className="ficha-grid">
            <label className="f">Data *<input type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></label>
            <label className="f">Horário de início *<input type="time" value={f.inicio} onChange={(e) => setF({ ...f, inicio: e.target.value })} /></label>
            <label className="f">Modalidade
              <select value={f.modalidade} onChange={(e) => setF({ ...f, modalidade: e.target.value })}><option value="presencial">Presencial</option><option value="online">Online</option></select>
            </label>
            <label className="f">Local ou link<input value={f.local} onChange={(e) => setF({ ...f, local: e.target.value })} placeholder="opcional" /></label>
            <label className="f">Vagas<input type="number" min={1} value={f.vagas} onChange={(e) => setF({ ...f, vagas: e.target.value })} placeholder="opcional" /></label>
            <label className="f">Status
              <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{STATUS_TURMA.map((s) => <option key={s} value={s}>{ROTULO_STATUS[s]}</option>)}</select>
            </label>
          </div>
          <div className="novo-actions"><button type="button" className="primary" onClick={salvarForm}>{editando != null ? "Salvar" : "Criar turma"}</button><button type="button" onClick={fechar}>Cancelar</button></div>
        </section>
      )}

      {ordenadas.length === 0 ? <div className="empty">Cadastre a primeira turma do workshop.</div> : (
        <div className="tbl-wrap">
          <table className="admin-table">
            <thead><tr><th>Data</th><th>Início</th><th>Modalidade</th><th>Local ou link</th><th>Vagas</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {ordenadas.map((e) => {
                const st = statusDe(e);
                return (
                  <tr key={e.id} className={`clicavel${e.id === sel ? " agr-pendente" : ""}`} onClick={() => setSel(e.id)} aria-selected={e.id === sel}>
                    <td><b>{diaMes(e.data)}/{e.data.slice(2, 4)}</b></td>
                    <td>{e.inicio ? horaTexto(e.inicio) : <span className="chip lp-pendente" title="Sem horário a turma não entra nas mensagens">sem horário</span>}</td>
                    <td>{e.modalidade === "online" ? "Online" : "Presencial"}</td>
                    <td>{e.local || <span className="sub">não informado</span>}</td>
                    <td className="num">{e.capacidade ?? <span className="sub">sem limite</span>}</td>
                    <td><span className={`chip ${CHIP_STATUS[st]}`}>{ROTULO_STATUS[st]}</span>{st !== (e.status || "aberta") && <div className="sub">automático</div>}</td>
                    <td style={{ whiteSpace: "nowrap" }} onClick={(ev) => ev.stopPropagation()}>
                      <button type="button" className="linkbtn" onClick={() => abrirEdicao(e)}>Editar</button>{" "}
                      <button type="button" className="linkbtn" onClick={() => remover(e)}>Remover</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {ed && (
        <>
          <div className="stats">
            <div className="stat"><b>{daEd.filter((c) => c.etapa !== "Convite enviado").length}{ed.capacidade ? `/${ed.capacidade}` : ""}</b> lugares ocupados</div>
            <div className="stat"><b>{confirmados.length}</b> confirmados</div>
            <div className="stat"><b>{daEd.filter(foiPresente).length}</b> presentes</div>
            <div className="stat"><b>{daEd.filter((c) => c.etapa === "Comprou a imersão").length}</b> imersões</div>
            <div className="stat"><b>{statusDe(ed) === "encerrada" ? "realizada" : diasEntre(hoje, ed.data) === 0 ? "hoje" : diasEntre(hoje, ed.data) > 0 ? `faltam ${diasEntre(hoje, ed.data)} dias` : ROTULO_STATUS[statusDe(ed)].toLowerCase()}</b></div>
          </div>

          <section className="admin-sec">
            <h2>Turma de {diaMes(ed.data)}</h2>
            <div className="ficha-grid">
              <label className="f">Horário de início *<input type="time" defaultValue={(ed.inicio || "").slice(0, 5)} key={`h${ed.id}`}
                onBlur={(e) => e.target.value && e.target.value !== (ed.inicio || "").slice(0, 5) && salvarEd({ inicio: e.target.value })} /></label>
              <label className="f">Modalidade
                <select value={ed.modalidade || "presencial"} onChange={(e) => salvarEd({ modalidade: e.target.value as Edicao["modalidade"] })}><option value="presencial">Presencial</option><option value="online">Online</option></select>
              </label>
              <label className="f">Local ou link<input defaultValue={ed.local} key={`l${ed.id}`} onBlur={(e) => e.target.value !== ed.local && salvarEd({ local: e.target.value.trim() })} /></label>
              <label className="f">Vagas<input type="number" min={1} placeholder="sem limite" defaultValue={ed.capacidade ?? ""} key={`c${ed.id}`}
                onBlur={(e) => { const v = e.target.value.trim() ? Number(e.target.value) : null; if (v !== ed.capacidade && (v == null || v >= 1)) salvarEd({ capacidade: v }); }} /></label>
              <label className="f">Status
                <select value={ed.status || "aberta"} onChange={(e) => salvarEd({ status: e.target.value as StatusTurma })}>{STATUS_TURMA.map((s) => <option key={s} value={s}>{ROTULO_STATUS[s]}</option>)}</select>
              </label>
            </div>
            <p className="sub">Depois do início + 4 horas a turma aparece como encerrada sozinha. Origem: aqui aparecem os convidados de anfitriões e a presença de quem usou cupom.</p>
          </section>

          <PresencaTurma {...ctx} data={ed.data} leads={leads} />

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
