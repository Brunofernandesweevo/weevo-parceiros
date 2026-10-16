"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { dataBR, linhasPontos, rotuloNaLP, type CupomPonto, type LinhaPonto, type UsoPonto } from "@/lib/parceiros";
import { cleanEmpresa, msgAgradecimentoVarios } from "@/lib/regras";
import { baixarCSV, copyText } from "@/lib/navegador";
import { erroAmigavel, type Ctx } from "./Crm";
import { LP_OK, enviarParaLP } from "./Anfitrioes";
import ModalAgradecer from "../ModalAgradecer";

const dataCurta = (d: string | null) => (d ? `${dataBR(d)}/${d.slice(2, 4)}` : "");
const PAGINA_CUPOM = "https://weevoedu.com/cupom";
const linkConvite = (codigo: string) => `https://weevoedu.com/convite-exclusivo?cupom=${encodeURIComponent(codigo)}`;

// Atalhos do filtro de período (datas AAAA-MM-DD no horário de Brasília).
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
function atalho(qual: string): { de: string; ate: string } {
  const h = hoje();
  const [a, m] = h.split("-").map(Number);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  if (qual === "mes") return { de: `${h.slice(0, 7)}-01`, ate: h };
  if (qual === "mes_passado") return { de: iso(new Date(Date.UTC(a, m - 2, 1))), ate: iso(new Date(Date.UTC(a, m - 1, 0))) };
  if (qual === "30") return { de: iso(new Date(Date.parse(h) - 29 * 864e5)), ate: h };
  if (qual === "90") return { de: iso(new Date(Date.parse(h) - 89 * 864e5)), ate: h };
  if (qual === "ano") return { de: `${a}-01-01`, ate: h };
  return { de: "", ate: "" };
}

// O cupom atual do ponto de contato (o único; os numerados antigos ficam só no histórico).
const cupomAtual = (l: LinhaPonto) => l.cupons.find((c) => !/_\d{2,}$/.test(c.codigo)) || null;

// Seção "Pontos de contato" da aba Parceiros: cada pessoa do time com quem ela convidou, quantos usaram o cupom
// e foram ao workshop (em qualquer período), agradecimento de uma vez e o cupom no nome dela.
export default function PontosContato(ctx: Ctx) {
  const { d, sb, toast } = ctx;
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  // Convidados marcados para o agradecimento, por ponto de contato. Sem escolha: todos que foram ao workshop.
  const [marcados, setMarcados] = useState<Record<string, Set<string>>>({});
  const [agradecer, setAgradecer] = useState<LinhaPonto | null>(null);
  const [criarPara, setCriarPara] = useState<string | null>(null);
  // Cupom aberto na janela "Criar no weevoedu.com" (criação à mão, enquanto a automática não está ligada).
  const [noSite, setNoSite] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState({ qual: "", de: "", ate: "" });
  const [usos, setUsos] = useState<UsoPonto[]>([]);

  // Quem usou cada cupom no weevoedu.com. Recarrega junto com o resto do CRM (botão Atualizar).
  useEffect(() => {
    let vivo = true;
    (async () => {
      const out: UsoPonto[] = [];
      for (let de = 0; ; de += 1000) {
        const { data, error } = await sb.from("usos_cupom").select("chave, codigo, nome, empresa, whatsapp, situacao, turma, usado_em").order("id").range(de, de + 999);
        if (error) break;
        out.push(...((data as UsoPonto[]) || []));
        if (!data || data.length < 1000) break;
      }
      if (vivo) setUsos(out);
    })();
    return () => { vivo = false; };
  }, [sb, d]);

  // Códigos que já têm dono (anfitriões e cortesias): não entram como "parecidos" com o nome de alguém.
  const conhecidos = useMemo(() => new Set([...d.codigos.map((c) => c.codigo.toLowerCase()), ...d.avulsos.map((c) => c.codigo.toLowerCase())]), [d.codigos, d.avulsos]);
  const todas = useMemo(
    () => linhasPontos(d.contatos, d.cuponsPonto, d.responsaveis, d.turmaDoCupom, d.veioEm, usos, conhecidos, { de: periodo.de, ate: periodo.ate }),
    [d.contatos, d.cuponsPonto, d.responsaveis, d.turmaDoCupom, d.veioEm, usos, conhecidos, periodo.de, periodo.ate],
  );
  const linhas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return todas;
    return todas.filter((l) => l.ponto.toLowerCase().includes(q) || l.convidados.some((c) => `${c.nome} ${c.empresa} ${c.cupom}`.toLowerCase().includes(q)));
  }, [todas, busca]);
  const filtrando = !!(periodo.de || periodo.ate);
  const total = linhas.reduce((s, l) => s + l.convidados.length, 0);

  const escolhidos = (l: LinhaPonto) => {
    const m = marcados[l.ponto];
    return l.convidados.filter((c) => c.veio && (!m || m.has(c.id)));
  };
  function marcar(l: LinhaPonto, id: string, sim: boolean) {
    const atual = new Set(escolhidos(l).map((c) => c.id));
    if (sim) atual.add(id); else atual.delete(id);
    setMarcados((m) => ({ ...m, [l.ponto]: atual }));
  }

  function exportar() {
    const sufixo = filtrando ? `-${periodo.de || "inicio"}-a-${periodo.ate || hoje()}` : "";
    baixarCSV(`pontos-de-contato${sufixo}.csv`,
      ["Ponto de contato", "Convidado", "Empresa", "Cupom", "Etapa", "Usou o cupom", "Foi ao workshop", "Data", "Alerta"],
      linhas.flatMap((l) => l.convidados.map((c) => [l.ponto, c.nome, cleanEmpresa(c.empresa), c.cupom, c.status, c.inscrito ? "sim" : "não", c.veio ? "sim" : "não", dataCurta(c.quando), c.alerta || ""])));
  }

  return (
    <>
      <div className="crm-barra">
        <input type="search" placeholder="Buscar ponto de contato, convidado ou cupom" aria-label="Buscar ponto de contato" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select aria-label="Período" value={periodo.qual} onChange={(e) => setPeriodo({ qual: e.target.value, ...atalho(e.target.value) })}>
          <option value="">Todo o período</option>
          <option value="mes">Este mês</option>
          <option value="mes_passado">Mês passado</option>
          <option value="30">Últimos 30 dias</option>
          <option value="90">Últimos 90 dias</option>
          <option value="ano">Este ano</option>
          <option value="outro">Escolher datas</option>
        </select>
        {periodo.qual === "outro" && (
          <>
            <label className="mini">De <input type="date" value={periodo.de} onChange={(e) => setPeriodo({ ...periodo, de: e.target.value })} /></label>
            <label className="mini">até <input type="date" value={periodo.ate} onChange={(e) => setPeriodo({ ...periodo, ate: e.target.value })} /></label>
          </>
        )}
        <button type="button" onClick={exportar}>Baixar CSV</button>
      </div>
      <p className="sub">
        {filtrando
          ? `De ${periodo.de ? dataCurta(periodo.de) : "o início"} até ${dataCurta(periodo.ate || hoje())}: ${total} ${total === 1 ? "convidado" : "convidados"} de ${linhas.length} ${linhas.length === 1 ? "ponto de contato" : "pontos de contato"}. Conta pela data do workshop ou, sem ela, pelo dia em que usou o cupom.`
          : "Quem convidou alguém que foi ao workshop mais recentemente aparece primeiro. Clique na linha para ver os convidados e escolher quem entra no agradecimento."}
      </p>

      {linhas.length === 0 ? (
        <div className="empty">{filtrando ? "Ninguém convidado nesse período." : "Nenhum ponto de contato encontrado."}</div>
      ) : (
        <div className="tbl-wrap">
          <table className="admin-table">
            <thead>
              <tr><th></th><th>Ponto de contato</th><th>Último workshop</th><th>Convidados</th><th>Usaram o cupom</th><th>Foram ao workshop</th><th>Cupom</th><th></th></tr>
            </thead>
            <tbody>
              {linhas.map((l) => {
                const abre = aberto === l.ponto;
                const nAgr = escolhidos(l).length;
                const cupom = cupomAtual(l);
                const alertas = l.convidados.filter((c) => c.alerta).length;
                return (
                  <Fragment key={l.ponto}>
                    <tr className="clicavel" onClick={() => setAberto(abre ? null : l.ponto)}>
                      <td className="abre"><button type="button" aria-expanded={abre} aria-label={`${abre ? "Fechar" : "Ver"} convidados de ${l.ponto}`}>{abre ? "▾" : "▸"}</button></td>
                      <td><b>{l.ponto}</b>{alertas > 0 && <div><span className="chip alerta" title="Códigos usados com nome parecido com o desta pessoa">{alertas} com código diferente</span></div>}</td>
                      <td>{dataCurta(l.ultimo) || <span className="sub">nenhum ainda</span>}</td>
                      <td className="num">{l.convidados.length}</td>
                      <td className="num">{l.inscritos}</td>
                      <td className="num">{l.foram}</td>
                      <td>
                        {cupom
                          ? <><span className="mono">{cupom.codigo}</span><div className="sub">{l.usosCupom} {l.usosCupom === 1 ? "uso" : "usos"}{cupom.stripe_criado_em ? "" : " · falta criar no weevoedu.com"}</div></>
                          : <span className="sub">sem cupom</span>}
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="acoes" style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                          <button type="button" disabled={nAgr === 0} onClick={() => setAgradecer(l)}
                            title={nAgr ? `Agradecer ${l.ponto} por ${nAgr} ${nAgr === 1 ? "convidado" : "convidados"} que foram ao workshop` : "Nenhum convidado foi ao workshop ainda"}>
                            Agradecer{nAgr ? ` (${nAgr})` : ""}
                          </button>
                          {!cupom ? <button type="button" onClick={() => setCriarPara(l.ponto)}>Criar cupom</button>
                            : !cupom.stripe_criado_em ? <button type="button" onClick={() => setNoSite(cupom.codigo)}>Criar no weevoedu.com</button>
                            : <button type="button" onClick={async () => toast((await copyText(linkConvite(cupom.codigo))) ? "Link do convite copiado" : "Não deu para copiar.")}>Copiar link</button>}
                        </div>
                      </td>
                    </tr>
                    {abre && (
                      <tr className="sublinha">
                        <td colSpan={8}>
                          <div className="sublista">
                            {l.convidados.length === 0 ? <p className="sub">Ninguém convidado{filtrando ? " nesse período" : " ainda"}.</p> : (
                              <table className="admin-table">
                                <thead>
                                  <tr><th>Agradecer</th><th>Convidado</th><th>Cupom</th><th>Etapa</th><th>Data</th></tr>
                                </thead>
                                <tbody>
                                  {l.convidados.map((c) => (
                                    <tr key={c.id}>
                                      <td>
                                        {c.veio && (
                                          <input type="checkbox" style={{ width: "auto" }} aria-label={`Incluir ${c.nome} no agradecimento`}
                                            checked={escolhidos(l).some((x) => x.id === c.id)} onChange={(e) => marcar(l, c.id, e.target.checked)} />
                                        )}
                                      </td>
                                      <td><b>{c.nome}</b>{cleanEmpresa(c.empresa) ? <div className="sub">{cleanEmpresa(c.empresa)}</div> : null}</td>
                                      <td>
                                        <span className="mono">{c.cupom}</span>
                                        {c.alerta && <div><span className="chip alerta" title={c.alerta}>código diferente</span> <span className="sub">{c.alerta}</span></div>}
                                      </td>
                                      <td>{c.status}</td>
                                      <td>{dataCurta(c.quando)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                            {cupom && (
                              <div className="acoes">
                                <span className="sub">Cupom <b className="mono">{cupom.codigo}</b> · {cupom.desconto}% · {cupom.max_usos == null ? "sem limite de usos" : `até ${cupom.max_usos} usos`} · {cupom.stripe_criado_em ? "criado no weevoedu.com" : "ainda não criado no weevoedu.com"}</span>
                                <button type="button" className="linkbtn" onClick={async () => toast((await copyText(cupom.codigo)) ? "Código copiado" : "Não deu para copiar.")}>Copiar código</button>
                                <button type="button" className="linkbtn" onClick={async () => toast((await copyText(linkConvite(cupom.codigo))) ? "Link do convite copiado" : "Não deu para copiar.")}>Copiar link do convite</button>
                                {!cupom.stripe_criado_em && <button type="button" className="linkbtn" onClick={() => setNoSite(cupom.codigo)}>Criar no weevoedu.com</button>}
                              </div>
                            )}
                          </div>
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

      {agradecer && (
        <ModalAgradecer
          para={agradecer.ponto}
          telefone=""
          texto={msgAgradecimentoVarios(agradecer.ponto, escolhidos(agradecer), agradecer.foram)}
          toast={toast}
          fechar={() => setAgradecer(null)}
        />
      )}
      {criarPara && (
        <CriarCupom {...ctx} ponto={criarPara} fechar={() => setCriarPara(null)}
          naoCriadoNoSite={(codigo) => { setCriarPara(null); setAberto(criarPara); setNoSite(codigo); }} />
      )}
      {noSite && d.cuponsPonto.some((c) => c.codigo === noSite) && (
        <NoWeevo {...ctx} cupom={d.cuponsPonto.find((c) => c.codigo === noSite)!} parceiro={rotuloNaLP("ponto", d.cuponsPonto.find((c) => c.codigo === noSite)!.ponto_contato)} fechar={() => setNoSite(null)} />
      )}
    </>
  );
}

// Criação à mão na página weevoedu.com/cupom (que não aceita dados pelo link): mostra cada campo pronto para copiar,
// na ordem do formulário, e marca o cupom como criado no CRM depois.
export function NoWeevo({ cupom, parceiro, tipo = "ponto", recarregar, toast, fechar }: Ctx & {
  cupom: Pick<CupomPonto, "codigo" | "desconto" | "max_usos">; parceiro: string; tipo?: "ponto" | "anfitriao"; fechar: () => void;
}) {
  const [ocupado, setOcupado] = useState(false);
  const copiar = async (v: string, o: string) => toast((await copyText(v)) ? `${o} copiado` : "Não deu para copiar. Tente de novo.");

  async function marcar() {
    setOcupado(true);
    const r = await fetch("/api/parceiros/cupom-ponto", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codigos: [cupom.codigo], criado: true, tipo }),
    }).catch(() => null);
    const res = r ? await r.json().catch(() => ({})) : {};
    setOcupado(false);
    if (!res.ok) return toast("Não consegui marcar. Tente de novo.");
    await recarregar();
    toast("Cupom marcado como criado");
    fechar();
  }

  const campos: [string, string][] = [
    ["Código", cupom.codigo],
    ["Parceiro", parceiro],
    ["Desconto", String(cupom.desconto)],
  ];
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="noWeevo" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in largo">
        <h2 id="noWeevo">Criar no weevoedu.com</h2>
        <p className="sub">
          A criação automática ainda não está ligada do lado do weevoedu.com. Abra a página de cupons (pede a senha
          interna), clique em &quot;Novo cupom&quot; e preencha com os dados abaixo. Depois volte aqui e marque como criado.
        </p>
        <div className="novo-actions">
          <a className="btn primary" href={PAGINA_CUPOM} target="_blank" rel="noopener">Abrir weevoedu.com/cupom</a>
        </div>
        <table className="admin-table" style={{ marginTop: 10 }}>
          <tbody>
            {campos.map(([rotulo, valor]) => (
              <tr key={rotulo}>
                <th>{rotulo}</th>
                <td className="mono">{valor}</td>
                <td><button type="button" className="linkbtn" onClick={() => copiar(valor, rotulo)}>Copiar</button></td>
              </tr>
            ))}
            <tr><th>Tipo</th><td>% de desconto</td><td></td></tr>
            <tr>
              <th>Máx. usos</th>
              {cupom.max_usos == null ? <><td>deixe em branco (sem limite)</td><td></td></> : (
                <><td className="mono">{cupom.max_usos}</td><td><button type="button" className="linkbtn" onClick={() => copiar(String(cupom.max_usos), "Máx. usos")}>Copiar</button></td></>
              )}
            </tr>
          </tbody>
        </table>
        <div className="novo-actions">
          <button type="button" className="primary" onClick={marcar} disabled={ocupado}>{ocupado ? "Marcando…" : "Já criei, marcar como criado"}</button>
          <button type="button" onClick={fechar}>Fazer depois</button>
        </div>
      </div>
    </div>
  );
}

// Cria o cupom único do ponto de contato (Convidados_Nome_Sobrenome) e envia na hora ao weevoedu.com.
// Se o envio automático falhar, passa direto para a criação à mão.
function CriarCupom({ sb, recarregar, toast, ponto, fechar, naoCriadoNoSite }: Ctx & { ponto: string; fechar: () => void; naoCriadoNoSite: (codigo: string) => void }) {
  const [desconto, setDesconto] = useState(100);
  const [limite, setLimite] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");

  async function criar() {
    setErro("");
    const max = limite.trim() ? Number(limite) : null;
    if (max != null && !(max >= 1)) return setErro("O limite precisa ser 1 ou mais, ou fique em branco para não ter limite.");
    setOcupado(true);
    const { data, error } = await sb.rpc("criar_cupom_ponto", { p_ponto: ponto, p_desconto: desconto, p_max_usos: max });
    if (error) { setOcupado(false); return setErro(erroAmigavel(error)); }
    const codigo = (data as CupomPonto).codigo;
    const lp = await enviarParaLP();
    await recarregar();
    setOcupado(false);
    if (lp !== LP_OK) {
      toast(`Cupom ${codigo} criado no CRM. Falta criar no weevoedu.com.`);
      return naoCriadoNoSite(codigo);
    }
    toast(`Cupom ${codigo} criado no CRM e no weevoedu.com`);
    fechar();
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="criarCupPonto" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in">
        <h2 id="criarCupPonto">Cupom de {ponto}</h2>
        <p className="sub">
          Um cupom só, no nome de {ponto}. {ponto.split(" ")[0]} repassa a quem quiser convidar, e quando a pessoa se
          inscreve no weevoedu.com o CRM registra quem usou.
        </p>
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
