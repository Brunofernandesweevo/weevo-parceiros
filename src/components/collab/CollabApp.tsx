"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { criarClienteSimulado, recomecarSimulacao } from "@/lib/collab-simulacao";
import { ETAPA, ETAPAS, MOTIVACOES, ORDEM, alertas, progresso, rotuloD, type EtapaId, type Mensagem, type Parceiro } from "@/lib/collab";
import Logo from "./Logo";
import PainelParceiro from "./PainelParceiro";
import Sugestoes from "./Sugestoes";
import MensagensPadrao from "./MensagensPadrao";

// Colunas do funil: as etapas do POP e, no fim, quem pediu para colocar para depois.
const COLUNAS: EtapaId[] = [...ORDEM, "depois"];

type Aba = "funil" | "sugestoes" | "mensagens" | "todos";
const CHAVE_ABA = "weevo-collab-aba";

export type Acoes = {
  salvar: (id: string, patch: Partial<Parceiro>) => Promise<boolean>;
  criar: (dados: Partial<Parceiro>) => Promise<Parceiro | null>;
  avisar: (t: string) => void;
};

const fmtData = (iso: string | null) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");

export default function CollabApp({ email, simulacao = false }: { email: string; simulacao?: boolean }) {
  const sb = useMemo(() => (simulacao ? criarClienteSimulado() : criarClienteNavegador()), [simulacao]);
  const [aba, setAba] = useState<Aba>("funil");
  const [parceiros, setParceiros] = useState<Parceiro[]>([]);
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [quem, setQuem] = useState("");
  const [novo, setNovo] = useState(false);
  const [aviso, setAviso] = useState("");
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<EtapaId | null>(null);

  useEffect(() => {
    try {
      const a = localStorage.getItem(CHAVE_ABA) as Aba | null;
      if (a && ["funil", "sugestoes", "mensagens", "todos"].includes(a)) setAba(a);
    } catch {}
  }, []);
  const trocarAba = (a: Aba) => {
    setAba(a);
    try { localStorage.setItem(CHAVE_ABA, a); } catch {}
  };

  const avisar = useCallback((t: string) => {
    setAviso(t);
    setTimeout(() => setAviso(""), 2600);
  }, []);

  const carregar = useCallback(async () => {
    const [p, m] = await Promise.all([
      sb.from("collab_parceiros").select("*").order("atualizado_em", { ascending: false }),
      sb.from("collab_mensagens").select("*").order("ordem"),
    ]);
    const e = p.error || m.error;
    if (e) {
      setErro(/collab_|does not exist|schema cache/i.test(e.message)
        ? "Falta aplicar a migração 0026 no Supabase (arquivo 10_migracao_0026.sql na pasta colar-no-supabase)."
        : e.message);
    } else {
      setErro("");
      setParceiros((p.data || []) as Parceiro[]);
      setMensagens((m.data || []) as Mensagem[]);
    }
    setCarregando(false);
  }, [sb]);

  useEffect(() => { carregar(); }, [carregar]);

  const acoes: Acoes = {
    avisar,
    salvar: async (id, patch) => {
      const { data, error } = await sb.from("collab_parceiros").update(patch).eq("id", id).select().single();
      if (error) { avisar("Não salvou: " + error.message); return false; }
      setParceiros((l) => l.map((x) => (x.id === id ? (data as Parceiro) : x)));
      return true;
    },
    criar: async (dados) => {
      const { data, error } = await sb.from("collab_parceiros").insert(dados).select().single();
      if (error) { avisar("Não salvou: " + error.message); return null; }
      setParceiros((l) => [data as Parceiro, ...l]);
      return data as Parceiro;
    },
  };

  // Arrastar o card para outra coluna muda a etapa, como clicar na etapa no painel do parceiro.
  const soltar = async (etapa: EtapaId) => {
    const p = parceiros.find((x) => x.id === arrastando);
    setArrastando(null);
    setSobre(null);
    if (!p || p.etapa === etapa) return;
    if (await acoes.salvar(p.id, { etapa })) avisar(`${p.nome} → ${ETAPA[etapa].nome}`);
  };

  const quemAborda = useMemo(() => [...new Set(parceiros.map((p) => p.quem_aborda).filter(Boolean))].sort(), [parceiros]);
  const filtrados = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return parceiros.filter((p) => (!quem || p.quem_aborda === quem) &&
      (!t || `${p.nome} ${p.empresa} ${p.segmento} ${p.whatsapp}`.toLowerCase().includes(t)));
  }, [parceiros, busca, quem]);

  const porEtapa = useMemo(() => {
    const m = new Map<EtapaId, Parceiro[]>();
    for (const e of ETAPAS) m.set(e.id, []);
    for (const p of filtrados) m.get(p.etapa)?.push(p);
    for (const l of m.values()) l.sort((a, b) => alertas(b).length - alertas(a).length || (a.data_collab || "9").localeCompare(b.data_collab || "9"));
    return m;
  }, [filtrados]);

  const ativos = parceiros.filter((p) => p.etapa !== "descartado");
  // Collab agendado = acordo fechado em diante (inclui os já realizados).
  const agendados = ativos.filter((p) => ORDEM.indexOf(p.etapa) >= ORDEM.indexOf("acordo"));
  const comAlerta = ativos.filter((p) => alertas(p).length > 0);
  const atual = parceiros.find((p) => p.id === aberto) || null;

  return (
    <div className="wv">
      <header className="wv-top">
        <div className="wv-top-in">
          <div className="wv-linha1">
            <div className="wv-marca">
              <Logo />
              <span className="sep" aria-hidden />
              <span className="tit"><b>Parceiros</b> · Workshop em Collab</span>
            </div>
            <div className="wv-acoes">
              <a className="wv-btn-antigo" href="/parceiros" title="Abre o CRM de Parceiros como era antes">Ver sistema antigo</a>
            </div>
          </div>
          <nav className="wv-abas" role="tablist">
            {([["funil", "Funil", ativos.length], ["sugestoes", "Sugestões", null], ["mensagens", "Mensagens padrão", mensagens.length], ["todos", "Todos os parceiros", parceiros.length]] as const).map(([id, nome, n]) => (
              <button key={id} role="tab" className="wv-aba" aria-selected={aba === id} onClick={() => trocarAba(id)}>
                {nome}{n !== null && <span className="n">{n}</span>}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="wv-main">
        {simulacao && (
          <div className="wv-al atencao" role="status" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
            <span><span aria-hidden>◐</span> <b>Modo simulação:</b> parceiros inventados, nada vai para o Supabase. O que você mexer fica guardado só neste navegador.</span>
            <button className="wv-b s" onClick={() => { recomecarSimulacao(); carregar(); avisar("Simulação recomeçada"); }}>Recomeçar simulação</button>
          </div>
        )}
        {erro && <div className="wv-al risco" role="alert"><span aria-hidden>⚠</span><span><b>Risco:</b> {erro} Enquanto isso, dá para ver e testar as telas na <a href="/collab/simulacao">simulação</a>.</span></div>}
        {carregando && <p className="wv-mut">Carregando…</p>}

        {!carregando && !erro && aba === "funil" && (
          <>
            <div className="wv-cabeca">
              <div>
                <h1>De parceiro descoberto ao <em>pós-workshop</em></h1>
                <p>As etapas seguem o POP-COL-001. Clique no card para ver o passo a passo, a mensagem padrão e os links da etapa.</p>
              </div>
              <div className="wv-ferr">
                <input type="search" placeholder="Buscar nome, empresa…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
                <select value={quem} onChange={(e) => setQuem(e.target.value)} aria-label="Quem aborda">
                  <option value="">Todos que abordam</option>
                  {quemAborda.map((q) => <option key={q}>{q}</option>)}
                </select>
                <button className="wv-b p" onClick={() => setNovo(true)}>+ Parceiro a abordar</button>
              </div>
            </div>

            <div className="wv-kpis">
              <div className="wv-kpi"><div className="v">{agendados.length} de 3</div><div className="r">collabs realizados ou agendados (meta até 23/12/2026)</div></div>
              <div className="wv-kpi"><div className="v">{porEtapa.get("a_abordar")?.length || 0}</div><div className="r">parceiros a abordar</div></div>
              <div className="wv-kpi"><div className="v">{porEtapa.get("abordado")?.length || 0}</div><div className="r">aguardando resposta</div></div>
              <div className="wv-kpi"><div className="v">{comAlerta.length}</div><div className="r">com alerta do POP</div></div>
            </div>

            <div className="wv-funil">
              {COLUNAS.map((id, i) => {
                const lista = porEtapa.get(id) || [];
                const fora = !ORDEM.includes(id);
                return (
                  <section key={id} className={`wv-col${fora ? " fora" : ""}${sobre === id ? " sobre" : ""}`} aria-label={ETAPA[id].nome}
                    onDragOver={(e) => { if (!arrastando) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (sobre !== id) setSobre(id); }}
                    onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre((s) => (s === id ? null : s)); }}
                    onDrop={(e) => { e.preventDefault(); soltar(id); }}>
                    <div className="wv-col-h">
                      {!fora && <span className="num">{String(i + 1).padStart(2, "0")}</span>}
                      <h3>{ETAPA[id].nome}</h3>
                      <span className="q">{lista.length}</span>
                    </div>
                    {lista.length === 0 && <div className="vazio">{id === "a_abordar" ? "Ninguém aqui. Escolha alguém nas Sugestões." : id === "depois" ? "Arraste para cá quem pediu para falar mais tarde." : "Vazio"}</div>}
                    {lista.map((p) => (
                      <Card key={p.id} p={p} onClick={() => setAberto(p.id)} arrastando={arrastando === p.id}
                        onDragStart={() => setArrastando(p.id)} onDragEnd={() => { setArrastando(null); setSobre(null); }} />
                    ))}
                  </section>
                );
              })}
            </div>
            {(porEtapa.get("descartado")?.length || 0) > 0 && (
              <p className="wv-descartados">
                Não seguiram: {porEtapa.get("descartado")!.map((p, i) => (
                  <span key={p.id}>{i > 0 && ", "}<a href="#" onClick={(e) => { e.preventDefault(); setAberto(p.id); }}>{p.nome}</a></span>
                ))}
              </p>
            )}
          </>
        )}

        {!carregando && !erro && aba === "sugestoes" && (
          <Sugestoes sb={sb} parceiros={parceiros} acoes={acoes} abrir={(id) => setAberto(id)} />
        )}

        {!carregando && !erro && aba === "mensagens" && (
          <MensagensPadrao sb={sb} mensagens={mensagens} setMensagens={setMensagens} avisar={avisar} />
        )}

        {!carregando && !erro && aba === "todos" && (
          <>
            <div className="wv-cabeca">
              <div><h1>Todos os <em>parceiros</em></h1><p>O antigo Registro de abordagens, com a etapa de cada um.</p></div>
              <div className="wv-ferr">
                <input type="search" placeholder="Buscar…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
                <button className="wv-b p" onClick={() => setNovo(true)}>+ Parceiro a abordar</button>
              </div>
            </div>
            <div className="wv-tab-wrap">
              <table className="wv-tab">
                <thead><tr><th>Nome</th><th>Empresa</th><th>Etapa</th><th>Quem aborda</th><th>Forma de abordagem</th><th>Abordado em</th><th>Resposta</th><th>Data da collab</th><th>Observação</th></tr></thead>
                <tbody>
                  {filtrados.map((p) => (
                    <tr key={p.id} onClick={() => setAberto(p.id)} style={{ cursor: "pointer" }}>
                      <td><b>{p.nome}</b><div className="wv-mut">{p.whatsapp}</div></td>
                      <td>{p.empresa}</td>
                      <td>{ETAPA[p.etapa]?.nome}</td>
                      <td>{p.quem_aborda}</td>
                      <td>{p.forma_abordagem}</td>
                      <td>{fmtData(p.abordado_em)}</td>
                      <td>{p.resposta}</td>
                      <td>{fmtData(p.data_collab)}</td>
                      <td className="wv-mut">{p.observacao}</td>
                    </tr>
                  ))}
                  {filtrados.length === 0 && <tr><td colSpan={9} className="wv-mut">Nenhum parceiro ainda.</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>

      {atual && <PainelParceiro key={atual.id} p={atual} mensagens={mensagens} acoes={acoes} sb={sb} email={email} fechar={() => setAberto(null)} />}
      {novo && <NovoParceiro acoes={acoes} fechar={() => setNovo(false)} abrir={(id) => { setNovo(false); setAberto(id); }} />}
      {aviso && <div className="wv-aviso" role="status">{aviso}</div>}
    </div>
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
      onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.id); onDragStart(); }}
      onDragEnd={onDragEnd}>
      <span className="nm">{p.nome}</span>
      {p.empresa && <span className="em">{p.empresa}</span>}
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

function NovoParceiro({ acoes, fechar, abrir }: { acoes: Acoes; fechar: () => void; abrir: (id: string) => void }) {
  const [f, setF] = useState({ nome: "", empresa: "", whatsapp: "", segmento: "", motivacao: "A descobrir", quem_aborda: "Bruno" });
  const [salvando, setSalvando] = useState(false);
  const campo = (k: keyof typeof f) => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value }) });
  return (
    <div className="wv-modal" onClick={fechar}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Novo parceiro a abordar">
        <h2>Novo parceiro a abordar</h2>
        <div className="wv-form">
          <label className="larga">Nome<input autoFocus {...campo("nome")} /></label>
          <label>Empresa<input {...campo("empresa")} /></label>
          <label>WhatsApp<input {...campo("whatsapp")} inputMode="tel" /></label>
          <label>Segmento<input {...campo("segmento")} /></label>
          <label>Motivação<select {...campo("motivacao")}>{MOTIVACOES.map((m) => <option key={m}>{m}</option>)}</select></label>
          <label>Quem aborda<input {...campo("quem_aborda")} /></label>
        </div>
        <div className="wv-linha">
          <button className="wv-b p" disabled={!f.nome.trim() || salvando} onClick={async () => {
            setSalvando(true);
            const p = await acoes.criar({ ...f, nome: f.nome.trim(), origem: "sistema" });
            setSalvando(false);
            if (p) abrir(p.id);
          }}>Adicionar</button>
          <button className="wv-b" onClick={fechar}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
