"use client";

import { useMemo, useState } from "react";
import { gatilhoComparecimento, hojeSP, indicadores, mesDe, nomeMes, pendencias, ranking, reais, verificarConsistencia } from "@/lib/parceiros";
import type { Ctx } from "./Crm";

const pctTxt = (v: number | null, chave: string) => (v == null ? "sem dados" : chave === "nps" ? String(v) : `${Math.round(v * 100)}%`);

export default function Painel({ d, nomeDe, irPara }: Ctx) {
  const hoje = hojeSP();
  const mes = mesDe(hoje);
  const [verTodas, setVerTodas] = useState(false);

  const ind = useMemo(() => indicadores(d.anfitrioes, d.convidados, d.edicoes, hoje), [d, hoje]);
  const pend = useMemo(() => pendencias(d.anfitrioes, d.convidados, d.edicoes, d.codigos, d.ea, d.comissoes, nomeDe, hoje), [d, nomeDe, hoje]);
  const rank = useMemo(() => ranking(d.anfitrioes, d.convidados).slice(0, 10), [d]);
  const verif = useMemo(() => verificarConsistencia(d.contatos, d.anfitrioes, d.codigos, d.convidados), [d]);
  const nVerif = verif.semCadastro.length + verif.semCupom.length + verif.semIndicado.length;
  const alerta = useMemo(() => gatilhoComparecimento(d.convidados, d.edicoes, hoje), [d, hoje]);

  const ativos = d.anfitrioes.filter((a) => a.situacao === "ativo");
  const codMes = d.codigos.filter((c) => c.mes === mes);
  const usadosMes = codMes.filter((c) => c.situacao === "enviado" || c.situacao === "usado").length;
  const proxima = d.edicoes.find((e) => e.data >= hoje);
  const inscritosProx = proxima ? d.convidados.filter((c) => c.edicao_id === proxima.id && ["Inscrito", "Confirmado"].includes(c.etapa)).length : 0;
  const aPagar = d.comissoes.filter((c) => c.status === "prevista" || c.status === "aprovada").reduce((t, c) => t + Number(c.valor), 0);
  const mostradas = verTodas ? pend : pend.slice(0, 15);

  const abaDe = (tipo: string) =>
    tipo === "Comissão" ? "comissoes" : ["Anfitrião", "Check-in"].includes(tipo) ? "edicoes" : ["Códigos", "Lembrete", "Stripe", "Cadastro"].includes(tipo) ? "anfitrioes" : "convidados";

  return (
    <>
      {alerta && (
        <div className="alert" role="alert">
          Comparecimento abaixo de 70% em 2 edições seguidas. Pelo Manual, é hora de reabrir o mecanismo de compromisso (formulário, confirmação e régua).
        </div>
      )}

      <div className="stats">
        <div className="stat"><b>{ativos.length}</b> anfitriões ativos</div>
        <div className="stat"><b>{usadosMes}/{codMes.length}</b> convites de {nomeMes(hoje)} usados</div>
        <div className="stat"><b>{inscritosProx}</b> inscritos {proxima ? `para ${proxima.data.slice(8, 10)}/${proxima.data.slice(5, 7)}` : "(sem próxima edição)"}</div>
        <div className="stat"><b>{reais(aPagar)}</b> em comissões a pagar</div>
      </div>

      <section className="admin-sec">
        <h2>Pendências de hoje ({pend.length})</h2>
        {pend.length === 0 ? (
          <p className="sub">Nada pendente. Bom trabalho.</p>
        ) : (
          <ul className="pend">
            {mostradas.map((p, i) => (
              <li key={i} className={p.quando === "atrasada" ? "atrasada" : ""}>
                <span className="chip">{p.tipo}</span>
                <span>{p.texto}</span>
                {p.quando === "atrasada" && <span className="chip semtag">atrasada</span>}
                <button type="button" className="linkbtn" onClick={() => irPara(abaDe(p.tipo))}>Abrir</button>
              </li>
            ))}
          </ul>
        )}
        {pend.length > 15 && (
          <button type="button" className="linkbtn" onClick={() => setVerTodas(!verTodas)}>{verTodas ? "Mostrar menos" : `Mostrar todas (${pend.length})`}</button>
        )}
      </section>

      <section className="admin-sec">
        <h2>Verificação dos anfitriões ({nVerif})</h2>
        {nVerif === 0 ? (
          <p className="sub">Tudo certo: quem está em etapa de anfitrião tem cadastro, os anfitriões ativos têm cupom e quem indicou tem indicados ligados.</p>
        ) : (
          <ul className="pend">
            {verif.semCadastro.map((c) => (
              <li key={"cad" + c.id}>
                <span className="chip">Sem cadastro</span>
                <span><b>{c.nome}</b> está em &quot;{c.status}&quot; e não tem cadastro de anfitrião. No card, use &quot;Criar anfitrião&quot;.</span>
                <button type="button" className="linkbtn" onClick={() => irPara("funil", c.nome)}>Abrir no Funil</button>
              </li>
            ))}
            {verif.semCupom.map((a) => (
              <li key={"cup" + a.contato_id}>
                <span className="chip">Sem cupom</span>
                <span><b>{nomeDe(a.contato_id)}</b> é anfitrião ativo e não tem cupom. Na ficha dele, gere os códigos.</span>
                <button type="button" className="linkbtn" onClick={() => irPara("anfitrioes")}>Abrir</button>
              </li>
            ))}
            {verif.semIndicado.map((c) => (
              <li key={"ind" + c.id}>
                <span className="chip">Sem indicado</span>
                <span><b>{c.nome}</b> está em &quot;Já indicou pessoas&quot;, mas ninguém está ligado a ele. No card, use &quot;Indicados&quot;.</span>
                <button type="button" className="linkbtn" onClick={() => irPara("funil", c.nome)}>Abrir no Funil</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="admin-sec">
        <h2>Metas do canal</h2>
        <div className="metas">
          {ind.map((i) => (
            <div key={i.chave} className={`meta ${i.ok == null ? "neutra" : i.ok ? "ok" : "ruim"}`}>
              <div className="meta-nome">{i.nome}</div>
              <div className="meta-valor">{pctTxt(i.valor, i.chave)}</div>
              <div className="meta-alvo">meta {i.meta}</div>
              <div className="meta-det">{i.detalhe}</div>
            </div>
          ))}
        </div>
        <p className="sub">Verde: dentro da meta. Vermelho: fora. Cinza: ainda sem dados suficientes.</p>
      </section>

      <section className="admin-sec">
        <h2>Ranking de anfitriões (convidados presentes)</h2>
        {rank.length === 0 ? (
          <p className="sub">Ainda não há convidados inscritos.</p>
        ) : (
          <div className="tbl-wrap">
            <table className="admin-table">
              <thead><tr><th>#</th><th>Anfitrião</th><th>Presentes</th><th>Imersões</th><th>Inscritos</th></tr></thead>
              <tbody>
                {rank.map((r, i) => (
                  <tr key={r.anfitriao.contato_id}>
                    <td>{i + 1}</td>
                    <td>{nomeDe(r.anfitriao.contato_id)}</td>
                    <td><b>{r.presentes}</b></td>
                    <td>{r.compras}</td>
                    <td>{r.inscritos}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="sub">Conta presença, não inscrição. É a base da prioridade na Weevo Partners.</p>
      </section>
    </>
  );
}
