"use client";

import { useEffect, useRef, useState } from "react";
import { ETAPA, ORDEM, alertas, inscritosNoCard, progresso, rotuloD, type EtapaId, type Parceiro } from "@/lib/collab";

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

export default function Funil({ porEtapa, abrir, mover, salvarObs, repetir, repetidos, suspeitos }: {
  porEtapa: Map<EtapaId, Parceiro[]>;
  abrir: (id: string) => void;
  mover: (id: string, etapa: EtapaId) => void;
  salvarObs: (id: string, observacao: string) => Promise<boolean>;
  repetir: (p: Parceiro) => Promise<void>;
  repetidos: Map<string, Parceiro>; // card concluído → card da repetição
  suspeitos: Map<string, { p: Parceiro; motivo: string }[]>; // possível mesma pessoa em outro card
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
                <Card key={p.id} p={p} onClick={() => abrir(p.id)} arrastando={card?.id === p.id} salvarObs={(t) => salvarObs(p.id, t)}
                  repetir={() => repetir(p)} repeticao={repetidos.get(p.id) || null} abrirRepeticao={(id) => abrir(id)}
                  suspeito={(suspeitos.get(p.id) || []).map((x) => x.p.nome)}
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

function Card({ p, onClick, arrastando, onDragStart, onDragEnd, salvarObs, repetir, repeticao, abrirRepeticao, suspeito }: {
  p: Parceiro; onClick: () => void; arrastando: boolean; onDragStart: () => void; onDragEnd: () => void;
  salvarObs: (observacao: string) => Promise<boolean>;
  repetir: () => Promise<void>; repeticao: Parceiro | null; abrirRepeticao: (id: string) => void; suspeito: string[];
}) {
  const [repetindo, setRepetindo] = useState(false);
  const rodada = p.rodada || 1;
  const al = alertas(p);
  const pr = progresso(p);
  const ins = inscritosNoCard(p);
  const [editando, setEditando] = useState(false);
  return (
    <div className={`wv-card${rodada > 1 ? " repeticao" : ""}${arrastando ? " arrastando" : ""}${editando ? " editando" : ""}`} role="button" tabIndex={0}
      onClick={() => { if (!editando) onClick(); }}
      onKeyDown={(e) => { if (!editando && (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); onClick(); } }}
      draggable={!editando} title={editando ? undefined : "Clique para abrir ou arraste para outra coluna"}
      onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.id); onDragStart(); }}
      onDragEnd={onDragEnd}>
      <span className="nm">{p.nome}{rodada > 1 && <span className="wv-tag rodada">{rodada}ª collab</span>}</span>
      {p.empresa && <span className="em">{p.empresa}</span>}
      {suspeito.length > 0 && (
        <span className="wv-al atencao" title={`Também em: ${suspeito.join(", ")}`}><span aria-hidden>◐</span>Possível repetido: {suspeito.join(", ")}</span>
      )}
      <Observacao texto={p.observacao || ""} editando={editando} setEditando={setEditando} salvar={salvarObs} />
      {al.map((a) => (
        <span key={a.texto} className={`wv-al ${a.nivel}`}><span aria-hidden>{a.nivel === "risco" ? "⚠" : "◐"}</span>{a.nivel === "risco" ? "Risco" : "Atenção"}: {a.texto}</span>
      ))}
      <span className="rod">
        {ins && <span className={`wv-tag${(p.inscritos ?? 0) >= 15 ? " t" : ""}`} title="Inscritos / vagas da turma">{ins} inscritos</span>}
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
      {p.etapa === "concluido" && (repeticao ? (
        <button type="button" className="wv-repetida" onClick={(e) => { e.stopPropagation(); abrirRepeticao(repeticao.id); }}>
          ↻ {repeticao.rodada || rodada + 1}ª collab em andamento
        </button>
      ) : (
        <button type="button" className="wv-b s p wv-repetir" disabled={repetindo}
          onClick={async (e) => { e.stopPropagation(); setRepetindo(true); await repetir(); setRepetindo(false); }}>
          {repetindo ? "Criando…" : "↻ Repetir"}
        </button>
      ))}
    </div>
  );
}

// Observação editável direto no card: clique no texto (ou em "+ Observação"), escreva e saia do campo para salvar.
// Esc desfaz; Ctrl+Enter salva.
function Observacao({ texto, editando, setEditando, salvar }: {
  texto: string; editando: boolean; setEditando: (v: boolean) => void; salvar: (t: string) => Promise<boolean>;
}) {
  const [valor, setValor] = useState(texto);
  const [salvando, setSalvando] = useState(false);
  const cancelado = useRef(false); // Esc: o blur que vem junto não pode salvar
  const parar = (e: React.SyntheticEvent) => e.stopPropagation();
  const abrir = (e: React.SyntheticEvent) => { e.stopPropagation(); cancelado.current = false; setValor(texto); setEditando(true); };
  const concluir = async () => {
    if (cancelado.current) return;
    const novo = valor.trim();
    if (novo === texto.trim()) { setEditando(false); return; }
    setSalvando(true);
    const ok = await salvar(novo);
    setSalvando(false);
    if (ok) setEditando(false);
  };

  if (editando) {
    return (
      <span className="obs-edit" onClick={parar} onMouseDown={parar}>
        <textarea autoFocus rows={3} value={valor} disabled={salvando} aria-label="Observação" placeholder="Escreva a observação"
          onChange={(e) => setValor(e.target.value)} onBlur={concluir}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") { cancelado.current = true; setValor(texto); setEditando(false); }
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); concluir(); }
          }} />
        <span className="dica">{salvando ? "Salvando…" : "Sai do campo para salvar · Esc desfaz"}</span>
      </span>
    );
  }
  return texto.trim()
    ? <span className="obs" role="button" tabIndex={0} title="Clique para editar a observação" onClick={abrir}
        onKeyDown={(e) => { if (e.key === "Enter") abrir(e); }}>{texto}</span>
    : <span className="obs-nova" role="button" tabIndex={0} onClick={abrir} onKeyDown={(e) => { if (e.key === "Enter") abrir(e); }}>+ Observação</span>;
}
