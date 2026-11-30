"use client";

import { useEffect, useRef } from "react";
import { ETAPA, passosPorPop, rotuloD, type Parceiro } from "@/lib/collab";
import { POP_ETAPAS, POP_VERSAO } from "@/lib/pop-collab";

// A etapa do card no formato do POP-COL-001 (tabela com cabeçalho petróleo e linhas alternadas):
// dono, prazo, como fazer (com os links) e pronto quando, mais o checklist.
// O quadradinho da etapa marca ou desmarca todas as sub-etapas de uma vez; cada sub-etapa também se marca sozinha.
export default function PopDaEtapa({ p, marcar }: {
  p: Parceiro;
  marcar: (ids: string[], feito: boolean) => void;
}) {
  const grupos = passosPorPop(p.etapa);
  const etapa = ETAPA[p.etapa];
  if (!grupos.length) return null;
  return (
    <section className="wv-pop-card" aria-label="Etapa no POP">
      <div className="wv-pop-topo">
        <span className="rot">POP-COL-001 · {POP_VERSAO}</span>
        <a href="/collab/pop" target="_blank" rel="noopener">Abrir o POP inteiro ↗</a>
      </div>

      {grupos.map(({ n, passos }, i) => {
        const e = POP_ETAPAS[n];
        if (!e) return null;
        const feitos = passos.filter((s) => p.checklist?.[s.id]).length;
        return (
          <div key={n} className="wv-pop-etapa" id={`pop-etapa-${n}`}>
            <div className="cab">
              <Caixa
                marcada={passos.length > 0 && feitos === passos.length}
                meio={feitos > 0 && feitos < passos.length}
                aoMudar={(v) => marcar(passos.map((s) => s.id), v)}
                rotulo={`Etapa ${n} do POP feita`}
              />
              <span className="n">{n}</span>
              <span className="nome">{e.nome}</span>
              <span className="cont">{feitos} de {passos.length}</span>
              <a href={`/collab/pop#etapa-${n}`} target="_blank" rel="noopener" title="Abrir esta etapa no POP">POP ↗</a>
            </div>
            <table>
              <tbody>
                <tr><th>Dono</th><td>{e.dono}</td></tr>
                <tr><th>Prazo</th><td>{e.prazo}</td></tr>
                {i === 0 && p.data_collab && (
                  <tr><th>Workshop</th><td>{p.data_collab.split("-").reverse().join("/")} {p.hora_collab} · {rotuloD(p.data_collab)}</td></tr>
                )}
                <tr><th>Como fazer</th><td className="como" dangerouslySetInnerHTML={{ __html: e.comoFazer }} /></tr>
                <tr><th>Pronto quando</th><td>{e.pronto}</td></tr>
              </tbody>
            </table>
            <ul className="sub" aria-label={`Checklist da etapa ${n}`}>
              {passos.map((s) => {
                const ok = !!p.checklist?.[s.id];
                return (
                  <li key={s.id} className={ok ? "feito" : ""}>
                    <label>
                      <input type="checkbox" checked={ok} onChange={(ev) => marcar([s.id], ev.target.checked)} />
                      <span className="tx">{s.texto}</span>
                      {s.dono && <span className="dono">{s.dono}</span>}
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}

      {etapa.atencao?.map((t) => (
        <div key={t} className="wv-pop-atencao"><b>▲ ATENÇÃO</b><span>{t}</span></div>
      ))}
    </section>
  );
}

// Quadradinho que também mostra "parte feita" (traço) quando só algumas sub-etapas estão marcadas.
function Caixa({ marcada, meio, aoMudar, rotulo }: { marcada: boolean; meio: boolean; aoMudar: (v: boolean) => void; rotulo: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = meio; }, [meio]);
  return <input ref={ref} type="checkbox" aria-label={rotulo} checked={marcada} onChange={(e) => aoMudar(e.target.checked)} />;
}
