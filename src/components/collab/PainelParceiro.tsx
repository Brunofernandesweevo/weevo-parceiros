"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ARTIGOS, CONTRAPARTIDAS, contrapartidaAntiga, ETAPA, faltaNoAcordo, horaInicio, normalizarInstagram, normalizarSite, textoFaltaNoAcordo, MOTIVACOES, ORDEM, alertas, passosDoCard, passosPorPop, hojeISO, linkWhats, mensagensDaEtapa, montarMensagem, proximaEtapa,
  type EtapaId, type Mensagem, type Parceiro,
} from "@/lib/collab";
import type { Acoes } from "./CollabApp";
import PopDaEtapa from "./PopDaEtapa";
import MensagensGrupo from "./MensagensGrupo";
import LogoParceiro from "./LogoParceiro";
import { ETAPAS_COM_ENVIO } from "@/lib/collab-envios";

type Hist = { id: number; tipo: string; de: string | null; para: string | null; usuario_email: string; em: string };

// Negrito do WhatsApp (*texto*) na prévia.
function htmlWhats(s: string) {
  const esc = s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return esc.replace(/\*([^*\n]+)\*/g, "<b>$1</b>");
}
async function copiar(t: string) {
  try { await navigator.clipboard.writeText(t); return true; } catch { return false; }
}
const fmtQuando = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(new Date(iso));

const CAMPOS_FORM = ["empresa", "whatsapp", "segmento", "motivacao", "quem_aborda", "resposta", "data_collab", "hora_inicio", "hora_fim", "artigo", "instagram", "site", "contrapartida",
  "cupom", "lp_url", "inscritos", "presentes", "observacao", "sim_em", "acordo_em", "reuniao_data", "reuniao_hora"] as const;
// Campos das migrações 0034, 0035 e 0036: só vão ao banco quando mudam (assim o card salva mesmo antes da migração ser aplicada).
const SO_SE_MUDOU = new Set<string>(["sim_em", "acordo_em", "reuniao_data", "reuniao_hora", "hora_inicio", "hora_fim", "artigo", "instagram", "site"]);
const CAMPOS_DATA = new Set<string>(["data_collab", "sim_em", "acordo_em", "reuniao_data"]);
type Form = Record<(typeof CAMPOS_FORM)[number] | "nome", string>;
const formDe = (p: Parceiro): Form => {
  const f = { nome: p.nome } as Form;
  for (const k of CAMPOS_FORM) f[k] = p[k] == null ? "" : CAMPOS_DATA.has(k) ? String(p[k]).slice(0, 10) : String(p[k]);
  f.hora_inicio = horaInicio(p); // antes da 0036, mostra a hora antiga
  return f;
};

export default function PainelParceiro({ p, mensagens, acoes, sb, email, fechar, repetidos, abrir }: {
  p: Parceiro; mensagens: Mensagem[]; acoes: Acoes; sb: SupabaseClient; email: string; fechar: () => void;
  repetidos: { p: Parceiro; motivo: string }[]; abrir: (id: string) => void;
}) {
  const [excluindo, setExcluindo] = useState(false);
  const excluir = (
    !excluindo ? <button className="wv-b s perigo" onClick={() => setExcluindo(true)}>Excluir este card</button> : (
      <>
        <span>Excluir {p.nome} de vez, com o histórico? Não dá para desfazer.</span>
        <button className="wv-b s perigo-forte" onClick={() => acoes.excluir(p.id)}>Sim, excluir</button>
        <button className="wv-b s" onClick={() => setExcluindo(false)}>Cancelar</button>
      </>
    )
  );
  const etapa = ETAPA[p.etapa];
  const opcoes = useMemo(() => mensagensDaEtapa(mensagens, p.etapa, p.forma_abordagem), [mensagens, p.etapa, p.forma_abordagem]);
  const [forma, setForma] = useState(opcoes[0]?.forma || "");
  const msg = opcoes.find((m) => m.forma === forma) || opcoes[0];
  const texto = msg ? montarMensagem(msg.texto, p) : "";
  const wa = texto ? linkWhats(p.whatsapp, texto) : "";
  const [hist, setHist] = useState<Hist[]>([]);
  const [form, setForm] = useState<Form>(formDe(p));
  // O banco também muda o card sozinho (ex.: a data do acordo ao entrar em 04). O formulário acompanha esses valores,
  // menos nos campos que a pessoa está editando. Sem isso, o campo ficava vazio e o Salvar apagava a data.
  const base = useRef<Form>(formDe(p));
  useEffect(() => {
    const novo = formDe(p);
    const antigo = base.current;
    base.current = novo;
    setForm((f) => {
      const r = { ...f };
      for (const k of Object.keys(novo) as (keyof Form)[]) if (f[k] === antigo[k]) r[k] = novo[k];
      return r;
    });
  }, [p]);
  const [motivo, setMotivo] = useState("");
  const [saindo, setSaindo] = useState(false);
  const mudouForm = JSON.stringify(form) !== JSON.stringify(formDe(p));
  const al = alertas(p);
  const prox = proximaEtapa(p.etapa);
  const faltam = passosDoCard(p).filter((s) => !p.checklist?.[s.id]).length;

  useEffect(() => { setForma(opcoes[0]?.forma || ""); }, [p.etapa]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    sb.from("collab_historico").select("*").eq("parceiro_id", p.id).order("em", { ascending: false }).limit(30)
      .then(({ data }) => setHist((data || []) as Hist[]));
  }, [sb, p.id, p.etapa]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [fechar]);

  // Marca ou desmarca vários passos de uma vez (o quadradinho da etapa do POP).
  const marcarVarios = (ids: string[], v: boolean) => {
    const c = { ...(p.checklist || {}) };
    const agora = new Date().toISOString();
    for (const id of ids) { if (v) c[id] = c[id] || agora; else delete c[id]; }
    acoes.salvar(p.id, { checklist: c });
  };
  const moverPara = async (e: EtapaId, extra: Partial<Parceiro> = {}) => {
    if (await acoes.salvar(p.id, { etapa: e, ...extra })) acoes.avisar(acoes.avisoDeMudanca({ ...p, ...extra, etapa: e }));
  };
  const salvarForm = async () => {
    const patch: Record<string, unknown> = { nome: form.nome.trim() || p.nome };
    const antes = formDe(p);
    for (const k of CAMPOS_FORM) {
      const v = k === "instagram" ? normalizarInstagram(form[k]) : k === "site" ? normalizarSite(form[k]) : form[k].trim();
      if (SO_SE_MUDOU.has(k) && v === antes[k]) continue;
      patch[k] = k === "inscritos" || k === "presentes" ? (v === "" ? null : Number(v)) : CAMPOS_DATA.has(k) ? (v || null) : v;
    }
    if (await acoes.salvar(p.id, patch as Partial<Parceiro>)) {
      // Instagram e site vão ao banco já ajustados (@ e https): a tela mostra o valor gravado.
      setForm((f) => ({ ...f, instagram: normalizarInstagram(f.instagram), site: normalizarSite(f.site) }));
      acoes.avisar("Dados salvos");
    }
  };
  const campo = (k: keyof Form) => ({
    value: form[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value }),
  });

  return (
    <div className="wv-fundo" onClick={fechar}>
      <aside className="wv-painel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={p.nome}>
        <div className="wv-painel-h">
          <div className="lin">
            <div>
              <h2>{p.nome}</h2>
              <div className="sub">{[(p.rodada || 1) > 1 ? `${p.rodada}ª collab` : "", p.empresa, p.segmento, p.whatsapp].filter(Boolean).join(" · ")}</div>
            </div>
            <button className="wv-x" onClick={fechar} aria-label="Fechar">✕</button>
          </div>
          <nav className="wv-trilha" aria-label="Etapas">
            {ORDEM.map((id) => {
              const i = ORDEM.indexOf(id), at = ORDEM.indexOf(p.etapa);
              return (
                <button key={id} aria-current={id === p.etapa ? "step" : undefined} className={at > i ? "feita" : ""}
                  onClick={() => id !== p.etapa && moverPara(id)} title={`Mover para ${ETAPA[id].nome}`}>
                  {i + 1}. {ETAPA[id].nome}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="wv-painel-b">
          {repetidos.length > 0 && (
            <div className="wv-bloco wv-repetido">
              <div className="wv-al atencao" role="alert"><span aria-hidden>◐</span><span><b>Atenção:</b> parece a mesma pessoa de outro card.</span></div>
              <ul className="wv-iguais">
                {repetidos.map(({ p: o, motivo }) => (
                  <li key={o.id}>
                    <span><b>{o.nome}</b>{o.empresa && ` · ${o.empresa}`} · {ETAPA[o.etapa]?.nome}<span className="wv-mut"> ({motivo})</span></span>
                    <button className="wv-b s" onClick={() => abrir(o.id)}>Abrir</button>
                  </li>
                ))}
              </ul>
              <p className="wv-mut">Se for repetido, abra o card que fica, copie o que faltar nele e exclua este. Se for outra pessoa, pode ignorar.</p>
              <div className="wv-linha">{excluir}</div>
            </div>
          )}
          {p.etapa === "descartado" ? (
            <div className="wv-bloco">
              <h3>Não seguiu</h3>
              {p.motivo_saida && <p className="wv-mut">Motivo: {p.motivo_saida}</p>}
              <div className="wv-linha"><button className="wv-b" onClick={() => moverPara("a_abordar")}>Voltar para Parceiros a abordar</button></div>
            </div>
          ) : p.etapa === "depois" ? (
            <div className="wv-bloco">
              <h3>Pediu para colocar para depois</h3>
              <p className="wv-mut">O parceiro não disse não: pediu para falar mais tarde. Anote em Resposta ou Observação quando ele quer ser procurado. Na hora de retomar, volte o card para a etapa em que ele estava.</p>
              {(p.resposta || p.observacao) && <p className="wv-mut">{[p.resposta, p.observacao].filter(Boolean).join(" · ")}</p>}
              <div className="wv-linha">
                <button className="wv-b p" onClick={() => moverPara("abordado")}>Retomar: voltar para Abordado</button>
                <button className="wv-b" onClick={() => moverPara("a_abordar")}>Voltar para Parceiros a abordar</button>
              </div>
            </div>
          ) : (
            <>
              {p.etapa === "acordo" && faltaNoAcordo(p).length > 0 && (
                <div className="wv-al atencao" role="status"><span aria-hidden>◐</span><span><b>Para as imagens de divulgação:</b> {textoFaltaNoAcordo(faltaNoAcordo(p))} Os campos ficam em Dados do parceiro.</span></div>
              )}
              {al.map((a) => (
                <div key={a.texto} className={`wv-al ${a.nivel}`} role="alert"><span aria-hidden>{a.nivel === "risco" ? "⚠" : "◐"}</span><span><b>{a.nivel === "risco" ? "Risco" : "Atenção"}:</b> {a.texto}</span></div>
              ))}

              {passosPorPop(p.etapa).length > 0 ? <PopDaEtapa p={p} marcar={marcarVarios} salvarItens={(itens) => acoes.salvar(p.id, { checklist_itens: itens })} /> : (
                <section className="wv-bloco">
                  <h3>{etapa.nome}</h3>
                  {etapa.atencao?.map((t) => <div key={t} className="wv-caixa at"><b>Atenção:</b> {t}</div>)}
                </section>
              )}

              {ETAPAS_COM_ENVIO.includes(p.etapa) && (
                <MensagensGrupo sb={sb} p={p} avisar={acoes.avisar} copiar={async (t) => acoes.avisar((await copiar(t)) ? "Mensagem copiada" : "Não consegui copiar")} />
              )}

              <section className="wv-bloco">
                <h3><span className="num">01</span>Mensagem para enviar</h3>
                {opcoes.length === 0 ? (
                  <p className="wv-mut">
                    Esta etapa ainda não tem mensagem padrão. Quando você tiver o texto que usa, cadastre na aba Mensagens padrão
                    escolhendo a etapa &quot;{etapa.nome}&quot;. Ele aparece aqui.
                    {p.etapa === "kit" && " As mensagens do kit (alinhamento, convite e lembrete D-7) saem da skill /kit-workshop-collab, feitas para cada parceiro."}
                  </p>
                ) : (
                  <>
                    {opcoes.length > 1 && (
                      <label className="wv-mut" style={{ display: "grid", gap: 4 }}>Forma de abordagem
                        <select value={msg?.forma} onChange={(e) => setForma(e.target.value)}>
                          {opcoes.map((m) => <option key={m.forma} value={m.forma}>{m.forma}{m.padrao ? " (padrão)" : ""}</option>)}
                        </select>
                      </label>
                    )}
                    <div className="wv-msg" dangerouslySetInnerHTML={{ __html: htmlWhats(texto) }} />
                    <div className="wv-linha">
                      <button className="wv-b" onClick={async () => acoes.avisar((await copiar(texto)) ? "Mensagem copiada" : "Não consegui copiar")}>Copiar</button>
                      {wa ? <a className="wv-b p" href={wa} target="_blank" rel="noopener">Abrir no WhatsApp</a>
                        : <span className="wv-mut">Sem WhatsApp cadastrado</span>}
                      {p.etapa === "a_abordar" && (
                        <button className="wv-b" onClick={() => moverPara("abordado", {
                          abordado_em: hojeISO(), forma_abordagem: msg?.forma || "",
                          checklist: { ...(p.checklist || {}), forma: new Date().toISOString(), enviar: new Date().toISOString() },
                        })}>Enviei: passar para Abordado</button>
                      )}
                    </div>
                  </>
                )}
              </section>

              {etapa.links.length > 0 && (
                <section className="wv-bloco">
                  <h3><span className="num">02</span>Atalhos da etapa</h3>
                  <div className="wv-links">
                    {etapa.links.map((l) => <a key={l.url} className="wv-b s" href={l.url} target="_blank" rel="noopener">{l.rotulo} ↗</a>)}
                  </div>
                </section>
              )}

              <section className="wv-bloco">
                <h3><span className="num">03</span>Próximo passo</h3>
                {prox && (
                  <div className="wv-linha">
                    <button className="wv-b p" onClick={() => moverPara(prox)}>Pronto: passar para {ETAPA[prox].nome}</button>
                    {faltam > 0 && <span className="wv-mut">Ainda faltam {faltam} {faltam === 1 ? "passo" : "passos"} desta etapa.</span>}
                  </div>
                )}
                <div className="wv-linha">
                  {!saindo && <button className="wv-b s" onClick={() => moverPara("depois")}>Pediu para colocar para depois</button>}
                  {!saindo ? <button className="wv-b s" onClick={() => setSaindo(true)}>Não seguiu</button> : (
                    <>
                      <input placeholder="Motivo (ex.: pediu para não receber mais contato)" value={motivo} onChange={(e) => setMotivo(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
                      <button className="wv-b s" onClick={() => moverPara("descartado", { motivo_saida: motivo.trim() })}>Confirmar</button>
                      <button className="wv-b s" onClick={() => setSaindo(false)}>Cancelar</button>
                    </>
                  )}
                </div>
              </section>
            </>
          )}

          <section className="wv-bloco">
            <h3><span className="num">04</span>Dados do parceiro</h3>
            <div className="wv-form">
              <label className="larga">Nome<input {...campo("nome")} /></label>
              <label>Empresa<input {...campo("empresa")} /></label>
              <label>WhatsApp<input {...campo("whatsapp")} inputMode="tel" /></label>
              <label>Segmento<input {...campo("segmento")} /></label>
              <label>Motivação<select {...campo("motivacao")}>{MOTIVACOES.map((m) => <option key={m}>{m}</option>)}</select></label>
              <label>Quem aborda<input {...campo("quem_aborda")} /></label>
              <label>Resposta<input {...campo("resposta")} placeholder="Ex.: Quer conversar" /></label>
              <label>Data da collab<input type="date" {...campo("data_collab")} /></label>
              <label>Hora de início<input {...campo("hora_inicio")} placeholder="Ex.: 14h" /></label>
              <label>Hora de fim<input {...campo("hora_fim")} placeholder="Ex.: 18h" /></label>
              <label>Artigo<select {...campo("artigo")} title="Como a empresa aparece na divulgação: a Weevo em parceria com A empresa ou O escritório"><option value="">A definir</option>{ARTIGOS.map((a) => <option key={a}>{a}</option>)}</select></label>
              <label>Data do sim à reunião<input type="date" {...campo("sim_em")} title="Preenchida sozinha quando o card entra em Reunião de fechamento" /></label>
              <label>Data da reunião<input type="date" {...campo("reuniao_data")} title="No dia, a reunião aparece no topo da aba Rotina" /></label>
              <label>Hora da reunião<input type="time" {...campo("reuniao_hora")} /></label>
              <label>Data do acordo<input type="date" {...campo("acordo_em")} title="Preenchida sozinha quando o card entra em Acordo fechado" /></label>
              <label>Contrapartida financeira<select {...campo("contrapartida")}><option value="">A definir</option>{CONTRAPARTIDAS.map((c) => <option key={c}>{c}</option>)}{contrapartidaAntiga(p.contrapartida) && <option value={p.contrapartida}>{p.contrapartida} (condição antiga)</option>}</select></label>
              <label>Cupom<input {...campo("cupom")} placeholder="CONVIDADO_EMPRESA" /></label>
              <label>Landing page<input {...campo("lp_url")} placeholder="weevoedu.com/empresa" /></label>
              <label>Instagram<input {...campo("instagram")} placeholder="@empresa" /></label>
              <label>Site<input {...campo("site")} placeholder="empresa.com.br" inputMode="url" /></label>
              <div className="larga"><LogoParceiro sb={sb} p={p} acoes={acoes} /></div>
              <label>Inscritos<input type="number" min={0} {...campo("inscritos")} /></label>
              <label>Presentes<input type="number" min={0} {...campo("presentes")} /></label>
              <label className="larga">Observação<textarea {...campo("observacao")} /></label>
            </div>
            {p.por_que && <p className="wv-mut">Por que foi sugerido: {p.por_que}</p>}
            <div className="wv-linha">
              <button className="wv-b p" disabled={!mudouForm} onClick={salvarForm}>Salvar dados</button>
              {mudouForm && <button className="wv-b" onClick={() => setForm(formDe(p))}>Desfazer</button>}
            </div>
          </section>

          <section className="wv-bloco">
            <h3><span className="num">05</span>Histórico</h3>
            <ul className="wv-hist">
              {hist.map((h) => (
                <li key={h.id}>
                  {fmtQuando(h.em)} · {h.tipo === "criado" ? `Entrou em ${ETAPA[h.para as EtapaId]?.nome || h.para}` : `${ETAPA[h.de as EtapaId]?.nome || h.de} → ${ETAPA[h.para as EtapaId]?.nome || h.para}`}
                  {h.usuario_email && h.usuario_email !== email ? ` · ${h.usuario_email}` : h.usuario_email ? "" : " · planilha"}
                </li>
              ))}
              {p.abordado_em && <li>Abordado em {p.abordado_em.split("-").reverse().join("/")}</li>}
              <li>Origem: {p.origem === "planilha" ? "planilha" : p.origem === "sugestao" ? "Sugestões" : "cadastrado no sistema"}</li>
            </ul>
          </section>

          {repetidos.length === 0 && (
            <section className="wv-bloco">
              <h3>Excluir</h3>
              <p className="wv-mut">Para card criado por engano ou repetido. Quem não quis seguir vai para &quot;Não seguiu&quot;, não precisa excluir.</p>
              <div className="wv-linha">{excluir}</div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
