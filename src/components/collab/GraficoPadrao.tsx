"use client";

import { useEffect, useRef, useState } from "react";
import { rotuloMes } from "@/lib/collab";

// Gráfico de colunas por mês, uma coluna para cada série (internos e externos), lado a lado.
// Feito à mão em SVG (sem biblioteca): legenda em cima, valor escrito só no mês escolhido,
// passar o mouse (ou o dedo) num mês mostra os números, e "Ver em tabela" abre os mesmos dados.
export type SerieGrafico = { id: string; nome: string; classe: string };
export type PontoGrafico = { mes: string; valores: Record<string, number> };

const A = 200; // altura do desenho; a largura acompanha o cartão (assim a letra não encolhe)
const M = { esq: 34, dir: 8, cima: 18, baixo: 26 };
const BARRA = 18, VAO = 2, RAIO = 4;

const curto = (mes: string) => {
  const [a, m] = mes.split("-");
  return `${rotuloMes(mes).slice(0, 3)}${m === "01" ? `/${a.slice(2)}` : ""}`;
};

// Topo "redondo" de 4px na ponta e reto na base.
function coluna(x: number, y: number, w: number, h: number) {
  if (h <= 0) return "";
  const r = Math.min(RAIO, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

// Escala com números redondos: 0, 5, 10, 15, 20...
function escala(max: number) {
  if (max <= 4) return { topo: 4, passo: 1 };
  const bruto = max / 4;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 5, 10].map((k) => k * pot).find((p) => p >= bruto) || 10 * pot;
  return { topo: Math.ceil(max / passo) * passo, passo };
}

export default function GraficoPadrao({ titulo, subtitulo, series, pontos, destaque }: {
  titulo: string;
  subtitulo: string;
  series: SerieGrafico[];
  pontos: PontoGrafico[];
  destaque: string; // mês escolhido: o único com o número escrito na coluna
}) {
  const [foco, setFoco] = useState<number | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const [L, setL] = useState(560);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const medir = () => setL(Math.max(280, Math.round(el.clientWidth)));
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const max = Math.max(0, ...pontos.flatMap((p) => series.map((s) => p.valores[s.id] || 0)));
  const { topo, passo } = escala(max);
  const larg = L - M.esq - M.dir, alt = A - M.cima - M.baixo;
  const faixa = larg / pontos.length;
  const grupo = series.length * BARRA + (series.length - 1) * VAO;
  const y = (v: number) => M.cima + alt - (v / topo) * alt;
  const ticks = Array.from({ length: Math.round(topo / passo) + 1 }, (_, i) => i * passo);
  const p = foco == null ? null : pontos[foco];

  return (
    <figure className="wv-graf">
      <figcaption>
        <b>{titulo}</b>
        <span className="wv-mut">{subtitulo}</span>
      </figcaption>
      {series.length > 1 && (
        <ul className="wv-graf-leg" aria-label="Legenda">
          {series.map((s) => <li key={s.id}><i className={s.classe} aria-hidden />{s.nome}</li>)}
        </ul>
      )}
      <div className="wv-graf-area" ref={area} onMouseLeave={() => setFoco(null)}>
        <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={`${titulo}. ${pontos.map((pt) => `${rotuloMes(pt.mes)}: ${series.map((s) => `${s.nome} ${pt.valores[s.id] || 0}`).join(", ")}`).join(". ")}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.esq} x2={L - M.dir} y1={y(t)} y2={y(t)} className="grade" />
              <text x={M.esq - 6} y={y(t)} dy="0.32em" textAnchor="end" className="eixo">{t}</text>
            </g>
          ))}
          {pontos.map((pt, i) => {
            const x0 = M.esq + i * faixa + (faixa - grupo) / 2;
            return (
              <g key={pt.mes}>
                {foco === i && <rect x={M.esq + i * faixa + 2} y={M.cima} width={faixa - 4} height={alt} className="foco" rx={6} />}
                {series.map((s, k) => {
                  const v = pt.valores[s.id] || 0;
                  const x = x0 + k * (BARRA + VAO);
                  return (
                    <g key={s.id}>
                      <path d={coluna(x, y(v), BARRA, y(0) - y(v))} className={s.classe} />
                      {pt.mes === destaque && v > 0 && <text x={x + BARRA / 2} y={y(v) - 5} textAnchor="middle" className="valor">{v}</text>}
                    </g>
                  );
                })}
                <text x={M.esq + i * faixa + faixa / 2} y={A - 8} textAnchor="middle" className={pt.mes === destaque ? "eixo forte" : "eixo"}>{curto(pt.mes)}</text>
                <rect x={M.esq + i * faixa} y={0} width={faixa} height={A} fill="transparent"
                  onMouseEnter={() => setFoco(i)} onClick={() => setFoco(foco === i ? null : i)} />
              </g>
            );
          })}
          <line x1={M.esq} x2={L - M.dir} y1={y(0)} y2={y(0)} className="base" />
        </svg>
        {p && foco != null && (
          <div className="wv-graf-dica" role="status"
            style={{ left: `${((M.esq + foco * faixa + faixa / 2) / L) * 100}%`, ...(foco >= pontos.length - 2 ? { transform: "translateX(-100%)" } : foco < 1 ? { transform: "none" } : {}) }}>
            <b>{rotuloMes(p.mes).replace(/^./, (c) => c.toUpperCase())}</b>
            {series.map((s) => <div key={s.id}><i className={s.classe} aria-hidden />{s.nome}<span>{p.valores[s.id] || 0}</span></div>)}
          </div>
        )}
      </div>
      <details className="wv-graf-tab">
        <summary>Ver em tabela</summary>
        <table className="wv-tab">
          <thead><tr><th>Mês</th>{series.map((s) => <th key={s.id}>{s.nome}</th>)}</tr></thead>
          <tbody>
            {pontos.map((pt) => (
              <tr key={pt.mes}><td>{rotuloMes(pt.mes)}</td>{series.map((s) => <td key={s.id}>{pt.valores[s.id] || 0}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
