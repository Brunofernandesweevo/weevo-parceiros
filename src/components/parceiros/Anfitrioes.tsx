"use client";

import { Fragment, useMemo, useState } from "react";
import {
  Anfitriao, Codigo, CupomAnfitriao, ICP, PROGRAMAS, Programa, RETRIBUICOES, SITUACOES, descRegra, farol, foiPresente, hojeSP, icpPontos, kitDoMes,
  mesDe, nomeMes, reais, regraPadrao, rotuloNaLP, sugerirBase, vagasSocio, dataBR, ultimoPresente, anfitrioesDaLista, agradecimentoPendente,
  donoDoCupom, faltasDoCadastro,
} from "@/lib/parceiros";
import { waHtml } from "@/lib/regras";
import { baixarCSV, copyText } from "@/lib/navegador";
import { erroAmigavel, type Ctx } from "./Crm";
import { NoWeevo } from "./PontosContato";
import ModalInforma from "./ModalInforma";
import { useLeads } from "./usarLeads";
import { contagemInforma, convidadosInforma, diaMes, leadDeConvidado, turmaDaEdicao, type ConvidadoInforma } from "@/lib/turmas";

const linkConvite = (codigo: string) => `https://weevoedu.com/convite-exclusivo?cupom=${encodeURIComponent(codigo)}`;
// Sugestão do cupom único: "Nelson Pedroza Magalhães" -> "Convidados_Nelson_Pedroza" (o banco confirma e evita repetir).
export function sugerirCupomAnfitriao(nome: string) {
  const ws = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^A-Za-z0-9]+/)
    .filter((w) => w && !/^(de|da|do|das|dos|e)$/i.test(w)).slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  return ws.length ? `Convidados_${ws.join("_")}`.slice(0, 40) : "";
}

const rotulo = (lista: { valor: string; rotulo: string }[], v: string | null) => lista.find((x) => x.valor === v)?.rotulo || "";

// Cadastra na landing page, na hora, os códigos que acabaram de ser gerados (sem esperar a sincronização automática).
// Devolve o texto para o aviso. Se falhar, os códigos ficam pendentes e a rotina diária tenta de novo.
export const LP_OK = "cadastrados na landing page";
export async function enviarParaLP() {
  const r = await fetch("/api/parceiros/stripe", { method: "POST" }).catch(() => null);
  const res = r ? await r.json().catch(() => ({})) : {};
  if (res.ok) return res.falhas ? `${res.falhas} código(s) com erro na landing page` : LP_OK;
  return {
    nao_configurado: "a ligação com a landing page ainda não foi configurada",
    lp_sem_senha: "a landing page ainda não tem a senha de integração",
    senha_invalida: "a landing page recusou a senha de integração",
  }[res.motivo as string] || "não consegui enviar para a landing page agora (o sistema tenta de novo em alguns minutos)";
}

export default function Anfitrioes(ctx: Ctx) {
  const { d, sb, recarregar, toast, nomeDe } = ctx;
  const hoje = hojeSP();
  const mes = mesDe(hoje);
  const [busca, setBusca] = useState("");
  const [fPrograma, setFPrograma] = useState("");
  const [fSituacao, setFSituacao] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const [novo, setNovo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [expandido, setExpandido] = useState<string | null>(null);
  // Cupom único: janela de criação (id do anfitrião) e janela "Criar no weevoedu.com" (criação à mão).
  const [criarCupom, setCriarCupom] = useState<string | null>(null);
  const [noSite, setNoSite] = useState<CupomAnfitriao | null>(null);
  const [informar, setInformar] = useState<string | null>(null);
  const dataEd = useMemo(() => new Map(d.edicoes.map((e) => [e.id, e.data])), [d.edicoes]);
  const leads = useLeads(sb, d);
  // Agradecer / Informar: convidados de cada anfitrião (quem usou os cupons dele, o pacote, o cupom único ou um código
  // de fora ligado a ele, mais os indicados marcados no Funil), com a presença em qualquer turma.
  const informa = useMemo(() => {
    const turmas = d.edicoes.map(turmaDaEdicao);
    const m = new Map<string, ConvidadoInforma[]>();
    for (const a of d.anfitrioes) {
      const id = a.contato_id;
      const cods = new Set([...d.codigos.filter((c) => c.anfitriao_id === id).map((c) => c.codigo.toLowerCase()),
        ...d.cuponsAnfitriao.filter((c) => c.anfitriao_id === id).map((c) => c.codigo.toLowerCase()),
        ...[...d.externos].filter(([, anf]) => anf === id).map(([k]) => k)]);
      const dele = [...leads.filter((u) => cods.has(u.codigo.toLowerCase())),
        ...d.convidados.filter((c) => c.anfitriao_id === id && c.etapa !== "Desistiu").map((c) => leadDeConvidado(c, c.edicao_id ? dataEd.get(c.edicao_id) || null : null))];
      const contato = d.porId.get(id);
      m.set(id, convidadosInforma({ nome: contato?.nome || "", telefone: contato?.telefone }, dele, d.presencas, turmas));
    }
    return m;
  }, [d.edicoes, d.anfitrioes, d.codigos, d.cuponsAnfitriao, d.externos, d.convidados, d.porId, d.presencas, leads, dataEd]);

  const linhas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    // Mesma lista do contador "Anfitriões (N)" da aba Parceiros.
    return anfitrioesDaLista(d.anfitrioes, d.porId)
      .filter((a) => (!fPrograma || a.programa === fPrograma) && (!fSituacao || a.situacao === fSituacao))
      .filter((a) => !q || (nomeDe(a.contato_id) + " " + a.base_codigo).toLowerCase().includes(q))
      .map((a) => {
        const cods = d.codigos.filter((c) => c.anfitriao_id === a.contato_id && (a.periodicidade === "unica" || c.mes === mes));
        const meus = d.convidados.filter((c) => c.anfitriao_id === a.contato_id)
          .sort((x, y) => Number(foiPresente(y)) - Number(foiPresente(x)) || (dataEd.get(y.edicao_id || 0) || "").localeCompare(dataEd.get(x.edicao_id || 0) || ""));
        return {
          a, cods, meus, usados: cods.filter((c) => c.situacao === "enviado" || c.situacao === "usado").length,
          // Indicados: convidados do parceiro (pelo cupom dele ou marcados no Funil), sem os tirados da lista.
          indicados: meus.filter((c) => c.etapa !== "Desistiu").length, comCupom: meus.filter((c) => c.codigo || c.cupom_usado).length,
          cupom: d.cuponsAnfitriao.find((c) => c.anfitriao_id === a.contato_id) || null,
          presentes: meus.filter(foiPresente).length, compras: meus.filter((c) => c.etapa === "Comprou a imersão").length,
          luz: farol(a, d.convidados, d.codigos, d.edicoes, hoje), ultimo: ultimoPresente(a.contato_id, d.convidados, d.edicoes),
          livres: cods.filter((c) => c.situacao === "livre").length,
          agr: agradecimentoPendente(a, d.convidados, d.edicoes, hoje),
        };
      })
      // Quem está esperando o agradecimento da semana fica no topo; depois, o do workshop mais recente.
      .sort((x, y) => Number(y.agr.pendente) - Number(x.agr.pendente)
        || (y.ultimo || "").localeCompare(x.ultimo || "") || Number(y.a.situacao === "ativo") - Number(x.a.situacao === "ativo")
        || nomeDe(x.a.contato_id).localeCompare(nomeDe(y.a.contato_id), "pt"));
  }, [d, busca, fPrograma, fSituacao, nomeDe, mes, hoje, dataEd]);

  // Guarda o dia do agradecimento: a linha sai do amarelo e só volta 7 dias depois, se houver convidado novo.
  async function registrarAgradecimento(id: string) {
    const { error } = await sb.from("anfitrioes").update({ agradecido_em: hoje }).eq("contato_id", id);
    if (error) return toast(erroAmigavel(error));
    await recarregar();
  }

  async function gerarTodos() {
    setOcupado(true);
    const { data, error } = await sb.rpc("gerar_codigos_do_mes");
    if (error) { setOcupado(false); return toast(erroAmigavel(error)); }
    const lp = await enviarParaLP();
    setOcupado(false);
    await recarregar();
    toast(`Códigos de ${nomeMes(hoje)} conferidos para ${data} parceiro(s) ativo(s) · ${lp}`);
  }

  function exportar() {
    baixarCSV(`parceiros-${hoje}.csv`, ["Parceiro", "Programa", "Situação", "Código base", "Regra", "ICP (de 5)", "Retribuição", "Por que é parceiro", "Cupons do mês usados", "Indicados", "Usaram o cupom", "Foram ao workshop", "Imersões"],
      linhas.map((l) => [nomeDe(l.a.contato_id), l.a.programa, l.a.situacao, l.a.base_codigo, descRegra(l.a), icpPontos(l.a), rotulo(RETRIBUICOES, l.a.retribuicao), l.a.motivo_parceria, `${l.usados}/${l.cods.length}`, l.indicados, l.comCupom, l.presentes, l.compras]));
  }

  return (
    <>
      <div className="crm-barra">
        <input type="search" placeholder="Buscar parceiro ou código" aria-label="Buscar parceiro" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select aria-label="Programa" value={fPrograma} onChange={(e) => setFPrograma(e.target.value)}>
          <option value="">Todos os programas</option>
          <option value="parceiro">Parceiro</option>
          <option value="cliente">Cliente que indica</option>
        </select>
        <select aria-label="Situação" value={fSituacao} onChange={(e) => setFSituacao(e.target.value)}>
          <option value="">Todas as situações</option>
          {SITUACOES.map((s) => <option key={s.valor} value={s.valor}>{s.rotulo}</option>)}
        </select>
        <button type="button" className="primary" onClick={() => setNovo(true)}>+ Novo parceiro</button>
      </div>
      <div className="crm-barra">
        <button type="button" onClick={gerarTodos} disabled={ocupado}>Gerar códigos de {nomeMes(hoje)} (todos os ativos)</button>
        <a className="btn" href="/#cupons">Ver todos os cupons</a>
        <button type="button" onClick={exportar}>Baixar CSV</button>
      </div>

      {linhas.length === 0 ? (
        busca || fPrograma || fSituacao ? (
          <div className="empty">Nenhum anfitrião com esses filtros.</div>
        ) : (
          <div className="empty">
            Nenhum anfitrião ainda. Quem chega a &quot;Anfitrião ativo&quot;, &quot;Já indicou pessoas&quot; ou &quot;Indicado comprou a imersão&quot; no Funil
            entra aqui sozinho, já com cupons próprios. Também dá para cadastrar em &quot;+ Novo parceiro&quot;.
          </div>
        )
      ) : (
        <div className="tbl-wrap">
          <table className="admin-table">
            <thead>
              <tr><th></th><th></th><th>Parceiro</th><th>Último workshop</th><th>Situação</th><th>Regra</th><th>ICP</th><th>Indicados</th><th>Usaram o cupom</th><th>Foram ao workshop</th><th>Imersões</th><th>Retribuição</th><th>Cupom</th><th></th></tr>
            </thead>
            <tbody>
              {linhas.map((l) => {
                const abre = expandido === l.a.contato_id;
                const inf = contagemInforma(informa.get(l.a.contato_id) || [], hoje);
                return (
                  <Fragment key={l.a.contato_id}>
                    <tr className={`clicavel${l.agr.pendente ? " agr-pendente" : ""}`} onClick={() => setAberto(l.a.contato_id)}
                      title={l.agr.pendente ? `Agradecer esta semana: ${l.agr.novos.length} ${l.agr.novos.length === 1 ? "convidado novo foi" : "convidados novos foram"} ao workshop` : "Abrir a ficha"}>
                      <td className="abre" onClick={(e) => e.stopPropagation()}>
                        <button type="button" aria-expanded={abre} aria-label={`${abre ? "Fechar" : "Ver"} convidados de ${nomeDe(l.a.contato_id)}`}
                          onClick={() => setExpandido(abre ? null : l.a.contato_id)}>{abre ? "▾" : "▸"}</button>
                      </td>
                      <td><span className={`farol ${l.luz}`} title={{ verde: "Presente nos últimos 90 dias", ambar: "Usando convites, sem presente ainda", vermelho: "Ativo sem uso", cinza: "Não ativo" }[l.luz]} /></td>
                      <td><b>{nomeDe(l.a.contato_id)}</b><div className="sub mono">{l.a.base_codigo} · {l.a.programa === "parceiro" ? "Parceiro" : "Cliente que indica"}</div></td>
                      <td>{l.ultimo ? `${dataBR(l.ultimo)}/${l.ultimo.slice(2, 4)}` : <span className="sub">nenhum ainda</span>}</td>
                      <td>{rotulo(SITUACOES, l.a.situacao)}</td>
                      <td className="sub">{descRegra(l.a)}<div>{l.cods.length ? `${l.usados}/${l.cods.length} cupons ${l.a.periodicidade === "mensal" ? "do mês " : ""}usados` : "sem cupons"}</div></td>
                      <td>{icpPontos(l.a)}/5</td>
                      <td>{l.indicados}</td>
                      <td>{l.comCupom}</td>
                      <td>{l.presentes}</td>
                      <td>{l.compras}</td>
                      <td>{l.a.programa === "parceiro" ? rotulo(RETRIBUICOES, l.a.retribuicao) || "a definir" : ""}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        {/* Cupom único no nome do parceiro (vários usos) e, à parte, o pacote numerado da regra dele. */}
                        {l.cupom ? (
                          <>
                            <span className="mono">{l.cupom.codigo}</span>
                            <div className="sub">{d.usosPorCodigo.get(l.cupom.codigo.toLowerCase()) || 0} {(d.usosPorCodigo.get(l.cupom.codigo.toLowerCase()) || 0) === 1 ? "uso" : "usos"}{l.cupom.stripe_criado_em ? "" : " · falta criar no weevoedu.com"}</div>
                            {!l.cupom.stripe_criado_em
                              ? <button type="button" onClick={() => setNoSite(l.cupom)}>Criar no weevoedu.com</button>
                              : <button type="button" onClick={async () => toast((await copyText(linkConvite(l.cupom!.codigo))) ? "Link do convite copiado" : "Não deu para copiar.")}>Copiar link</button>}
                          </>
                        ) : (
                          <button type="button" className="primary" onClick={() => setCriarCupom(l.a.contato_id)}>Criar cupom</button>
                        )}
                        <div>
                          <button type="button" className="linkbtn" onClick={() => setAberto(l.a.contato_id)}
                            title="Pacote numerado da regra do parceiro (Convidados_Nome_01, 02...): gerar e ver na ficha">
                            {l.cods.length ? `Pacote: ${l.usados}/${l.cods.length} usados` : "Gerar pacote numerado"}
                          </button>
                        </div>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <button type="button" disabled={inf.total === 0} onClick={() => setInformar(l.a.contato_id)}
                          title={inf.total ? `Retorno a ${nomeDe(l.a.contato_id)}${inf.turma ? ` sobre a turma de ${diaMes(inf.turma)}` : ""}: ${inf.vieram} de ${inf.total} ${inf.total === 1 ? "convidado veio" : "convidados vieram"}` : "Nenhum convidado ainda"}>
                          Agradecer / Informar ({inf.vieram}/{inf.total})
                        </button>
                        {l.a.agradecido_em && (
                          <div className="sub" title={l.agr.proximo && l.agr.proximo > hoje ? `Próximo agradecimento a partir de ${dataBR(l.agr.proximo)}` : undefined}>
                            agradecido em {dataBR(l.a.agradecido_em)}
                          </div>
                        )}
                      </td>
                    </tr>
                    {abre && (
                      <tr className="sublinha">
                        <td colSpan={14}>
                          {l.meus.length === 0 ? <p className="sub">Nenhum indicado ainda. No Funil, use o botão "Indicados" no card do parceiro.</p> : (
                            <table className="admin-table">
                              <thead><tr><th>Indicado</th><th>Cupom</th><th>Etapa</th><th>Workshop</th></tr></thead>
                              <tbody>
                                {l.meus.map((c) => {
                                  const data = c.edicao_id ? dataEd.get(c.edicao_id) : undefined;
                                  return (
                                    <tr key={c.id}>
                                      <td><b>{c.nome}</b>{c.empresa ? <div className="sub">{c.empresa}</div> : null}</td>
                                      <td className="mono">{c.codigo || <span className="sub">{c.contato_id ? "marcado no Funil" : ""}</span>}</td>
                                      <td>{c.etapa}</td>
                                      <td>{data ? `${dataBR(data)}/${data.slice(2, 4)}` : ""}</td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {criarCupom && (
        <CriarCupomAnfitriao {...ctx} anfitriao={criarCupom} fechar={() => setCriarCupom(null)}
          naoCriadoNoSite={(c) => { setCriarCupom(null); setNoSite(c); }} />
      )}
      {noSite && (
        <NoWeevo {...ctx} cupom={noSite} tipo="anfitriao" parceiro={rotuloNaLP("pacote", nomeDe(donoDoCupom(noSite)))} fechar={() => setNoSite(null)} />
      )}
      {informar && (
        <ModalInforma {...ctx} ponto={d.porId.get(informar)?.nome || nomeDe(informar)} convidados={informa.get(informar) || []}
          telefoneFixo={d.porId.get(informar)?.telefone || ""} aoEnviar={() => registrarAgradecimento(informar)} fechar={() => setInformar(null)} />
      )}
      {novo && <NovoParceiro {...ctx} fechar={() => setNovo(false)} abrir={(id) => { setNovo(false); setAberto(id); }} />}
      {aberto && d.anfitrioes.find((a) => a.contato_id === aberto) && (
        <Ficha {...ctx} a={d.anfitrioes.find((a) => a.contato_id === aberto)!} fechar={() => setAberto(null)} />
      )}
    </>
  );
}

// ---------- regra da parceria (usada no cadastro e na ficha) ----------

type Regra = Pick<Anfitriao, "periodicidade" | "quantidade" | "desconto" | "desconto_extra" | "usos_por_codigo">;

function CamposRegra({ programa, r, set }: { programa: Programa; r: Regra; set: (r: Regra) => void }) {
  const num = (k: keyof Regra, v: string) => set({ ...r, [k]: Math.max(0, Number(v) || 0) });
  return (
    <div className="ficha-grid">
      <label className="f">Frequência
        <select value={r.periodicidade} onChange={(e) => set({ ...r, periodicidade: e.target.value as Regra["periodicidade"] })}>
          <option value="mensal">Todo mês (renova no dia 1)</option>
          <option value="unica">Uma vez só</option>
        </select>
      </label>
      <label className="f">{programa === "parceiro" ? "Cortesias" : "Presentes"} {r.periodicidade === "mensal" ? "por mês" : "no total"}
        <input type="number" min={0} max={100} value={r.quantidade} onChange={(e) => num("quantidade", e.target.value)} />
      </label>
      <label className="f">Desconto de cada um (%)
        <input type="number" min={1} max={100} value={r.desconto} onChange={(e) => num("desconto", e.target.value)} />
      </label>
      {programa === "parceiro" && (
        <label className="f">Passou da cota: desconto (%)
          <input type="number" min={1} max={100} value={r.desconto_extra} onChange={(e) => num("desconto_extra", e.target.value)} />
        </label>
      )}
      <label className="f">Usos por código
        <input type="number" min={1} max={1000} value={r.usos_por_codigo} onChange={(e) => num("usos_por_codigo", e.target.value)} />
      </label>
    </div>
  );
}

// ---------- cadastro em 3 passos ----------

export function NovoParceiro({ d, sb, recarregar, toast, fechar, abrir, inicial }: Ctx & { fechar: () => void; abrir: (id: string) => void; inicial?: string }) {
  const [passo, setPasso] = useState(1);
  const [daBase, setDaBase] = useState(true);
  const [q, setQ] = useState("");
  const [escolhido, setEscolhido] = useState<string | null>(inicial ?? null);
  const [quem, setQuem] = useState({ nome: "", empresa: "", telefone: "", segmento: "", ponto: "" });
  const [programa, setPrograma] = useState<Programa>("parceiro");
  const [motivo, setMotivo] = useState("");
  const [motivacao, setMotivacao] = useState("");
  const [retribuicao, setRetribuicao] = useState("");
  // Começa com o ICP já avaliado no Funil (sugerido pela pesquisa ou confirmado), se houver.
  const icpDoContato = inicial ? d.porId.get(inicial)?.icp : null;
  const [icp, setIcp] = useState({
    icp_relacao: icpDoContato?.icp_relacao === true, icp_carteira: icpDoContato?.icp_carteira === true, icp_ganha_ia: icpDoContato?.icp_ganha_ia === true,
    icp_nao_vende_ia: icpDoContato?.icp_nao_vende_ia === true, icp_viu_workshop: icpDoContato?.icp_viu_workshop === true,
  });
  const [regra, setRegra] = useState<Regra>(regraPadrao("parceiro", d.config));
  const [base, setBase] = useState("");
  const [erro, setErro] = useState("");

  const ja = new Set(d.anfitrioes.map((a) => a.contato_id));
  const usadas = new Set(d.anfitrioes.map((a) => a.base_codigo.toLowerCase()));
  const achados = q.trim().length < 2 ? [] : d.contatos
    .filter((c) => !c.removido_em && !ja.has(c.id) && (c.nome + " " + c.empresa + " " + c.telefone).toLowerCase().includes(q.trim().toLowerCase()))
    .slice(0, 12);
  const pessoa = escolhido ? d.porId.get(escolhido) : null;
  const nomeFinal = daBase ? pessoa?.nome || "" : quem.nome;
  const empresaFinal = daBase ? pessoa?.empresa || "" : quem.empresa;

  function trocarPrograma(p: Programa) {
    setPrograma(p);
    setRegra(regraPadrao(p, d.config));
  }

  function avancar() {
    setErro("");
    if (passo === 1) {
      if (daBase && !escolhido) return setErro("Escolha a pessoa na base, ou mude para \"Cadastrar novo\".");
      if (!daBase && !quem.nome.trim()) return setErro("Preencha o nome.");
      if (!base) setBase(sugerirBase(nomeFinal, empresaFinal, usadas));
    }
    if (passo === 2 && !motivo.trim()) return setErro("Escreva em uma frase por que é parceiro.");
    setPasso(passo + 1);
  }

  async function salvar() {
    setErro("");
    if (!/^[A-Za-z0-9]{2,24}$/.test(base)) return setErro("O nome no código aceita só letras e números, de 2 a 24 caracteres.");
    if (usadas.has(base.toLowerCase())) return setErro("Esse nome no código já é de outro parceiro.");
    if (regra.quantidade < 1) return setErro("A quantidade precisa ser pelo menos 1.");
    const { data, error } = await sb.rpc("cadastrar_parceiro", {
      p_contato_id: daBase ? escolhido : null, p_nome: quem.nome, p_empresa: quem.empresa, p_telefone: quem.telefone,
      p_segmento: quem.segmento, p_ponto: quem.ponto, p_programa: programa, p_base: base, p_motivo: motivo.trim(),
      p_periodicidade: regra.periodicidade, p_quantidade: regra.quantidade, p_desconto: regra.desconto,
      p_desconto_extra: regra.desconto_extra, p_usos: regra.usos_por_codigo,
      p_retribuicao: programa === "parceiro" ? retribuicao : "", p_motivacao: motivacao,
      ...Object.fromEntries(Object.entries(icp).map(([k, v]) => [`p_${k}`, v])),
    });
    if (error) return setErro(erroAmigavel(error));
    await recarregar();
    toast("Parceiro cadastrado. Ative na ficha quando o ICP e o treino estiverem completos.");
    abrir((data as Anfitriao).contato_id);
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="novoParc" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in largo">
        <h2 id="novoParc">Novo parceiro · passo {passo} de 3</h2>
        <ol className="passos">
          <li className={passo === 1 ? "atual" : passo > 1 ? "feito" : ""}>Quem é</li>
          <li className={passo === 2 ? "atual" : passo > 2 ? "feito" : ""}>Por que é parceiro</li>
          <li className={passo === 3 ? "atual" : ""}>Regra da parceria</li>
        </ol>

        {passo === 1 && (
          <>
            <div className="regua">
              <button type="button" className={daBase ? "feito" : ""} aria-pressed={daBase} onClick={() => setDaBase(true)}>Já está na base</button>
              <button type="button" className={!daBase ? "feito" : ""} aria-pressed={!daBase} onClick={() => { setDaBase(false); setEscolhido(null); }}>Cadastrar novo</button>
            </div>
            {daBase ? (
              <>
                <label className="f">Buscar por nome, empresa ou telefone
                  <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setEscolhido(null); }} />
                </label>
                {pessoa ? (
                  <p className="sub">Escolhido: <b>{pessoa.nome}</b>{pessoa.empresa ? ` (${pessoa.empresa})` : ""} · <button type="button" className="linkbtn" onClick={() => setEscolhido(null)}>trocar</button></p>
                ) : achados.length > 0 && (
                  <ul className="hist">
                    {achados.map((c) => (
                      <li key={c.id}><button type="button" className="linkbtn" onClick={() => setEscolhido(c.id)}>{c.nome}{c.empresa ? ` (${c.empresa})` : ""}</button> <span className="sub">{c.ponto_contato || "sem ponto de contato"} · {c.status}</span></li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <div className="ficha-grid">
                <label className="f">Nome *<input autoFocus value={quem.nome} onChange={(e) => setQuem({ ...quem, nome: e.target.value })} /></label>
                <label className="f">Empresa<input value={quem.empresa} onChange={(e) => setQuem({ ...quem, empresa: e.target.value })} /></label>
                <label className="f">Telefone<input inputMode="tel" placeholder="(84) 99999-9999" value={quem.telefone} onChange={(e) => setQuem({ ...quem, telefone: e.target.value })} /></label>
                <label className="f">Segmento<input value={quem.segmento} onChange={(e) => setQuem({ ...quem, segmento: e.target.value })} /></label>
                <label className="f">Ponto de contato
                  <input list="respNovo" value={quem.ponto} onChange={(e) => setQuem({ ...quem, ponto: e.target.value })} />
                  <datalist id="respNovo">{d.responsaveis.map((r) => <option key={r} value={r} />)}</datalist>
                </label>
              </div>
            )}
          </>
        )}

        {passo === 2 && (
          <>
            <label className="f">Programa
              <select value={programa} onChange={(e) => trocarPrograma(e.target.value as Programa)}>
                {PROGRAMAS.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}
              </select>
            </label>
            <label className="f">Por que é parceiro *
              <textarea style={{ minHeight: 60 }} value={motivo} onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ex.: contador com 40 clientes donos de PME, fala com eles todo mês e já viu o workshop" />
            </label>
            {programa === "parceiro" && (
              <fieldset className="icp">
                <legend>ICP do parceiro ({Object.values(icp).filter(Boolean).length}/5). Precisa dos 5 para ficar Ativo</legend>
                {ICP.map((i) => (
                  <label key={i.campo}><input type="checkbox" checked={icp[i.campo]} onChange={(e) => setIcp({ ...icp, [i.campo]: e.target.checked })} /> {i.rotulo}</label>
                ))}
              </fieldset>
            )}
            <label className="f">Motivação
              <select value={motivacao} onChange={(e) => setMotivacao(e.target.value)}>
                <option value="">A descobrir</option><option>Dinheiro</option><option>Status</option><option>Social</option>
              </select>
            </label>
          </>
        )}

        {passo === 3 && (
          <>
            <CamposRegra programa={programa} r={regra} set={setRegra} />
            {programa === "parceiro" && (
              <label className="f">Retribuição
                <select value={retribuicao} onChange={(e) => setRetribuicao(e.target.value)}>
                  <option value="">A definir</option>
                  {RETRIBUICOES.map((r) => <option key={r.valor} value={r.valor}>{r.rotulo}</option>)}
                </select>
              </label>
            )}
            <label className="f">Nome no código (gerado do nome da empresa; só letras e números)
              <input value={base} onChange={(e) => setBase(e.target.value.replace(/[^A-Za-z0-9]/g, ""))} maxLength={24} />
            </label>
            <p className="sub">
              Códigos: <b className="mono">{`Convidados_${base || "Nome"}_01`}</b>, <span className="mono">{`Convidados_${base || "Nome"}_02`}</span>...
              Regra: {descRegra({ ...regra, programa })}.
            </p>
          </>
        )}

        {erro && <p className="err" role="alert">{erro}</p>}
        <div className="novo-actions">
          {passo > 1 && <button type="button" onClick={() => setPasso(passo - 1)}>Voltar</button>}
          {passo < 3 ? <button type="button" className="primary" onClick={avancar}>Continuar</button> : <button type="button" className="primary" onClick={salvar}>Cadastrar parceiro</button>}
          <button type="button" onClick={fechar}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}

// ---------- ficha ----------

export function Ficha({ d, sb, admin, recarregar, toast, nomeDe, irPara, a, fechar }: Ctx & { a: Anfitriao; fechar: () => void }) {
  const hoje = hojeSP();
  const mes = mesDe(hoje);
  const [f, setF] = useState<Anfitriao>(a);
  const [salvando, setSalvando] = useState(false);
  const contato = d.porId.get(a.contato_id);
  const cods = d.codigos.filter((c) => c.anfitriao_id === a.contato_id).sort((x, y) => y.numero - x.numero);
  const atuais = cods.filter((c) => (a.periodicidade === "unica" || c.mes === mes) && c.situacao !== "expirado").sort((x, y) => x.numero - y.numero);
  const meus = d.convidados.filter((c) => c.anfitriao_id === a.contato_id);
  const minhas = d.comissoes.filter((c) => c.anfitriao_id === a.contato_id);
  const proxima = d.edicoes.find((e) => e.data >= hoje) || null;
  const livresParaKit = atuais.filter((c) => c.situacao === "livre" || c.situacao === "enviado");
  const kit = livresParaKit.length ? kitDoMes(contato?.nome || "", f, livresParaKit, proxima, hoje) : "";
  const set = <K extends keyof Anfitriao>(k: K, v: Anfitriao[K]) => setF((x) => ({ ...x, [k]: v }));
  const icpOk = ICP.every((i) => f[i.campo]);

  async function salvar() {
    // O ICP só é exigido para passar a Ativo à mão. Quem já está Ativo (ex.: cadastro criado pelo cupom do card) salva normalmente.
    if (a.programa === "parceiro" && f.situacao === "ativo" && a.situacao !== "ativo" && !icpOk) return toast("Marque os 5 critérios do ICP antes de deixar o parceiro como Ativo.");
    setSalvando(true);
    const { contato_id, criado_em, ...campos } = f;
    void criado_em;
    // Cadastro criado sozinho (migração 0025): salvar a ficha confirma a regra; a pendência some quando "Por que é
    // parceiro" e a retribuição estiverem preenchidos.
    if (a.cadastro_pendente) campos.cadastro_pendente = faltasDoCadastro({ ...f, cadastro_pendente: true }).some((x) => x !== "regra da parceria");
    const { error } = await sb.from("anfitrioes").update({ ...campos, treino_em: campos.treino_em || null }).eq("contato_id", contato_id);
    setSalvando(false);
    if (error) return toast(erroAmigavel(error));
    await recarregar();
    toast("Ficha salva");
  }

  async function rpc(nome: "gerar_codigos" | "codigo_extra", aviso: (data: unknown) => string) {
    const { data, error } = await sb.rpc(nome, { p_anfitriao: a.contato_id });
    if (error) return toast(erroAmigavel(error));
    const lp = await enviarParaLP();
    await recarregar();
    toast(`${aviso(data)} · ${lp}`);
  }

  async function marcarLP(c: Codigo, criado: boolean) {
    const { error } = await sb.from("codigos").update({ stripe_criado_em: criado ? new Date().toISOString() : null, stripe_erro: null }).eq("codigo", c.codigo);
    if (error) return toast(erroAmigavel(error));
    await recarregar();
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="fichaAnf" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in largo">
        <h2 id="fichaAnf">{nomeDe(a.contato_id)}</h2>
        <p className="sub">
          {a.programa === "parceiro" ? "Parceiro" : "Cliente que indica"} · nome no código <b className="mono">{a.base_codigo}</b>
          {contato?.telefone ? ` · ${contato.telefone}` : ""}{contato?.ponto_contato ? ` · ponto de contato: ${contato.ponto_contato}` : ""}
        </p>
        {faltasDoCadastro(a).length > 0 && (
          <p className="alert" role="status">
            Cadastro criado sozinho quando o cupom foi usado. Para completar: {faltasDoCadastro(a).join(", ")}. Confira os campos e salve.
          </p>
        )}

        <label className="f">Por que é parceiro
          <textarea style={{ minHeight: 50 }} value={f.motivo_parceria} onChange={(e) => set("motivo_parceria", e.target.value)} />
        </label>

        <div className="ficha-grid">
          <label className="f">Situação
            <select value={f.situacao} onChange={(e) => set("situacao", e.target.value as Anfitriao["situacao"])}>
              {SITUACOES.map((s) => <option key={s.valor} value={s.valor}>{s.rotulo}</option>)}
            </select>
          </label>
          {a.programa === "parceiro" && (
            <label className="f">Retribuição
              <select value={f.retribuicao || ""} onChange={(e) => set("retribuicao", (e.target.value || null) as Anfitriao["retribuicao"])}>
                <option value="">A definir</option>
                {RETRIBUICOES.map((r) => <option key={r.valor} value={r.valor}>{r.rotulo}</option>)}
              </select>
            </label>
          )}
          <label className="f">Motivação
            <select value={f.motivacao || ""} onChange={(e) => set("motivacao", e.target.value || null)}>
              <option value="">A descobrir</option><option>Dinheiro</option><option>Status</option><option>Social</option>
            </select>
          </label>
          <label className="f">Onda
            <select value={f.onda} onChange={(e) => set("onda", e.target.value)}>
              <option value="">Sem onda</option><option value="1">Onda 1</option><option value="2">Onda 2</option><option value="Qualificar">Qualificar</option>
            </select>
          </label>
          <label className="f">Responsável na Weevo
            <input list="respList" value={f.responsavel} onChange={(e) => set("responsavel", e.target.value)} />
            <datalist id="respList">{d.responsaveis.map((r) => <option key={r} value={r} />)}</datalist>
          </label>
          <label className="f">Treino de 20 min feito em
            <input type="date" value={f.treino_em || ""} onChange={(e) => set("treino_em", e.target.value || null)} />
          </label>
        </div>

        <h3>Regra da parceria</h3>
        <CamposRegra programa={a.programa} r={f} set={(r) => setF((x) => ({ ...x, ...r }))} />
        <p className="sub">Vale para os próximos códigos. Os já gerados não mudam.</p>

        {a.programa === "parceiro" && (
          <fieldset className="icp">
            <legend>ICP do parceiro ({ICP.filter((i) => f[i.campo]).length}/5){!icpOk ? ": precisa dos 5 para ficar Ativo" : ""}</legend>
            {ICP.map((i) => (
              <label key={i.campo}><input type="checkbox" checked={f[i.campo]} onChange={(e) => set(i.campo, e.target.checked)} /> {i.rotulo}</label>
            ))}
          </fieldset>
        )}

        <div className="ficha-grid">
          <label className="f">Nomes escolhidos no treino
            <textarea style={{ minHeight: 50 }} value={f.nomes_treino} onChange={(e) => set("nomes_treino", e.target.value)} />
          </label>
          <label className="f">Acordos especiais
            <textarea style={{ minHeight: 50 }} value={f.acordos} onChange={(e) => set("acordos", e.target.value)} />
          </label>
          <label className="f">Notas
            <textarea style={{ minHeight: 50 }} value={f.notas} onChange={(e) => set("notas", e.target.value)} />
          </label>
        </div>
        <div className="novo-actions">
          <button type="button" className="primary" onClick={salvar} disabled={salvando}>Salvar ficha</button>
          {a.programa === "parceiro" && <span className="sub">Vagas do sócio conquistadas: <b>{vagasSocio(a, d.convidados)}</b> (1 a cada 3 donos presentes)</span>}
        </div>

        <h3>Códigos {a.periodicidade === "mensal" ? `de ${nomeMes(hoje)}` : ""}</h3>
        <div className="novo-actions">
          <button type="button" onClick={() => rpc("gerar_codigos", () => "Códigos gerados")}>{a.periodicidade === "mensal" ? `Gerar códigos de ${nomeMes(hoje)}` : "Gerar os códigos"}</button>
          <button type="button" onClick={() => rpc("codigo_extra", (c) => `Código extra: ${(c as Codigo).codigo} (${(c as Codigo).desconto}%)`)}>
            + Código extra ({a.desconto_extra}%)
          </button>
          {kit && <button type="button" onClick={async () => toast((await copyText(kit)) ? "Kit copiado. Cole no WhatsApp do parceiro." : "Não deu para copiar.")}>Copiar kit</button>}
        </div>
        {cods.length === 0 ? <p className="sub">Nenhum código ainda. O parceiro precisa estar Ativo.</p> : (
          <div className="tbl-wrap">
            <table className="admin-table">
              <thead><tr><th>Código</th><th>Validade</th><th>Desconto</th><th>Situação</th><th>Landing page</th><th>Convidado</th></tr></thead>
              <tbody>
                {cods.map((c) => {
                  const conv = d.convidados.find((x) => x.codigo === c.codigo);
                  return (
                    <tr key={c.codigo}>
                      <td><span className="mono"><b>{c.codigo}</b></span> <button type="button" className="linkbtn" onClick={async () => toast((await copyText(c.codigo)) ? "Código copiado" : "Não deu para copiar.")}>Copiar</button></td>
                      <td>{c.mes ? `fim de ${nomeMes(c.mes)}` : "sem validade"}</td>
                      <td>{c.desconto}%{c.extra ? " · extra" : ""}</td>
                      <td>{c.situacao}</td>
                      <td>
                        {c.stripe_criado_em ? "criado" : c.situacao === "expirado" ? "" : "pendente"}{" "}
                        {admin && c.situacao !== "expirado" && (
                          <button type="button" className="linkbtn" onClick={() => marcarLP(c, !c.stripe_criado_em)}>{c.stripe_criado_em ? "desmarcar" : "marcar criado"}</button>
                        )}
                        {c.stripe_erro && <div className="err">{c.stripe_erro}</div>}
                      </td>
                      <td>{conv ? conv.nome : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {kit && (
          <details>
            <summary className="linkbtn">Ver o kit</summary>
            <div className="preview" dangerouslySetInnerHTML={{ __html: waHtml(kit) }} />
          </details>
        )}

        <h3>Convidados ({meus.length})</h3>
        {meus.length === 0 ? <p className="sub">Nenhum indicado ainda. No Funil, use o botão "Indicados" no card do parceiro.</p> : (
          <ul className="hist">
            {meus.map((c) => <li key={c.id}>{c.nome}{c.empresa ? ` (${c.empresa})` : ""} · <b>{c.etapa}</b>{c.codigo ? ` · ${c.codigo}` : ""}</li>)}
          </ul>
        )}
        <button type="button" className="linkbtn" onClick={() => { fechar(); irPara("convidados", a.contato_id); }}>Ver na aba Convidados</button>

        {a.programa === "parceiro" && (
          <>
            <h3>Retribuições</h3>
            {minhas.length === 0 ? <p className="sub">Nenhuma ainda.</p> : (
              <ul className="hist">
                {minhas.map((c) => <li key={c.id}>{d.convidados.find((x) => x.id === c.convidado_id)?.nome} · {c.tipo === "matricula" ? "1 matrícula da equipe" : reais(Number(c.valor))} · {c.status}</li>)}
              </ul>
            )}
          </>
        )}

        <div className="novo-actions"><button type="button" onClick={fechar}>Fechar</button></div>
      </div>
    </div>
  );
}

// Cria o cupom único do anfitrião (Convidados_Nome_Sobrenome, vários usos) e envia na hora ao weevoedu.com.
// Se o envio automático não funcionar, abre a criação à mão.
// interessado: card "Interessado em parceria" do Funil (migração 0025). O cupom fica no nome do contato, sem cadastro de
// parceiro; quando alguém usar, o dono vira parceiro ativo e o convidado conta como indicado dele.
export function CriarCupomAnfitriao({ sb, recarregar, toast, nomeDe, anfitriao, fechar, naoCriadoNoSite, interessado = false }: Ctx & {
  anfitriao: string; fechar: () => void; naoCriadoNoSite: (c: CupomAnfitriao) => void; interessado?: boolean;
}) {
  const nome = nomeDe(anfitriao);
  const [codigo, setCodigo] = useState(sugerirCupomAnfitriao(nome));
  const [desconto, setDesconto] = useState(100);
  const [limite, setLimite] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");

  async function criar() {
    setErro("");
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(codigo.trim())) return setErro("O código aceita letras, números, _ e -, de 3 a 40 caracteres.");
    const max = limite.trim() ? Number(limite) : null;
    if (max != null && !(max >= 1)) return setErro("O limite precisa ser 1 ou mais, ou fique em branco para não ter limite.");
    setOcupado(true);
    let c: CupomAnfitriao;
    let religados = 0;
    if (interessado) {
      const r = await fetch("/api/parceiros/cupom-interessado", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contato_id: anfitriao, codigo: codigo.trim(), desconto, max_usos: max }),
      }).catch(() => null);
      const res = r ? await r.json().catch(() => ({})) : {};
      if (!res.ok) { setOcupado(false); return setErro(r ? erroAmigavel(res.erro) : "Sem conexão com o servidor. Tente de novo."); }
      c = res.cupom as CupomAnfitriao;
      religados = res.convidados || 0;
    } else {
      const { data, error } = await sb.rpc("criar_cupom_anfitriao", { p_anfitriao: anfitriao, p_codigo: codigo.trim(), p_desconto: desconto, p_max_usos: max });
      if (error) { setOcupado(false); return setErro(erroAmigavel(error)); }
      c = data as CupomAnfitriao;
    }
    const lp = await enviarParaLP();
    await recarregar();
    setOcupado(false);
    // O código já tinha sido usado (estava em "Anfitriões não identificados"): quem usou já virou indicado do dono.
    const extra = religados ? ` ${religados} ${religados === 1 ? "pessoa que já tinha usado agora conta" : "pessoas que já tinham usado agora contam"} como indicado de ${nome.split(" ")[0]}.` : "";
    if (lp !== LP_OK) {
      toast(`Cupom ${c.codigo} criado no CRM. Falta criar no weevoedu.com.${extra}`);
      return naoCriadoNoSite(c);
    }
    toast(`Cupom ${c.codigo} criado no CRM e no weevoedu.com.${extra}`);
    fechar();
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="criarCupAnf" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in">
        <h2 id="criarCupAnf">Cupom de {nome}</h2>
        {interessado ? (
          <p className="sub">
            Um cupom só, no nome de {nome.split(" ")[0]}, para repassar a quem quiser convidar. Não precisa de cadastro de
            parceiro agora: quando alguém usar no weevoedu.com, {nome.split(" ")[0]} vira parceiro ativo, o convidado conta
            como indicado dele e o que faltar no cadastro aparece nas Pendências do Painel.
          </p>
        ) : (
          <p className="sub">
            Um cupom só, no nome de {nome.split(" ")[0]}, para repassar a quem quiser convidar. Quem usar no weevoedu.com vira
            convidado dele e conta na aba Anfitriões e no agradecimento. O pacote numerado continua à parte, na ficha.
          </p>
        )}
        <label className="f">Código
          <input className="mono" value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\s+/g, "_"))} />
        </label>
        <div className="ficha-grid">
          <label className="f">Desconto (%)
            <input type="number" min={1} max={100} value={desconto} onChange={(e) => setDesconto(Math.min(100, Math.max(1, Number(e.target.value) || 1)))} />
          </label>
          <label className="f">Limite de usos
            <input type="number" min={1} placeholder="sem limite" value={limite} onChange={(e) => setLimite(e.target.value)} />
          </label>
        </div>
        <p className="sub">Sem validade. Deixe o limite em branco para não ter limite de usos.</p>
        {erro && <p className="err" role="alert">{erro}</p>}
        <div className="novo-actions">
          <button type="button" className="primary" onClick={criar} disabled={ocupado}>{ocupado ? "Criando…" : "Criar cupom"}</button>
          <button type="button" onClick={fechar}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
