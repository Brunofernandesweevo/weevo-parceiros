"use client";

import { Fragment, useMemo, useState } from "react";
import { dataBR, linhasPontos, type CupomPonto, type LinhaPonto } from "@/lib/parceiros";
import { cleanEmpresa, msgAgradecimentoVarios } from "@/lib/regras";
import { baixarCSV, copyText } from "@/lib/navegador";
import { erroAmigavel, type Ctx } from "./Crm";
import { enviarParaLP } from "./Anfitrioes";
import ModalAgradecer from "../ModalAgradecer";

const dataCurta = (d: string | null) => (d ? `${dataBR(d)}/${d.slice(2, 4)}` : "");

// Seção "Pontos de contato" da aba Parceiros: cada pessoa do time com quem ela convidou,
// quantos usaram o cupom e foram ao workshop, agradecimento de uma vez e cupons numerados no nome dela.
export default function PontosContato(ctx: Ctx) {
  const { d, toast, nomeDe } = ctx;
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  // Convidados marcados para o agradecimento, por ponto de contato. Sem escolha: todos que foram ao workshop.
  const [marcados, setMarcados] = useState<Record<string, Set<string>>>({});
  const [agradecer, setAgradecer] = useState<LinhaPonto | null>(null);
  const [criarPara, setCriarPara] = useState<string | null>(null);

  const todas = useMemo(
    () => linhasPontos(d.contatos, d.cuponsPonto, d.responsaveis, d.turmaDoCupom, d.veioEm),
    [d.contatos, d.cuponsPonto, d.responsaveis, d.turmaDoCupom, d.veioEm],
  );
  const linhas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return todas;
    return todas.filter((l) => l.ponto.toLowerCase().includes(q) || l.convidados.some((c) => `${c.nome} ${c.empresa} ${c.cupom}`.toLowerCase().includes(q)));
  }, [todas, busca]);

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
    baixarCSV(`pontos-de-contato-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Ponto de contato", "Convidado", "Empresa", "Cupom", "Etapa", "Usou o cupom", "Foi ao workshop", "Data do workshop"],
      linhas.flatMap((l) => l.convidados.map((c) => [l.ponto, c.nome, cleanEmpresa(c.empresa), c.cupom, c.status, c.inscrito ? "sim" : "não", c.veio ? "sim" : "não", dataCurta(c.data)])));
  }

  return (
    <>
      <div className="crm-barra">
        <input type="search" placeholder="Buscar ponto de contato, convidado ou cupom" aria-label="Buscar ponto de contato" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <button type="button" onClick={exportar}>Baixar CSV</button>
      </div>
      <p className="sub">
        Quem convidou alguém que foi ao workshop mais recentemente aparece primeiro. Clique na linha para ver os convidados e escolher quem entra no agradecimento.
      </p>

      {linhas.length === 0 ? (
        <div className="empty">Nenhum ponto de contato encontrado.</div>
      ) : (
        <div className="tbl-wrap">
          <table className="admin-table">
            <thead>
              <tr><th></th><th>Ponto de contato</th><th>Último workshop</th><th>Convidados</th><th>Usaram o cupom</th><th>Foram ao workshop</th><th>Cupons numerados</th><th></th></tr>
            </thead>
            <tbody>
              {linhas.map((l) => {
                const abre = aberto === l.ponto;
                const usados = l.cupons.filter((c) => c.contato_id).length;
                const nAgr = escolhidos(l).length;
                return (
                  <Fragment key={l.ponto}>
                    <tr className="clicavel" onClick={() => setAberto(abre ? null : l.ponto)}>
                      <td className="abre"><button type="button" aria-expanded={abre} aria-label={`${abre ? "Fechar" : "Ver"} convidados de ${l.ponto}`}>{abre ? "▾" : "▸"}</button></td>
                      <td><b>{l.ponto}</b></td>
                      <td>{dataCurta(l.ultimo) || <span className="sub">nenhum ainda</span>}</td>
                      <td className="num">{l.convidados.length}</td>
                      <td className="num">{l.inscritos}</td>
                      <td className="num">{l.foram}</td>
                      <td className="num">{l.cupons.length ? `${usados}/${l.cupons.length} usados` : ""}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="acoes" style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                          <button type="button" disabled={nAgr === 0} onClick={() => setAgradecer(l)}
                            title={nAgr ? `Agradecer ${l.ponto} por ${nAgr} ${nAgr === 1 ? "convidado" : "convidados"} que foram ao workshop` : "Nenhum convidado foi ao workshop ainda"}>
                            Agradecer{nAgr ? ` (${nAgr})` : ""}
                          </button>
                          <button type="button" onClick={() => setCriarPara(l.ponto)}>Criar cupom</button>
                        </div>
                      </td>
                    </tr>
                    {abre && (
                      <tr className="sublinha">
                        <td colSpan={8}>
                          <div className="sublista">
                            {l.convidados.length === 0 ? <p className="sub">Ninguém convidado ainda.</p> : (
                              <table className="admin-table">
                                <thead>
                                  <tr><th>Agradecer</th><th>Convidado</th><th>Cupom</th><th>Etapa</th><th>Workshop</th></tr>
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
                                      <td className="mono">{c.cupom}</td>
                                      <td>{c.status}</td>
                                      <td>{dataCurta(c.data)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                            <ListaCupons cupons={l.cupons} nomeDe={nomeDe} toast={toast} />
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
          texto={msgAgradecimentoVarios(agradecer.ponto, escolhidos(agradecer), agradecer.foram, agradecer.cupons.filter((c) => !c.contato_id).length)}
          toast={toast}
          fechar={() => setAgradecer(null)}
        />
      )}
      {criarPara && <CriarCupons {...ctx} ponto={criarPara} fechar={() => setCriarPara(null)} />}
    </>
  );
}

function ListaCupons({ cupons, nomeDe, toast }: { cupons: CupomPonto[]; nomeDe: (id: string) => string; toast: (m: string) => void }) {
  if (!cupons.length) return null;
  return (
    <details>
      <summary className="linkbtn">Cupons numerados ({cupons.length})</summary>
      <table className="admin-table">
        <thead><tr><th>Código</th><th>Desconto</th><th>weevoedu.com</th><th>Quem usou</th></tr></thead>
        <tbody>
          {cupons.map((c) => (
            <tr key={c.codigo}>
              <td>
                <span className="mono"><b>{c.codigo}</b></span>{" "}
                <button type="button" className="linkbtn" onClick={async () => toast((await copyText(c.codigo)) ? "Código copiado" : "Não deu para copiar.")}>Copiar</button>
              </td>
              <td>{c.desconto}%</td>
              <td>{c.stripe_criado_em ? "criado" : "pendente"}{c.stripe_erro && <div className="err">{c.stripe_erro}</div>}</td>
              <td>{c.contato_id ? nomeDe(c.contato_id) : <span className="sub">livre</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

// Cria cupons numerados no nome do ponto de contato (Convidados_Nome_Sobrenome_NN) e envia na hora ao weevoedu.com.
function CriarCupons({ sb, recarregar, toast, ponto, fechar }: Ctx & { ponto: string; fechar: () => void }) {
  const [quantidade, setQuantidade] = useState(1);
  const [desconto, setDesconto] = useState(100);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [criados, setCriados] = useState<{ codigos: string[]; lp: string } | null>(null);

  async function criar() {
    setErro("");
    setOcupado(true);
    const { data, error } = await sb.rpc("criar_cupons_ponto", { p_ponto: ponto, p_quantidade: quantidade, p_desconto: desconto });
    if (error) { setOcupado(false); return setErro(erroAmigavel(error)); }
    const lp = await enviarParaLP();
    await recarregar();
    setOcupado(false);
    setCriados({ codigos: ((data as CupomPonto[]) || []).map((c) => c.codigo), lp });
  }

  const texto = criados?.codigos.join("\n") || "";
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="criarCupPonto" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in">
        <h2 id="criarCupPonto">Cupons de {ponto}</h2>
        {!criados ? (
          <>
            <p className="sub">
              Os cupons levam o nome de {ponto}, com numeração contínua. {ponto.split(" ")[0]} repassa a quem quiser convidar,
              e quando a pessoa se inscreve no weevoedu.com o CRM registra quem usou.
            </p>
            <div className="ficha-grid">
              <label className="f">Quantidade
                <input type="number" min={1} max={20} value={quantidade} onChange={(e) => setQuantidade(Math.min(20, Math.max(1, Number(e.target.value) || 1)))} />
              </label>
              <label className="f">Desconto (%)
                <input type="number" min={1} max={100} value={desconto} onChange={(e) => setDesconto(Math.min(100, Math.max(1, Number(e.target.value) || 1)))} />
              </label>
            </div>
            <p className="sub">Uso único, sem validade.</p>
            {erro && <p className="err" role="alert">{erro}</p>}
            <div className="novo-actions">
              <button type="button" className="primary" onClick={criar} disabled={ocupado}>{ocupado ? "Criando…" : `Criar ${quantidade} ${quantidade === 1 ? "cupom" : "cupons"}`}</button>
              <button type="button" onClick={fechar}>Cancelar</button>
            </div>
          </>
        ) : (
          <>
            <p className="sub">Criados: {criados.lp}.</p>
            <ul className="hist">{criados.codigos.map((c) => <li key={c} className="mono"><b>{c}</b></li>)}</ul>
            <div className="novo-actions">
              <button type="button" className="primary" autoFocus
                onClick={async () => toast((await copyText(texto)) ? "Códigos copiados" : "Não deu para copiar. Tente de novo.")}>
                Copiar {criados.codigos.length === 1 ? "código" : "códigos"}
              </button>
              <button type="button" onClick={fechar}>Fechar</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
