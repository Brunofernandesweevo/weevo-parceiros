"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { criarClienteSimulado, recomecarSimulacao } from "@/lib/collab-simulacao";
import { DONO, ETAPA, faltaNoAcordo, textoFaltaNoAcordo, META_PADRAO, MOTIVACOES, ORDEM, agruparPorEtapa, ativosDoFunil, comAlertaDoFunil, dadosDaRepeticao, lerMeta, possiveisRepetidos, type EtapaId, type Mensagem, type Meta, type Parceiro, type TipoPadrao } from "@/lib/collab";
import Rotina from "./Rotina";
import Gantt from "./Gantt";
import Logo from "./Logo";
import PainelParceiro from "./PainelParceiro";
import Sugestoes from "./Sugestoes";
import MensagensPadrao from "./MensagensPadrao";
import Funil from "./Funil";
import MetaKpi from "./MetaKpi";
import ParceirosPadrao, { type NovoPadrao } from "./ParceirosPadrao";

type Aba = "funil" | "sugestoes" | "mensagens" | "todos" | "calendario" | "rotina" | "gantt";
const ABAS: Aba[] = ["funil", "sugestoes", "mensagens", "todos", "calendario", "rotina", "gantt"];
const CHAVE_ABA = "weevo-collab-aba";

export type Acoes = {
  salvar: (id: string, patch: Partial<Parceiro>) => Promise<boolean>;
  criar: (dados: Partial<Parceiro>) => Promise<Parceiro | null>;
  excluir: (id: string) => Promise<boolean>;
  avisar: (t: string) => void;
  // "Fulano → Acordo fechado", e na etapa 04 o que falta para as imagens de divulgação.
  avisoDeMudanca: (p: Parceiro) => string;
};
type Repetido = { p: Parceiro; motivo: string };
// Pergunta aberta quando alguém tenta criar um card de quem já está no funil.
type Duvida = { nome: string; iguais: Repetido[]; responder: (r: "criar" | "cancelar" | string) => void };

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
  const [meta, setMeta] = useState<Meta>(META_PADRAO);
  const [duvida, setDuvida] = useState<Duvida | null>(null);
  // Dentro de "Todos os parceiros": o registro de abordagens ou os parceiros padrão (migração 0031).
  const [subTodos, setSubTodos] = useState<"registro" | "padrao">("registro");

  useEffect(() => {
    try {
      const a = localStorage.getItem(CHAVE_ABA) as Aba | null;
      if (a && ABAS.includes(a)) setAba(a);
    } catch {}
  }, []);
  const trocarAba = (a: Aba) => {
    setAba(a);
    try { localStorage.setItem(CHAVE_ABA, a); } catch {}
  };

  const avisar = useCallback((t: string) => {
    setAviso(t);
    setTimeout(() => setAviso((a) => (a === t ? "" : a)), t.length > 60 ? 6000 : 2600); // aviso longo fica mais tempo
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

  // Meta do topo (migração 0028). Se a tabela ainda não existir, fica a meta padrão.
  useEffect(() => {
    (async () => {
      const { data } = await sb.from("collab_ajustes").select("*").eq("chave", "meta");
      const linha = (data as { valor: unknown }[] | null)?.[0];
      if (linha) setMeta(lerMeta(linha.valor));
    })();
  }, [sb]);
  const salvarMeta = async (m: Meta) => {
    const r = await sb.from("collab_ajustes").update({ valor: m }).eq("chave", "meta").select();
    const res = !r.error && !(r.data as unknown[] | null)?.length ? await sb.from("collab_ajustes").insert({ chave: "meta", valor: m }).select() : r;
    if (res.error) {
      avisar(/collab_ajustes|schema cache|does not exist/i.test(res.error.message) ? "Falta aplicar a migração 0028 no Supabase" : "Não salvou: " + res.error.message);
      return false;
    }
    setMeta(m);
    avisar("Meta atualizada");
    return true;
  };

  const acoes: Acoes = {
    avisar,
    avisoDeMudanca: (p) => {
      const base = `${p.nome} → ${ETAPA[p.etapa].nome}`;
      const falta = p.etapa === "acordo" ? faltaNoAcordo(p) : [];
      return falta.length ? `${base}. ${textoFaltaNoAcordo(falta)}` : base;
    },
    salvar: async (id, patch) => {
      const { data, error } = await sb.from("collab_parceiros").update(patch).eq("id", id).select().single();
      if (error) { avisar(/reuniao_(data|hora)/.test(error.message) ? "Não salvou: falta aplicar a migração 0035 no Supabase"
        : /hora_inicio|hora_fim|artigo|logo_url|instagram|'site'|\bsite\b/.test(error.message) ? "Não salvou: falta aplicar a migração 0036 no Supabase"
        : /sim_em|acordo_em/.test(error.message) ? "Não salvou: falta aplicar a migração 0034 no Supabase" : "Não salvou: " + error.message); return false; }
      setParceiros((l) => l.map((x) => (x.id === id ? (data as Parceiro) : x)));
      return true;
    },
    criar: async (dados) => {
      // Antes de criar, confere se a pessoa já está no funil (a repetição de uma collab não conta).
      if (!dados.repete_de) {
        const iguais = possiveisRepetidos({ nome: dados.nome || "", empresa: dados.empresa, whatsapp: dados.whatsapp }, parceiros);
        if (iguais.length) {
          const r = await new Promise<string>((responder) => setDuvida({ nome: dados.nome || "", iguais, responder }));
          setDuvida(null);
          if (r === "cancelar") return null;
          if (r !== "criar") { setNovo(false); setAberto(r); return null; }
        }
      }
      const { data, error } = await sb.from("collab_parceiros").insert({ quem_aborda: DONO, ...dados }).select().single();
      if (error) { avisar("Não salvou: " + error.message); return null; }
      setParceiros((l) => [data as Parceiro, ...l]);
      return data as Parceiro;
    },
    excluir: async (id) => {
      const p = parceiros.find((x) => x.id === id);
      const { error } = await sb.from("collab_parceiros").delete().eq("id", id);
      if (error) { avisar("Não excluiu: " + error.message); return false; }
      setParceiros((l) => l.filter((x) => x.id !== id));
      setAberto((a) => (a === id ? null : a));
      avisar(`${p?.nome || "Card"} excluído`);
      return true;
    },
  };

  // Possíveis repetidos: a mesma pessoa em dois cards (fora da sequência de "Repetir").
  const suspeitos = useMemo(() => {
    const m = new Map<string, Repetido[]>();
    for (const p of parceiros) {
      const l = possiveisRepetidos(p, parceiros);
      if (l.length) m.set(p.id, l);
    }
    return m;
  }, [parceiros]);

  // Arrastar o card para outra coluna muda a etapa, como clicar na etapa no painel do parceiro.
  const mover = async (id: string, etapa: EtapaId) => {
    const p = parceiros.find((x) => x.id === id);
    if (!p || p.etapa === etapa) return;
    if (await acoes.salvar(p.id, { etapa })) avisar(acoes.avisoDeMudanca({ ...p, etapa }));
  };

  // "Repetir" num card concluído: card novo da mesma pessoa, na rodada seguinte (migração 0029).
  const repetidos = useMemo(() => {
    const m = new Map<string, Parceiro>();
    for (const p of parceiros) if (p.repete_de) m.set(p.repete_de, p);
    return m;
  }, [parceiros]);
  const repetir = async (p: Parceiro) => {
    if (repetidos.has(p.id)) return;
    const novo = await acoes.criar(dadosDaRepeticao(p));
    if (novo) avisar(`${p.nome}: ${novo.rodada || 2}ª collab em ${ETAPA[novo.etapa].nome}`);
  };

  const quemAborda = useMemo(() => [...new Set(parceiros.map((p) => p.quem_aborda).filter(Boolean))].sort(), [parceiros]);
  // Parceiro padrão (migração 0031): card concluído que passa a mandar convidados todo mês.
  // desde: "2026-12-02" (escolhido na janela de adicionar). Sem data: agora.
  const quandoPadrao = (desde?: string) => {
    const hoje = new Date();
    const dia = desde ? new Date(`${desde}T12:00:00`) : hoje;
    return (dia > hoje ? hoje : dia).toISOString();
  };
  // tipo: interno ou externo (migração 0032). Sem tipo (botão do Funil): classifica depois na aba.
  const tornarPadrao = async (p: Parceiro, desde?: string, tipo?: TipoPadrao) => {
    if (p.padrao_desde) return true;
    const ok = await acoes.salvar(p.id, { padrao_desde: quandoPadrao(desde), ...(tipo ? { padrao_tipo: tipo } : {}) });
    if (ok) avisar(`${p.nome} agora é parceiro padrão`);
    return ok;
  };
  // Quem ainda não está no CRM: entra no funil já em Concluído, marcado como padrão.
  const criarPadrao = async (d: NovoPadrao, desde?: string, tipo?: TipoPadrao) => {
    const p = await acoes.criar({ ...d, etapa: "concluido", origem: "sistema", padrao_desde: quandoPadrao(desde), ...(tipo ? { padrao_tipo: tipo } : {}) });
    if (p) avisar(`${p.nome} cadastrado como parceiro padrão`);
    return !!p;
  };
  const deixarDeSerPadrao = async (p: Parceiro) => {
    const ok = await acoes.salvar(p.id, { padrao_desde: null });
    if (ok) avisar(`${p.nome} saiu dos parceiros padrão`);
    return ok;
  };
  const mudarTipoPadrao = async (p: Parceiro, tipo: TipoPadrao | null) => {
    const ok = await acoes.salvar(p.id, { padrao_tipo: tipo });
    if (ok) avisar(tipo ? `${p.nome} agora é parceiro padrão ${tipo}` : `${p.nome} ficou sem tipo`);
    return ok;
  };
  const verPadroes = () => { setSubTodos("padrao"); trocarAba("todos"); };
  const padroes = parceiros.filter((p) => p.padrao_desde);

  const filtrados = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return parceiros.filter((p) => (!quem || p.quem_aborda === quem) &&
      (!t || `${p.nome} ${p.empresa} ${p.segmento} ${p.whatsapp}`.toLowerCase().includes(t)));
  }, [parceiros, busca, quem]);

  const porEtapa = useMemo(() => agruparPorEtapa(filtrados), [filtrados]);
  // Rotina e Gantt: os mesmos cards do Funil, sem a busca nem o filtro de quem aborda.
  const porEtapaTodos = useMemo(() => agruparPorEtapa(parceiros), [parceiros]);

  const ativos = ativosDoFunil(parceiros);
  // Collab agendado = acordo fechado em diante (inclui os já realizados).
  const agendados = ativos.filter((p) => ORDEM.indexOf(p.etapa) >= ORDEM.indexOf("acordo"));
  const comAlerta = comAlertaDoFunil(parceiros);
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
              <a className="wv-btn-antigo" href="/collab/pop" target="_blank" rel="noopener" title="POP-COL-001 Workshop em Collab, com os links">POP</a>
              <a className="wv-btn-antigo" href="/parceiros" title="Abre o CRM de Parceiros como era antes">Ver sistema antigo</a>
            </div>
          </div>
          <nav className="wv-abas" role="tablist">
            {([["funil", "Funil", ativos.length], ["sugestoes", "Sugestões", null], ["mensagens", "Mensagens padrão", mensagens.length], ["todos", "Todos os parceiros", parceiros.length], ["calendario", "Calendário", null], ["rotina", "Rotina", comAlerta.length], ["gantt", "Gantt", null]] as const).map(([id, nome, n]) => (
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
              <MetaKpi feitos={agendados.length} meta={meta} salvar={salvarMeta} />
              <div className="wv-kpi"><div className="v">{porEtapa.get("a_abordar")?.length || 0}</div><div className="r">parceiros a abordar</div></div>
              <div className="wv-kpi"><div className="v">{porEtapa.get("abordado")?.length || 0}</div><div className="r">aguardando resposta</div></div>
              <div className="wv-kpi"><div className="v">{comAlerta.length}</div><div className="r">com alerta do POP</div></div>
            </div>

            <Funil porEtapa={porEtapa} abrir={(id) => setAberto(id)} mover={mover}
              repetir={repetir} tornarPadrao={tornarPadrao} verPadroes={verPadroes} repetidos={repetidos} suspeitos={suspeitos}
              salvarObs={async (id, observacao) => { const ok = await acoes.salvar(id, { observacao }); if (ok) avisar("Observação salva"); return ok; }}
              salvarInscritos={async (id, inscritos) => { const ok = await acoes.salvar(id, { inscritos }); if (ok) avisar("Inscritos salvos"); return ok; }} />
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

        {!carregando && !erro && aba === "rotina" && (
          <Rotina sb={sb} email={email} avisar={avisar} salvar={acoes.salvar} parceiros={parceiros} porEtapa={porEtapaTodos} abrir={(id) => setAberto(id)} />
        )}

        {!carregando && !erro && aba === "gantt" && (
          <Gantt parceiros={parceiros} meta={meta} abrir={(id) => setAberto(id)} />
        )}

        {!carregando && !erro && aba === "mensagens" && (
          <MensagensPadrao sb={sb} mensagens={mensagens} setMensagens={setMensagens} avisar={avisar} />
        )}

        {!carregando && !erro && aba === "todos" && (
          <>
            <div className="wv-cabeca">
              <div>
                <h1>Todos os <em>parceiros</em></h1>
                <p>{subTodos === "registro" ? "O antigo Registro de abordagens, com a etapa de cada um."
                  : "Quem virou parceiro padrão: convites do mês, quantos ele convidou e quantos vieram."}</p>
              </div>
              {subTodos === "registro" && (
                <div className="wv-ferr">
                  <input type="search" placeholder="Buscar…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
                  <button className="wv-b p" onClick={() => setNovo(true)}>+ Parceiro a abordar</button>
                </div>
              )}
            </div>
            <div className="wv-subabas" role="tablist" aria-label="Todos os parceiros">
              <button role="tab" aria-selected={subTodos === "registro"} onClick={() => setSubTodos("registro")}>Registro de abordagens <span className="n">{parceiros.length}</span></button>
              <button role="tab" aria-selected={subTodos === "padrao"} onClick={() => setSubTodos("padrao")}>★ Parceiros padrão <span className="n">{padroes.length}</span></button>
            </div>
            {subTodos === "padrao" ? (
              <ParceirosPadrao sb={sb} padroes={padroes} todos={parceiros} tornarPadrao={tornarPadrao} criarPadrao={criarPadrao} abrir={(id) => setAberto(id)} deixarDeSer={deixarDeSerPadrao} mudarTipo={mudarTipoPadrao} salvarCupons={(p, cupons) => acoes.salvar(p.id, { cupons })} avisar={avisar} />
            ) : (
            <div className="wv-tab-wrap">
              <table className="wv-tab">
                <thead><tr><th>Nome</th><th>Empresa</th><th>Etapa</th><th>Quem aborda</th><th>Forma de abordagem</th><th>Abordado em</th><th>Resposta</th><th>Data da collab</th><th>Observação</th></tr></thead>
                <tbody>
                  {filtrados.map((p) => (
                    <tr key={p.id} onClick={() => setAberto(p.id)} style={{ cursor: "pointer" }}>
                      <td><b>{p.nome}</b>{(p.rodada || 1) > 1 && <span className="wv-tag" style={{ marginLeft: 6 }}>{p.rodada}ª collab</span>}{p.padrao_desde && <span className="wv-tag t" style={{ marginLeft: 6 }}>★ Padrão</span>}<div className="wv-mut">{p.whatsapp}</div></td>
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
            )}
          </>
        )}
        {/* Calendário de Workshops Weevo: o HTML do Bruno, servido por /collab/calendario/conteudo, dentro de um quadro (salvo no sistema: src/lib/calendario-sync.ts). */}
        {aba === "calendario" && (
          <div className="wv-calendario">
            <div className="wv-calendario-ferr">
              <span className="wv-mut">As alterações do calendário ficam salvas no sistema, iguais para todo o time. Se duas pessoas mexerem ao mesmo tempo, vale a última que salvou.</span>
              <a className="wv-b s" href="/collab/calendario/conteudo" target="_blank" rel="noopener">Abrir em tela cheia ↗</a>
            </div>
            <iframe src="/collab/calendario/conteudo" title="Calendário de Workshops Weevo" />
          </div>
        )}
      </main>

      {atual && <PainelParceiro key={atual.id} p={atual} mensagens={mensagens} acoes={acoes} sb={sb} email={email} fechar={() => setAberto(null)}
        repetidos={suspeitos.get(atual.id) || []} abrir={(id) => setAberto(id)} />}
      {novo && <NovoParceiro acoes={acoes} fechar={() => setNovo(false)} abrir={(id) => { setNovo(false); setAberto(id); }} />}
      {/* Fica por cima do formulário de novo parceiro. */}
      {duvida && (
        <div className="wv-modal" onClick={() => duvida.responder("cancelar")}>
          <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Pessoa já está no funil">
            <h2>{duvida.nome} já parece estar no funil</h2>
            <p className="wv-mut">Para não ficar repetido, confira antes de criar outro card.</p>
            <ul className="wv-iguais">
              {duvida.iguais.map(({ p, motivo }) => (
                <li key={p.id}>
                  <span><b>{p.nome}</b>{p.empresa && ` · ${p.empresa}`} · {ETAPA[p.etapa]?.nome}<span className="wv-mut"> ({motivo})</span></span>
                  <button className="wv-b s p" onClick={() => duvida.responder(p.id)}>Abrir esse card</button>
                </li>
              ))}
            </ul>
            <div className="wv-linha">
              <button className="wv-b" onClick={() => duvida.responder("cancelar")}>Cancelar</button>
              <button className="wv-b s" onClick={() => duvida.responder("criar")}>É outra pessoa: criar mesmo assim</button>
            </div>
          </div>
        </div>
      )}
      {aviso && <div className="wv-aviso" role="status">{aviso}</div>}
    </div>
  );
}

function NovoParceiro({ acoes, fechar, abrir }: { acoes: Acoes; fechar: () => void; abrir: (id: string) => void }) {
  const [f, setF] = useState({ nome: "", empresa: "", whatsapp: "", segmento: "", motivacao: "A descobrir", quem_aborda: DONO });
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
