"use client";

import { useMemo, useState, type ReactNode } from "react";
import { hojeISO, type Meta, type Parceiro } from "@/lib/collab";
import {
  STATUS, aAbordarDoGantt, diasEntre, ehDiaUtil, fechadosDoGantt, fmtDia, fmtDiaCurto, nomeDaColuna, numeroDaColuna, piorStatus,
  somarDias, type Status,
} from "@/lib/collab-prazos";

// Aba Gantt: prazos do POP numa linha do tempo. Dois gráficos: "Fechados" (colunas 04 a 09) e "A abordar" (01 a 03).
// Datas e status vêm de src/lib/collab-prazos.ts (com testes). Aqui só desenha.

const LARGURA_DIA = 26; // px por dia
const SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

// Ícones em SVG (sem emoji), um por status.
export function IconeStatus({ s, tam = 14 }: { s: Status; tam?: number }) {
  const comum = { width: tam, height: tam, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (s === "concluida") return <svg {...comum}><path d="M3 8.5l3.2 3L13 4.5" /></svg>;
  if (s === "em_dia") return <svg {...comum}><circle cx="8" cy="8" r="6" /><path d="M8 4.8V8l2.2 1.6" /></svg>;
  if (s === "vence") return <svg {...comum}><path d="M8 2l6.5 11.5h-13z" /><path d="M8 6.5v3.2M8 11.6v.1" /></svg>;
  if (s === "atrasada") return <svg {...comum}><path d="M5.2 1.8h5.6l4 4v4.4l-4 4H5.2l-4-4V5.8z" /><path d="M8 4.8v4M8 11.2v.1" /></svg>;
  return <svg {...comum}><circle cx="8" cy="8" r="6" /><path d="M5 8h6" /></svg>;
}
const Selo = ({ s, texto }: { s: Status; texto?: string }) => (
  <span className={`wv-st ${STATUS[s].cor}`}><IconeStatus s={s} tam={12} />{texto || STATUS[s].rotulo}</span>
);

function Legenda({ extra }: { extra?: ReactNode }) {
  const lista: Status[] = ["concluida", "em_dia", "vence", "atrasada", "sem_registro"];
  return (
    <div className="wv-gt-legenda">
      {lista.map((s) => <Selo key={s} s={s} texto={s === "sem_registro" ? "Sem registro ou sem data" : undefined} />)}
      {extra}
    </div>
  );
}

// Linha do tempo: cabeçalho de dias, fins de semana em tom claro, linha de hoje (e de meta), linhas com rótulo fixo à esquerda.
type Linha = { chave: string; rotulo: ReactNode; conteudo: ReactNode; classe?: string; onClick?: () => void };
function LinhaDoTempo({ inicio, fim, linhas, marcas }: { inicio: string; fim: string; linhas: Linha[]; marcas: { dia: string; texto: string; classe: string }[] }) {
  const dias = useMemo(() => Array.from({ length: diasEntre(inicio, fim) + 1 }, (_, i) => somarDias(inicio, i)), [inicio, fim]);
  const largura = dias.length * LARGURA_DIA;
  const x = (iso: string) => diasEntre(inicio, iso) * LARGURA_DIA;
  return (
    <div className="wv-gt-rolagem">
      <div className="wv-gt-grade" style={{ width: `calc(var(--gt-rotulo) + ${largura}px)` }}>
        <div className="wv-gt-linha wv-gt-cab">
          <div className="wv-gt-rot">Prazos do POP</div>
          <div className="wv-gt-trilho" style={{ width: largura }}>
            {dias.map((d) => {
              const dt = new Date(d + "T12:00:00Z");
              const fds = dt.getUTCDay() === 0 || dt.getUTCDay() === 6;
              return (
                <div key={d} className={`wv-gt-dia${fds ? " fds" : ""}${!ehDiaUtil(d) && !fds ? " feriado" : ""}`} style={{ left: x(d), width: LARGURA_DIA }} title={fmtDia(d)}>
                  {(d.endsWith("-01") || d === inicio) && <span className="mes">{MESES[dt.getUTCMonth()]}</span>}
                  <span className="num">{d.slice(8)}</span>
                  <span className="sem">{SEMANA[dt.getUTCDay()]}</span>
                </div>
              );
            })}
          </div>
        </div>
        <div className="wv-gt-corpo">
          {/* Fundo: fins de semana e feriados em tom claro; linhas verticais de hoje e da meta. */}
          <div className="wv-gt-fundo" style={{ width: largura }} aria-hidden>
            {dias.filter((d) => !ehDiaUtil(d)).map((d) => <div key={d} className="fds" style={{ left: x(d), width: LARGURA_DIA }} />)}
            {marcas.filter((m) => m.dia >= inicio && m.dia <= fim).map((m) => (
              <div key={m.classe} className={`marca ${m.classe}`} style={{ left: x(m.dia) + LARGURA_DIA / 2 }}><span>{m.texto}</span></div>
            ))}
          </div>
          {linhas.map((l) => (
            <div key={l.chave} className={`wv-gt-linha ${l.classe || ""}`}>
              <div className="wv-gt-rot" onClick={l.onClick} role={l.onClick ? "button" : undefined} tabIndex={l.onClick ? 0 : undefined}
                onKeyDown={(e) => { if (l.onClick && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); l.onClick(); } }}>{l.rotulo}</div>
              <div className="wv-gt-trilho" style={{ width: largura }} onClick={l.onClick}>{l.conteudo}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Barra entre duas datas (marcador de 1 dia quando de = ate). Texto e ícone dentro; o título repete tudo.
// Começa antes da janela: a barra é cortada na borda esquerda (o título mostra as datas reais).
function Barra({ inicio, de, ate, s, texto, classe = "", faixa }: { inicio: string; de: string; ate: string; s: Status; texto: string; classe?: string; faixa?: number }) {
  const a = de <= ate ? de : ate, b = de <= ate ? ate : de;
  if (b < inicio) return null;
  const a2 = a < inicio ? inicio : a;
  const left = diasEntre(inicio, a2) * LARGURA_DIA;
  const width = (diasEntre(a2, b) + 1) * LARGURA_DIA;
  const curta = width < 90;
  return (
    <div className={`wv-gt-barra ${STATUS[s].cor}${a === b ? " marcador" : ""} ${classe}`} style={{ left, width, ...(faixa !== undefined ? { top: 8 + faixa * 28 } : {}) }}
      title={`${texto}: ${STATUS[s].rotulo}${a === b ? ` · ${fmtDia(a)}` : ` · ${fmtDia(a)} a ${fmtDia(b)}`}`}>
      <IconeStatus s={s} tam={12} />{!curta && <span>{texto}</span>}
    </div>
  );
}

export default function Gantt({ parceiros, meta, abrir }: { parceiros: Parceiro[]; meta: Meta; abrir: (id: string) => void }) {
  const [vista, setVista] = useState<"fechados" | "abordar">("fechados");
  const hoje = hojeISO();
  const fechados = useMemo(() => fechadosDoGantt(parceiros, hoje), [parceiros, hoje]);
  const aAbordar = useMemo(() => aAbordarDoGantt(parceiros, hoje), [parceiros, hoje]);
  return (
    <>
      <div className="wv-cabeca">
        <div>
          <h1>Prazos em <em>linha do tempo</em></h1>
          <p>Cada prazo é calculado pelo POP a partir da data do workshop (D0) e da data do acordo. D-n e D+n contam dias corridos; dias úteis são de segunda a sexta, sem feriados.</p>
        </div>
      </div>
      <div className="wv-subabas" role="tablist" aria-label="Gráfico">
        <button role="tab" aria-selected={vista === "fechados"} onClick={() => setVista("fechados")}>Fechados <span className="n">{fechados.length}</span></button>
        <button role="tab" aria-selected={vista === "abordar"} onClick={() => setVista("abordar")}>A abordar <span className="n">{aAbordar.length}</span></button>
      </div>
      {vista === "fechados" ? <Fechados lista={fechados} hoje={hoje} abrir={abrir} /> : <AAbordar lista={aAbordar} hoje={hoje} meta={meta} abrir={abrir} />}
    </>
  );
}

function Fechados({ lista, hoje, abrir }: { lista: ReturnType<typeof fechadosDoGantt>; hoje: string; abrir: (id: string) => void }) {
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const alternar = (id: string) => setAbertos((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  // Janela: de 7 dias antes de hoje até a última data relevante.
  const inicio = somarDias(hoje, -7);
  const datas = lista.flatMap((f) => f.grupos.flatMap((g) => [g.ate, ...g.atividades.map((a) => a.prazo)])).filter((d): d is string => !!d);
  const fim = [somarDias(hoje, 21), ...datas].sort().at(-1)!;
  if (lista.length === 0) return <><Legenda /><p className="wv-mut">Nenhum collab das colunas 04 a 09 com atividade pendente.</p></>;

  const linhas: Linha[] = [];
  for (const f of lista) {
    const aberto = abertos.has(f.p.id);
    const todas = f.grupos.flatMap((g) => g.atividades);
    const pior = f.d0 ? piorStatus(todas.map((a) => a.status).filter((s) => s !== "sem_registro")) : "sem_data";
    linhas.push({
      chave: f.p.id, classe: `collab${aberto ? " aberto" : ""}`, onClick: () => alternar(f.p.id),
      rotulo: (
        <div className="wv-gt-nome">
          <span className="seta" aria-hidden>{aberto ? "▾" : "▸"}</span>
          <div>
            <b>{f.p.nome}</b>{f.p.empresa && <span className="wv-mut"> · {f.p.empresa}</span>}
            <div className="wv-gt-info">
              <span className="wv-tag">{numeroDaColuna(f.p.etapa)} {nomeDaColuna(f.p.etapa)}</span>
              {f.d0 ? <span className="wv-tag t">D0 {fmtDia(f.d0)}</span> : <Selo s="sem_data" />}
              {f.d0 && <Selo s={pior} />}
              {!f.acordo && <span className="wv-tag">acordo sem registro</span>}
            </div>
            {f.menosDe15 && <div className="wv-al atencao"><IconeStatus s="vence" tam={12} />D0 a menos de 15 dias do acordo: o POP pede pelo menos 15.</div>}
            {f.sobreposicao && <div className="wv-al atencao"><IconeStatus s="vence" tam={12} />Prazos se sobrepõem: kit ({fmtDia(f.sobreposicao.ate)}) depois do D-10 ({fmtDia(f.sobreposicao.de)}).</div>}
            {f.alertas.length > 0 && <div className="wv-al risco"><IconeStatus s="atrasada" tam={12} />Funil: {f.alertas.join(" · ")}</div>}
          </div>
        </div>
      ),
      conteudo: !f.d0 ? <div className="wv-gt-semdata">sem data: o D0 não foi registrado no card</div> : (
        <>
          {f.grupos.filter((g) => g.de && g.ate).map((g) => (
            <Barra key={g.id} inicio={inicio} de={g.de!} ate={g.ate!} s={g.status} texto={g.nome} />
          ))}
          {f.sobreposicao && (
            <div className="wv-gt-sobre" title="Prazos se sobrepõem" style={{ left: diasEntre(inicio, f.sobreposicao.de) * LARGURA_DIA, width: (diasEntre(f.sobreposicao.de, f.sobreposicao.ate) + 1) * LARGURA_DIA }}>
              <span>prazos se sobrepõem</span>
            </div>
          )}
        </>
      ),
    });
    if (aberto) {
      linhas.push({
        chave: f.p.id + ":abrir", classe: "sub",
        rotulo: <button type="button" className="wv-b s" onClick={() => abrir(f.p.id)}>Abrir o card de {f.p.nome.split(" ")[0]}</button>,
        conteudo: null,
      });
      for (const g of f.grupos) {
        for (const a of g.atividades) {
          linhas.push({
            chave: f.p.id + ":" + a.id, classe: "sub",
            rotulo: (
              <div className="wv-gt-ativ">
                <span>{a.nome}{a.condicao && <span className="wv-mut"> ({a.condicao})</span>}</span>
                <span className="wv-gt-info">
                  <Selo s={a.status} />
                  <span className="wv-mut">{a.prazo ? `${a.rotulo} · ${fmtDia(a.prazo)}` : a.rotulo}{a.feitaEm ? ` · feita em ${fmtDia(a.feitaEm)}` : ""}</span>
                </span>
              </div>
            ),
            conteudo: a.prazo ? <Barra inicio={inicio} de={a.prazo} ate={a.prazo} s={a.status} texto={a.nome} /> : <div className="wv-gt-semdata">{a.rotulo}</div>,
          });
        }
      }
    }
  }
  return (
    <>
      <Legenda extra={<span className="wv-st sobre">prazos se sobrepõem</span>} />
      <p className="wv-mut">Clique no collab para ver cada atividade com o seu prazo. Uma atividade só aparece como concluída quando o passo de mesmo nome está marcado no card; sem passo no card, fica cinza (sem registro).</p>
      <LinhaDoTempo inicio={inicio} fim={fim} linhas={linhas} marcas={[{ dia: hoje, texto: "hoje", classe: "gt-hoje" }]} />
    </>
  );
}

function AAbordar({ lista, hoje, meta, abrir }: { lista: ReturnType<typeof aAbordarDoGantt>; hoje: string; meta: Meta; abrir: (id: string) => void }) {
  if (lista.length === 0) return <><Legenda /><p className="wv-mut">Ninguém nas colunas 01 a 03.</p></>;
  const datas = lista.flatMap((a) => a.barras.flatMap((b) => [b.de, b.ate, b.prazo])).filter((d): d is string => !!d);
  const inicio = [somarDias(hoje, -7), ...datas.filter((d) => d >= somarDias(hoje, -45))].sort()[0];
  const fim = [somarDias(meta.ate, 3), somarDias(hoje, 14), ...datas].sort().at(-1)!;
  const linhas: Linha[] = lista.map(({ p, barras, alertas }) => ({
    chave: p.id,
    rotulo: (
      <div className="wv-gt-nome">
        <div>
          <button type="button" className="wv-gt-link" onClick={() => abrir(p.id)} title="Abrir o card"><b>{p.nome}</b></button>
          {p.empresa && <span className="wv-mut"> · {p.empresa}</span>}
          <div className="wv-gt-info">
            <span className="wv-tag">{numeroDaColuna(p.etapa)} {nomeDaColuna(p.etapa)}</span>
          </div>
          {/* Uma linha por barra, na mesma ordem das faixas do gráfico: nome, status escrito e prazo. */}
          <ul className="wv-gt-barras">
            {barras.map((b) => (
              <li key={b.id}>
                <span>{b.nome}</span> <Selo s={b.status} />
                {b.prazo && <span className="wv-mut"> prazo {fmtDia(b.prazo)}</span>}
                {b.nota && b.nota !== STATUS[b.status].rotulo.toLowerCase() && <span className="wv-mut"> ({b.nota})</span>}
              </li>
            ))}
          </ul>
          {alertas.length > 0 && <div className="wv-al risco"><IconeStatus s="atrasada" tam={12} />Funil: {alertas.join(" · ")}</div>}
        </div>
      </div>
    ),
    conteudo: (
      <>
        {/* Cada barra na sua faixa (1ª mensagem, resposta, reunião), para não ficarem uma sobre a outra. */}
        {barras.map((b, i) => {
          // Atrasada: a barra continua até hoje, para mostrar o atraso.
          const ate = b.status === "atrasada" ? hoje : b.ate || b.de;
          const de = b.de || b.ate;
          if (!de || !ate) return <div key={b.id} className="wv-gt-semdata faixa" style={{ top: 8 + i * 28 }}>{b.nota || `${b.nome}: sem registro`}</div>;
          const texto = b.id === "resposta" ? "Aguardando resposta · sem regra definida" : `${b.nome}${b.prazo ? ` · prazo ${fmtDiaCurto(b.prazo)}` : ""}`;
          return <Barra key={b.id} inicio={inicio} de={de} ate={ate} s={b.status} texto={texto} faixa={i} />;
        })}
      </>
    ),
  }));
  return (
    <>
      <Legenda extra={<Selo s="sem_regra" />} />
      <p className="wv-mut">A contagem de cada parceiro começa na 1ª mensagem (marcador verde). Depois: aguardando resposta (o POP não define prazo) e reunião de fechamento até a data fechada (7 dias a partir do sim do parceiro).</p>
      <LinhaDoTempo inicio={inicio} fim={fim} linhas={linhas}
        marcas={[{ dia: hoje, texto: "hoje", classe: "gt-hoje" }, { dia: meta.ate, texto: `meta ${fmtDiaCurto(meta.ate)}`, classe: "gt-meta" }]} />
      {lista.some(({ barras }) => barras.some((b) => b.status === "sem_registro")) && (
        <p className="wv-mut">Cinza com &quot;sem registro&quot;: o site não guarda essa data para o card. As datas do sim e do acordo passam a ser guardadas com a migração 0034.</p>
      )}
    </>
  );
}

