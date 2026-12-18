"use client";

import { useEffect, useRef, useState } from "react";
import { ETAPA, horaInicio, mudarItens, passosPorPop, rotuloD, type ItensChecklist, type MudancaItem, type Parceiro, type PopId } from "@/lib/collab";
import { POP_ETAPAS, POP_VERSAO } from "@/lib/pop-collab";

// A etapa do card no formato do POP-COL-001 (tabela com cabeçalho petróleo e linhas alternadas):
// dono, prazo, como fazer (com os links) e pronto quando, mais o checklist.
// O quadradinho da etapa marca ou desmarca todas as sub-etapas de uma vez; cada sub-etapa também se marca sozinha.
// O checklist é editável em cada card: adicionar, editar e remover itens (só neste card; o POP não muda).
export default function PopDaEtapa({ p, marcar, salvarItens }: {
  p: Parceiro;
  marcar: (ids: string[], feito: boolean) => void;
  salvarItens: (itens: ItensChecklist) => void;
}) {
  const grupos = passosPorPop(p.etapa, p.checklist_itens);
  const etapa = ETAPA[p.etapa];
  if (!grupos.length) return null;
  const mudar = (n: PopId, m: MudancaItem) => salvarItens(mudarItens(p.checklist_itens, p.etapa, n, m));
  return (
    <section className="wv-pop-card" aria-label="Etapa no POP">
      <div className="wv-pop-topo">
        <span className="rot">POP-COL-001 · {POP_VERSAO}</span>
        <a href="/collab/pop" target="_blank" rel="noopener">Abrir o POP inteiro ↗</a>
      </div>

      {grupos.map(({ n, passos, editado }, i) => {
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
                  <tr><th>Workshop</th><td>{p.data_collab.split("-").reverse().join("/")} {[horaInicio(p), p.hora_fim].filter(Boolean).join(" às ")} · {rotuloD(p.data_collab)}</td></tr>
                )}
                <tr><th>Como fazer</th><td className="como" dangerouslySetInnerHTML={{ __html: e.comoFazer }} /></tr>
                <tr><th>Pronto quando</th><td>{e.pronto}</td></tr>
              </tbody>
            </table>
            <ul className="sub" aria-label={`Checklist da etapa ${n}`}>
              {passos.map((s) => (
                <Item
                  key={s.id}
                  texto={s.texto}
                  dono={s.dono}
                  ok={!!p.checklist?.[s.id]}
                  marcar={(v) => marcar([s.id], v)}
                  editar={(texto) => mudar(n, { tipo: "editar", id: s.id, texto })}
                  remover={() => mudar(n, { tipo: "remover", id: s.id })}
                />
              ))}
              {passos.length === 0 && <li className="vazio">Nenhum item nesta etapa.</li>}
            </ul>
            <div className="wv-pop-mais">
              <NovoItem adicionar={(texto) => mudar(n, { tipo: "adicionar", texto })} />
              {editado && (
                <button type="button" className="padrao" onClick={() => {
                  if (window.confirm("Voltar ao checklist do POP nesta etapa? Os itens que você criou ou editou aqui somem (o que já estava marcado continua marcado).")) mudar(n, { tipo: "padrao" });
                }}>Voltar ao checklist do POP</button>
              )}
            </div>
          </div>
        );
      })}

      {etapa.atencao?.map((t) => (
        <div key={t} className="wv-pop-atencao"><b>▲ ATENÇÃO</b><span>{t}</span></div>
      ))}
    </section>
  );
}

// Um item do checklist: marcar, editar o texto (✎) e remover (×).
function Item({ texto, dono, ok, marcar, editar, remover }: {
  texto: string; dono?: string; ok: boolean;
  marcar: (v: boolean) => void; editar: (texto: string) => void; remover: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  if (editando) {
    return (
      <li className="editando">
        <CampoTexto inicial={texto} rotulo="Texto do item" aoSalvar={(t) => { if (t !== texto) editar(t); setEditando(false); }} aoCancelar={() => setEditando(false)} />
      </li>
    );
  }
  return (
    <li className={ok ? "feito" : ""}>
      <label>
        <input type="checkbox" checked={ok} onChange={(ev) => marcar(ev.target.checked)} />
        <span className="tx">{texto}</span>
        {dono && <span className="dono">{dono}</span>}
      </label>
      {confirmar ? (
        <span className="acoes sim">
          <span>Remover?</span>
          <button type="button" className="rem" onClick={() => { setConfirmar(false); remover(); }}>Sim</button>
          <button type="button" onClick={() => setConfirmar(false)}>Não</button>
        </span>
      ) : (
        <span className="acoes">
          <button type="button" title="Editar item" aria-label={`Editar item: ${texto}`} onClick={() => setEditando(true)}>✎</button>
          <button type="button" title="Remover item" aria-label={`Remover item: ${texto}`} onClick={() => setConfirmar(true)}>×</button>
        </span>
      )}
    </li>
  );
}

function NovoItem({ adicionar }: { adicionar: (texto: string) => void }) {
  const [aberto, setAberto] = useState(false);
  if (!aberto) return <button type="button" className="add" onClick={() => setAberto(true)}>+ Adicionar item</button>;
  return (
    <CampoTexto
      inicial=""
      rotulo="Novo item do checklist"
      dica="Escreva o item e aperte Enter"
      aoSalvar={(t) => { if (t) adicionar(t); setAberto(false); }}
      aoCancelar={() => setAberto(false)}
    />
  );
}

// Caixa de texto: Enter salva, Esc cancela, clicar fora salva.
function CampoTexto({ inicial, rotulo, dica, aoSalvar, aoCancelar }: {
  inicial: string; rotulo: string; dica?: string; aoSalvar: (t: string) => void; aoCancelar: () => void;
}) {
  const [v, setV] = useState(inicial);
  const fim = useRef(false);
  const sair = (salvar: boolean) => {
    if (fim.current) return;
    fim.current = true;
    if (salvar) aoSalvar(v.trim()); else aoCancelar();
  };
  return (
    <span className="wv-pop-campo">
      <input
        autoFocus
        aria-label={rotulo}
        placeholder={dica}
        value={v}
        maxLength={300}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); sair(true); }
          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); sair(false); }
        }}
        onBlur={() => sair(true)}
      />
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => sair(true)}>Salvar</button>
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => sair(false)}>Cancelar</button>
    </span>
  );
}

// Quadradinho que também mostra "parte feita" (traço) quando só algumas sub-etapas estão marcadas.
function Caixa({ marcada, meio, aoMudar, rotulo }: { marcada: boolean; meio: boolean; aoMudar: (v: boolean) => void; rotulo: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = meio; }, [meio]);
  return <input ref={ref} type="checkbox" aria-label={rotulo} checked={marcada} onChange={(e) => aoMudar(e.target.checked)} />;
}
