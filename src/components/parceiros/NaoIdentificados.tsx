"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { codigosNaoIdentificados, criarClassificador, origemDoCodigo, possiveisDonos, rotuloClasse, soUsoProprio, type CodigoExterno, type LinhaExterno, type PossivelDono } from "@/lib/usos-cupom";
import { dataBR } from "@/lib/parceiros";
import { cleanEmpresa } from "@/lib/regras";
import { conflitosDeCarteira } from "@/lib/turmas";
import { erroAmigavel, type Ctx } from "./Crm";
import { NovoParceiro } from "./Anfitrioes";

type Uso = { codigo: string; nome: string; empresa: string; whatsapp: string; situacao: string; turma: string; usado_em: string | null };

// Seção "Anfitriões não identificados" da aba Parceiros: cupons usados no weevoedu.com que não são de nenhum
// anfitrião, ponto de contato, convite ao parceiro ou cortesia do sistema. Para cada código: cadastrar o anfitrião,
// ligar a um anfitrião que já existe (quem usou vira convidado dele), ligar a um ponto de contato (quem usou conta como
// convidado dele) ou marcar que não é anfitrião.
export default function NaoIdentificados(ctx: Ctx) {
  const { d, sb, toast, nomeDe, recarregar } = ctx;
  const [usos, setUsos] = useState<Uso[]>([]);
  const [externos, setExternos] = useState<CodigoExterno[]>([]);
  const [semTabela, setSemTabela] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  // Código e, se já existe no CRM, o contato dono dele (o cadastro abre com ele escolhido).
  const [cadastrarPara, setCadastrarPara] = useState<{ codigo: string; contato?: string } | null>(null);
  const [verProprio, setVerProprio] = useState(false);
  const [ignorar, setIgnorar] = useState<{ codigo: string; motivo: string } | null>(null);
  const [ligarEm, setLigarEm] = useState<Record<string, string>>({});
  const [pontoEm, setPontoEm] = useState<Record<string, string>>({});
  // Pessoa escolhida em "Pode ser alguém do funil?" (posição na lista de possíveis donos do código).
  const [donoEm, setDonoEm] = useState<Record<string, string>>({});
  // Depois de ligar a um ponto de contato: quem já estava na carteira de outro ponto, para decidir um a um.
  const [conflitos, setConflitos] = useState<{ codigo: string; ponto: string; lista: { contato_id: string; nome: string; atual: string }[] } | null>(null);
  const [verResolvidos, setVerResolvidos] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    const out: Uso[] = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await sb.from("usos_cupom").select("codigo, nome, empresa, whatsapp, situacao, turma, usado_em").order("id").range(de, de + 999);
      if (error) break;
      out.push(...((data as Uso[]) || []));
      if (!data || data.length < 1000) break;
    }
    setUsos(out);
    const { data, error } = await sb.from("codigos_externos").select("*");
    setSemTabela(!!error);
    setExternos((data as CodigoExterno[]) || []);
  }, [sb]);
  useEffect(() => { carregar(); }, [carregar, d]);

  const origem = useMemo(() => origemDoCodigo(d.contatos, d.codigos, d.avulsos, nomeDe, d.cuponsPonto, d.cuponsAnfitriao), [d, nomeDe]);
  // Uso próprio (cupom antigo com o nome da pessoa), convite repassado (dono no CRM) ou dono desconhecido.
  const classificar = useMemo(() => criarClassificador({
    contatos: d.contatos, anfitrioes: new Set(d.anfitrioes.map((a) => a.contato_id)), responsaveis: d.responsaveis, origem,
  }), [d, origem]);
  const linhas = useMemo(() => codigosNaoIdentificados(usos, origem, externos, classificar), [usos, origem, externos, classificar]);
  const nProprio = linhas.filter((l) => !l.resolvido && soUsoProprio(l)).length;
  const pendentes = linhas.filter((l) => !l.resolvido && (verProprio || !soUsoProprio(l)));
  const resolvidos = linhas.filter((l) => l.resolvido);
  // Possíveis donos de cada código de dono desconhecido: gente do funil ou do time com nome parecido com o do código.
  const possiveis = useMemo(() => {
    const ids = new Set(d.anfitrioes.map((a) => a.contato_id));
    return new Map(linhas.filter((l) => !l.resolvido && !l.dono && !soUsoProprio(l))
      .map((l) => [l.codigo, possiveisDonos(l.codigo, { contatos: d.contatos, anfitrioes: ids, responsaveis: d.responsaveis })]));
  }, [linhas, d]);
  const anfitrioes = useMemo(() => [...d.anfitrioes].sort((a, b) => nomeDe(a.contato_id).localeCompare(nomeDe(b.contato_id), "pt")), [d.anfitrioes, nomeDe]);

  async function resolver(codigo: string, anfitriaoId: string | null, motivo = "") {
    setSalvando(true);
    const r = await fetch("/api/parceiros/codigo-externo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ codigo, anfitriao_id: anfitriaoId, motivo }) })
      .then((x) => x.json()).catch(() => ({ ok: false, erro: "falha de conexão" }));
    setSalvando(false);
    if (!r.ok && r.erro) return toast(erroAmigavel({ message: r.erro }));
    toast(anfitriaoId
      ? `${codigo} ligado a ${nomeDe(anfitriaoId)}. ${r.convidados ?? 0} ${r.convidados === 1 ? "pessoa virou convidada" : "pessoas viraram convidadas"} dele.`
      : `${codigo} marcado como "não é anfitrião".`);
    setIgnorar(null);
    await recarregar();
    await carregar();
  }

  async function ligarPonto(codigo: string, ponto: string) {
    setSalvando(true);
    const { error } = await sb.rpc("ligar_codigo_ponto", { p_codigo: codigo, p_ponto: ponto, p_motivo: "" });
    setSalvando(false);
    if (error) return toast(/ligar_codigo_ponto/.test(error.message) ? "Falta aplicar a migração 0022 no Supabase." : erroAmigavel(error));
    const { passar, decidir } = conflitosDeCarteira(usos, codigo, ponto, d.contatos);
    // Cadastrados pelo workshop na carteira do Walter Danilo (o closer): passam sozinhos para o ponto de contato.
    let passaram = 0;
    for (const c of passar) if (!(await sb.rpc("mudar_ponto", { p_id: c.contato_id, p_ponto: ponto })).error) passaram++;
    toast(`${codigo} ligado a ${ponto}. Quem usou o código conta como convidado dele.${passaram ? ` ${passaram} ${passaram === 1 ? "pessoa passou" : "pessoas passaram"} da carteira do Walter Danilo para ${ponto}.` : ""}`);
    if (decidir.length) setConflitos({ codigo, ponto, lista: decidir });
    await recarregar();
    await carregar();
  }

  async function trocarCarteira(contatoId: string, ponto: string) {
    const { error } = await sb.rpc("mudar_ponto", { p_id: contatoId, p_ponto: ponto });
    if (error) return toast(erroAmigavel(error));
    setConflitos((c) => (c ? { ...c, lista: c.lista.filter((x) => x.contato_id !== contatoId) } : c));
    toast(`Passou para a carteira de ${ponto}.`);
    await recarregar();
  }
  const manter = (contatoId: string) => setConflitos((c) => (c ? { ...c, lista: c.lista.filter((x) => x.contato_id !== contatoId) } : c));

  async function reabrir(codigo: string) {
    const { error } = await sb.rpc("reabrir_codigo_externo", { p_codigo: codigo });
    if (error) return toast(erroAmigavel(error));
    toast(`${codigo} voltou para pendente.`);
    await carregar();
  }

  const visiveis = (l: LinhaExterno) => (verProprio || l.resolvido ? l.usos : l.usos.filter((u) => u.classe?.tipo !== "proprio"));
  const classeDaLinha = (l: LinhaExterno) =>
    l.dono ? `Repassado por ${l.dono.nome}${l.dono.tipo === "ponto" ? " (ponto de contato)" : ""}` : soUsoProprio(l) ? "Uso próprio (cupom antigo)" : "Dono desconhecido";
  const quem = (l: LinhaExterno) => {
    const nomes = visiveis(l).map((u) => u.nome.split(" ").slice(0, 2).join(" "));
    return nomes.slice(0, 3).join(", ") + (nomes.length > 3 ? ` e mais ${nomes.length - 3}` : "");
  };

  const tabela = (lista: LinhaExterno[], resolvida: boolean) => (
    <div className="tbl-wrap">
      <table className="admin-table">
        <thead>
          <tr><th></th><th>Código</th><th>Quem usou</th><th>Classificação</th><th>Turmas</th><th>Último uso</th><th>{resolvida ? "Decisão" : "O que fazer"}</th></tr>
        </thead>
        <tbody>
          {lista.map((l) => (
            <Fragment key={l.codigo}>
              <tr>
                <td>
                  <button type="button" className="linkbtn" aria-expanded={aberto === l.codigo} aria-label={`Ver quem usou ${l.codigo}`}
                    onClick={() => setAberto(aberto === l.codigo ? null : l.codigo)}>{aberto === l.codigo ? "▾" : "▸"}</button>
                </td>
                <td><b className="mono">{l.codigo}</b><br /><span className="sub">{visiveis(l).length} {visiveis(l).length === 1 ? "pessoa" : "pessoas"}</span></td>
                <td>{quem(l)}</td>
                <td>
                  {classeDaLinha(l)}
                  {!resolvida && !!possiveis.get(l.codigo)?.length && (
                    <><br /><span className="sub">{possiveis.get(l.codigo)!.length} {possiveis.get(l.codigo)!.length === 1 ? "possível dono no funil" : "possíveis donos no funil"}</span></>
                  )}
                </td>
                <td>{l.turmas.join(", ")}</td>
                <td>{l.ultimo ? dataBR(l.ultimo.slice(0, 10)) : ""}</td>
                <td>
                  {resolvida ? (
                    <>
                      {l.resolvido!.situacao === "anfitriao" ? <>Ligado a <b>{nomeDe(l.resolvido!.anfitriao_id!)}</b></>
                        : l.resolvido!.situacao === "ponto" ? <>Ligado ao ponto de contato <b>{l.resolvido!.ponto_contato}</b></>
                        : <>Não é anfitrião{l.resolvido!.motivo ? `: ${l.resolvido!.motivo}` : ""}</>}
                      {" "}<button type="button" className="linkbtn" onClick={() => reabrir(l.codigo)}>Reabrir</button>
                    </>
                  ) : ignorar?.codigo === l.codigo ? (
                    <div className="acoes-linha">
                      <input type="text" autoFocus placeholder="Motivo (ex.: código genérico da Weevo)" aria-label="Motivo" value={ignorar.motivo}
                        onChange={(e) => setIgnorar({ ...ignorar, motivo: e.target.value })} />
                      <button type="button" disabled={salvando} onClick={() => resolver(l.codigo, null, ignorar.motivo)}>Confirmar</button>
                      <button type="button" className="linkbtn" onClick={() => setIgnorar(null)}>Cancelar</button>
                    </div>
                  ) : (
                    <div className="acoes-linha">
                      {soUsoProprio(l) && <span className="sub">Só o próprio dono usou. Não precisa fazer nada.</span>}
                      {(() => {
                        // Alguém do funil (ou do time) com nome parecido com o do código: o Bruno escolhe quem é e se é
                        // parceiro ou ponto de contato. Nada é ligado sem ele clicar.
                        const lista = possiveis.get(l.codigo) || [];
                        if (!lista.length) return null;
                        const p: PossivelDono | undefined = donoEm[l.codigo] ? lista[Number(donoEm[l.codigo])] : undefined;
                        return (
                          <div className="acoes-linha" style={{ width: "100%" }}>
                            <select aria-label={`Quem do funil pode ser o dono de ${l.codigo}`} value={donoEm[l.codigo] ?? ""}
                              onChange={(e) => setDonoEm({ ...donoEm, [l.codigo]: e.target.value })}>
                              <option value="">Pode ser alguém do funil? ({lista.length})</option>
                              {lista.map((x, i) => (
                                <option key={i} value={String(i)}>
                                  {x.nome}{x.detalhe ? ` · ${x.detalhe}` : ""}{x.anfitriao ? " · já é parceiro" : ""}{x.tipo === "contato" && x.ponto ? " · ponto de contato" : ""}
                                </option>
                              ))}
                            </select>
                            {p?.tipo === "contato" && (
                              <button type="button" className="primary" disabled={salvando || semTabela}
                                onClick={() => (p.anfitriao ? resolver(l.codigo, p.id!) : setCadastrarPara({ codigo: l.codigo, contato: p.id }))}>
                                É parceiro{p.anfitriao ? `: ligar a ${p.nome.split(" ")[0]}` : ": cadastrar e ligar"}
                              </button>
                            )}
                            {p?.ponto && (
                              <button type="button" className={p.tipo === "ponto" ? "primary" : ""} disabled={salvando || semTabela} onClick={() => ligarPonto(l.codigo, p.ponto!)}>
                                É ponto de contato: ligar a {p.ponto.split(" ")[0]}
                              </button>
                            )}
                            {p?.tipo === "contato" && !p.ponto && <span className="sub">Não está no time, então só pode ser parceiro.</span>}
                          </div>
                        );
                      })()}
                      {/* Dono no CRM que ainda não é anfitrião: o cadastro abre com ele escolhido (nada é criado sem confirmar). */}
                      {l.dono?.tipo === "contato" ? (
                        <button type="button" className="primary" disabled={salvando || semTabela} onClick={() => setCadastrarPara({ codigo: l.codigo, contato: l.dono!.id })}>
                          Cadastrar {l.dono.nome.split(" ")[0]} como anfitrião e ligar
                        </button>
                      ) : !soUsoProprio(l) && (
                        <button type="button" className={l.dono ? "" : "primary"} disabled={salvando || semTabela} onClick={() => setCadastrarPara({ codigo: l.codigo })}>Cadastrar anfitrião</button>
                      )}
                      {anfitrioes.length > 0 && !soUsoProprio(l) && (() => {
                        // Dono que já é anfitrião vem escolhido; só liga quando o Bruno clica em "Ligar".
                        const escolhido = ligarEm[l.codigo] ?? (l.dono?.tipo === "anfitriao" ? l.dono.id! : "");
                        return (
                          <>
                            <select aria-label={`Ligar ${l.codigo} a um anfitrião`} value={escolhido} onChange={(e) => setLigarEm({ ...ligarEm, [l.codigo]: e.target.value })}>
                              <option value="">Ligar a anfitrião já cadastrado…</option>
                              {anfitrioes.map((a) => <option key={a.contato_id} value={a.contato_id}>{nomeDe(a.contato_id)}</option>)}
                            </select>
                            {escolhido && <button type="button" className={l.dono?.tipo === "anfitriao" ? "primary" : ""} disabled={salvando} onClick={() => resolver(l.codigo, escolhido)}>Ligar a {nomeDe(escolhido).split(" ")[0]}</button>}
                          </>
                        );
                      })()}
                      {!soUsoProprio(l) && (() => {
                        // "Repassado por Fulano (ponto de contato)": o ponto vem escolhido; só liga quando o Bruno confirma.
                        const sugerido = l.dono?.tipo === "ponto" ? l.dono.nome : "";
                        const escolhido = pontoEm[l.codigo] ?? sugerido;
                        return (
                          <>
                            <select aria-label={`Ligar ${l.codigo} a um ponto de contato`} value={escolhido} onChange={(e) => setPontoEm({ ...pontoEm, [l.codigo]: e.target.value })}>
                              <option value="">Ligar a ponto de contato…</option>
                              {d.responsaveis.map((r) => <option key={r} value={r}>{r}</option>)}
                            </select>
                            {escolhido && <button type="button" className={sugerido && escolhido === sugerido ? "primary" : ""} disabled={salvando || semTabela} onClick={() => ligarPonto(l.codigo, escolhido)}>
                              {sugerido && escolhido === sugerido ? `Confirmar: é de ${escolhido.split(" ")[0]}` : `Ligar a ${escolhido.split(" ")[0]}`}
                            </button>}
                          </>
                        );
                      })()}
                      <button type="button" disabled={salvando || semTabela}
                        onClick={() => setIgnorar({ codigo: l.codigo, motivo: soUsoProprio(l) ? "Uso próprio (cupom antigo)" : l.dono?.tipo === "ponto" ? `Cupom do ponto de contato ${l.dono.nome}` : "" })}>
                        Não é anfitrião
                      </button>
                    </div>
                  )}
                </td>
              </tr>
              {aberto === l.codigo && (
                <tr className="sublinha">
                  <td></td>
                  <td colSpan={6}>
                    <ul className="sublista">
                      {visiveis(l).map((u, k) => (
                        <li key={k}>
                          <span className={`chip ${u.classe?.tipo === "repassado" ? "parc" : u.classe?.tipo === "proprio" ? "" : "semtag"}`}>{rotuloClasse(u.classe ?? null)}</span>{" "}
                          <b>{u.nome}</b>{cleanEmpresa(u.empresa) ? ` · ${cleanEmpresa(u.empresa)}` : ""}{u.whatsapp ? ` · ${u.whatsapp}` : ""}
                          {u.turma ? ` · turma ${u.turma}` : ""}{u.situacao ? ` · ${u.situacao}` : ""}
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <p className="sub">
        Cupons usados no weevoedu.com que não são de nenhum anfitrião, ponto de contato, convite ao parceiro ou cortesia do sistema.
        Normalmente é alguém que convidou pessoas sem estar cadastrado. Cadastre o anfitrião (ou ligue a um que já existe), ou ligue a um ponto de contato quando o código for convite dele (ex.: CONVIDADO_IGOR):
        quem usou o código vira convidado dele, e os próximos usos também. Se não for anfitrião (código genérico da Weevo,
        convite pessoal), marque como &quot;Não é anfitrião&quot; para sair da lista. Cupom antigo com o nome da pessoa usado por
        ela mesma é &quot;Uso próprio&quot; e fica escondido; usado por outra pessoa, o dono já vem sugerido para você confirmar.
        Quando o nome do código parece com o de alguém do funil ou do time, aparece &quot;Pode ser alguém do funil?&quot;: escolha a
        pessoa e diga se ela é parceiro ou ponto de contato.
      </p>
      {semTabela && <div className="alert">Falta aplicar a migração 0016 no banco para registrar as decisões. A lista abaixo já está certa.</div>}
      {nProprio > 0 && (
        <label className="mini" style={{ fontSize: 14, color: "var(--fg)" }}>
          <input type="checkbox" style={{ width: "auto" }} checked={verProprio} onChange={(e) => setVerProprio(e.target.checked)} />
          Mostrar uso próprio ({nProprio} {nProprio === 1 ? "código usado só pelo próprio dono" : "códigos usados só pelo próprio dono"})
        </label>
      )}
      {pendentes.length === 0 ? (
        <p className="sub">Nenhum código pendente. Tudo identificado.</p>
      ) : tabela(pendentes, false)}
      {resolvidos.length > 0 && (
        <>
          <button type="button" className="linkbtn" aria-expanded={verResolvidos} onClick={() => setVerResolvidos(!verResolvidos)}>
            {verResolvidos ? "Esconder" : "Ver"} os já resolvidos ({resolvidos.length})
          </button>
          {verResolvidos && tabela(resolvidos, true)}
        </>
      )}
      {conflitos && conflitos.lista.length > 0 && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="confTitle" onClick={(e) => e.target === e.currentTarget && setConflitos(null)}>
          <div className="modal-in">
            <h2 id="confTitle">Convidados na carteira de outro ponto de contato</h2>
            <p className="sub">
              Estas pessoas usaram {conflitos.codigo} e já estão na carteira de outro ponto de contato. Elas contam como convidados de
              {" "}{conflitos.ponto} de qualquer jeito; aqui você decide só de quem fica a carteira.
            </p>
            <table className="admin-table">
              <tbody>
                {conflitos.lista.map((c) => (
                  <tr key={c.contato_id}>
                    <td><b>{c.nome}</b><div className="sub">hoje com {c.atual}</div></td>
                    <td style={{ textAlign: "right" }}>
                      <button type="button" onClick={() => trocarCarteira(c.contato_id, conflitos.ponto)}>Passar para {conflitos.ponto.split(" ")[0]}</button>{" "}
                      <button type="button" className="linkbtn" onClick={() => manter(c.contato_id)}>Manter com {c.atual.split(" ")[0]}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="novo-actions"><button type="button" onClick={() => setConflitos(null)}>Decidir depois</button></div>
          </div>
        </div>
      )}
      {cadastrarPara && (
        <NovoParceiro {...ctx} inicial={cadastrarPara.contato} fechar={() => setCadastrarPara(null)}
          abrir={(id) => { const cod = cadastrarPara.codigo; setCadastrarPara(null); resolver(cod, id); }} />
      )}
    </>
  );
}
