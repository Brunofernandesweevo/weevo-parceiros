"use client";

import { useEffect, useRef, useState } from "react";
import { ETAPA, ORDEM, alertas, progresso, rotuloD, type EtapaId, type Parceiro } from "@/lib/collab";

// Colunas do funil: as etapas do POP e, no fim, quem pediu para colocar para depois.
export const COLUNAS: EtapaId[] = [...ORDEM, "depois"];
const CHAVE_ORDEM = "weevo-collab-colunas";

const fmtData = (iso: string | null) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");

// A ordem das colunas é só a arrumação da tela de quem usa (fica guardada no navegador).
// O "Pronto: passar para..." do painel continua seguindo a ordem do POP.
function ordemGuardada(): EtapaId[] {
  try {
    const l = JSON.parse(localStorage.getItem(CHAVE_ORDEM) || "null") as EtapaId[] | null;
    if (Array.isArray(l)) {
      const validas = l.filter((id) => COLUNAS.includes(id));
      return [...new Set([...validas, ...COLUNAS])];
    }
  } catch {}
  return COLUNAS;
}

export default function Funil({ porEtapa, abrir, mover }: {
  porEtapa: Map<EtapaId, Parceiro[]>;
  abrir: (id: string) => void;
  mover: (id: string, etapa: EtapaId) => void;
}) {
  const [colunas, setColunas] = useState<EtapaId[]>(COLUNAS);
  const [card, setCard] = useState<Parceiro | null>(null); // card sendo arrastado
  const [coluna, setColuna] = useState<EtapaId | null>(null); // coluna sendo arrastada
  const [sobre, setSobre] = useState<EtapaId | null>(null);
  const funil = useRef<HTMLDivElement>(null);
  const ponteiro = useRef<number | null>(null);

  useEffect(() => { setColunas(ordemGuardada()); }, []);
  const guardar = (l: EtapaId[]) => {
    setColunas(l);
    try { localStorage.setItem(CHAVE_ORDEM, JSON.stringify(l)); } catch {}
  };
  const personalizada = colunas.some((id, i) => id !== COLUNAS[i]);

  const moverColuna = (id: EtapaId, para: number) => {
    const l = colunas.filter((x) => x !== id);
    l.splice(Math.max(0, Math.min(para, l.length)), 0, id);
    guardar(l);
  };

  // Enquanto arrasta, o funil rola sozinho quando o mouse chega perto da borda (o navegador não faz isso).
  const arrastando = !!card || !!coluna;
  useEffect(() => {
    if (!arrastando) return;
    const pos = (e: DragEvent) => { ponteiro.current = e.clientX; };
    document.addEventListener("dragover", pos);
    let quadro = 0;
    const passo = () => {
      const el = funil.current, x = ponteiro.current;
      if (el && x !== null) {
        const r = el.getBoundingClientRect();
        const borda = 110;
        if (x < r.left + borda) el.scrollLeft -= Math.ceil((r.left + borda - x) / 5);
        else if (x > r.right - borda) el.scrollLeft += Math.ceil((x - (r.right - borda)) / 5);
      }
      quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => { cancelAnimationFrame(quadro); document.removeEventListener("dragover", pos); ponteiro.current = null; };
  }, [arrastando]);

  const terminar = () => { setCard(null); setColuna(null); setSobre(null); };

  // Coluna (ou atalho do rodapé) que recebe o card ou a coluna arrastada.
  const alvo = (id: EtapaId) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!card && !coluna) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (sobre !== id) setSobre(id);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre((s) => (s === id ? null : s));
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      if (card && card.etapa !== id) mover(card.id, id);
      if (coluna && coluna !== id) moverColuna(coluna, colunas.indexOf(id));
      terminar();
    },
  });

  return (
    <>
      <div className="wv-funil-ferr">
        <span className="wv-mut">Arraste o card para mudar a etapa. Para mudar a ordem das colunas, arraste o título ou use ◀ ▶.</span>
        {personalizada && <button className="wv-b s" onClick={() => guardar(COLUNAS)}>Voltar à ordem do POP</button>}
      </div>

      <div className="wv-funil" ref={funil}>
        {colunas.map((id, pos) => {
          const lista = porEtapa.get(id) || [];
          const fora = !ORDEM.includes(id);
          return (
            <section key={id} aria-label={ETAPA[id].nome} {...alvo(id)}
              className={`wv-col${fora ? " fora" : ""}${sobre === id ? " sobre" : ""}${coluna === id ? " arrastando" : ""}`}>
              <div className="wv-col-h" draggable title="Arraste para mudar a ordem da coluna"
                onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", id); setColuna(id); }}
                onDragEnd={terminar}>
                {!fora && <span className="num">{String(ORDEM.indexOf(id) + 1).padStart(2, "0")}</span>}
                <h3>{ETAPA[id].nome}</h3>
                <span className="q">{lista.length}</span>
                <span className="setas">
                  <button aria-label={`Mover a coluna ${ETAPA[id].nome} para a esquerda`} disabled={pos === 0} onClick={() => moverColuna(id, pos - 1)}>◀</button>
                  <button aria-label={`Mover a coluna ${ETAPA[id].nome} para a direita`} disabled={pos === colunas.length - 1} onClick={() => moverColuna(id, pos + 1)}>▶</button>
                </span>
              </div>
              {lista.length === 0 && <div className="vazio">{id === "a_abordar" ? "Ninguém aqui. Escolha alguém nas Sugestões." : id === "depois" ? "Arraste para cá quem pediu para falar mais tarde." : "Vazio"}</div>}
              {lista.map((p) => (
                <Card key={p.id} p={p} onClick={() => abrir(p.id)} arrastando={card?.id === p.id}
                  onDragStart={() => setCard(p)} onDragEnd={terminar} />
              ))}
            </section>
          );
        })}
      </div>

      {/* Atalho: com o card na mão, dá para soltar em qualquer etapa sem rolar o funil. */}
      {card && (
        <div className="wv-soltar" role="region" aria-label="Soltar em">
          <span>Soltar em:</span>
          {colunas.filter((id) => id !== card.etapa).map((id) => (
            <div key={id} className={`alvo${sobre === id ? " sobre" : ""}`} {...alvo(id)}>{ETAPA[id].nome}</div>
          ))}
        </div>
      )}
    </>
  );
}

function Card({ p, onClick, arrastando, onDragStart, onDragEnd }: {
  p: Parceiro; onClick: () => void; arrastando: boolean; onDragStart: () => void; onDragEnd: () => void;
}) {
  const al = alertas(p);
  const pr = progresso(p);
  return (
    <button className={`wv-card${arrastando ? " arrastando" : ""}`} onClick={onClick} draggable
      title="Clique para abrir ou arraste para outra coluna"
      onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.id); onDragStart(); }}
      onDragEnd={onDragEnd}>
      <span className="nm">{p.nome}</span>
      {p.empresa && <span className="em">{p.empresa}</span>}
      {p.observacao?.trim() && <span className="obs" title={p.observacao}>{p.observacao}</span>}
      {al.map((a) => (
        <span key={a.texto} className={`wv-al ${a.nivel}`}><span aria-hidden>{a.nivel === "risco" ? "⚠" : "◐"}</span>{a.nivel === "risco" ? "Risco" : "Atenção"}: {a.texto}</span>
      ))}
      <span className="rod">
        {p.motivacao && p.motivacao !== "A descobrir" && <span className="wv-tag">{p.motivacao}</span>}
        {p.data_collab && <span className="wv-tag t">{rotuloD(p.data_collab)} · {fmtData(p.data_collab)}</span>}
        {p.quem_aborda && p.quem_aborda !== "Bruno" && <span className="wv-tag">{p.quem_aborda}</span>}
      </span>
      {pr.total > 0 && (
        <>
          <span className="wv-barra" aria-hidden><i style={{ width: `${(pr.feitos / pr.total) * 100}%` }} /></span>
          <span className="wv-mut" style={{ fontSize: 12 }}>{pr.feitos} de {pr.total} passos</span>
        </>
      )}
    </button>
  );
}
