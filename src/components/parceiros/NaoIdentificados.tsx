"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { avisoDoCupomPendente, codigosNaoIdentificados, criarClassificador, origemDoCodigo, rotuloClasse, soUsoProprio, type CodigoExterno, type LinhaExterno } from "@/lib/usos-cupom";
import { contatosDoCodigo, donosDosCodigos, motivoCandidato, porQueParceiro, programaDoPerfil, resumoDoCodigo, rotuloCandidato, seloDono, viuWorkshop, type Candidato } from "@/lib/ligar-dados";
import { dataBR } from "@/lib/parceiros";
import { SAIDAS, cleanEmpresa } from "@/lib/regras";
import { erroAmigavel, type Ctx } from "./Crm";
import { Ficha, NovoParceiro } from "./Anfitrioes";
import { confirmarDono, erroLigar, textoDono, useAviso } from "../LigarDados";

type Uso = { chave: string; codigo: string; nome: string; empresa: string; whatsapp: string; whatsapp_questionario?: string; situacao: string; turma: string; usado_em: string | null };
// Carteiras que passam sozinhas para o ponto de contato do código (o Walter Danilo é o closer do workshop).
const SEM_CARTEIRA = ["", "Sem ponto de contato", "Walter Danilo"];

// Seção "Anfitriões não identificados" da aba Parceiros: cupons usados no weevoedu.com que não são de nenhum
// anfitrião, ponto de contato, convite ao parceiro ou cortesia do sistema. Para cada código, o CRM procura o dono
// provável entre os contatos e o time (nome, sobrenome, empresa, perfil, "Repassado por") e mostra o botão de 1 clique:
// cadastrar o contato como anfitrião (ou confirmar o anfitrião que já existe) ou ligar ao ponto de contato.
// Nada é ligado sem o Bruno clicar, e toda ação tem "Desfazer". As opções manuais continuam em "Outras opções".
export default function NaoIdentificados(ctx: Ctx) {
  const { d, sb, toast, nomeDe, recarregar } = ctx;
  const [usos, setUsos] = useState<Uso[]>([]);
  const [externos, setExternos] = useState<CodigoExterno[]>([]);
  const [semTabela, setSemTabela] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const [cadastrarPara, setCadastrarPara] = useState<{ codigo: string; contato?: string } | null>(null);
  const [verProprio, setVerProprio] = useState(false);
  const [ignorar, setIgnorar] = useState<{ codigo: string; motivo: string } | null>(null);
  const [ligarEm, setLigarEm] = useState<Record<string, string>>({});
  const [pontoEm, setPontoEm] = useState<Record<string, string>>({});
  // Candidato escolhido quando há mais de um (posição na lista do código).
  const [escolhaEm, setEscolhaEm] = useState<Record<string, number>>({});
  const [outrasEm, setOutrasEm] = useState<Record<string, boolean>>({});
  // Depois de ligar a um ponto de contato: quem já estava na carteira de outro ponto, para revisar um a um.
  const [conflitos, setConflitos] = useState<{ codigo: string; ponto: string; lista: { contato_id: string; nome: string; atual: string }[] } | null>(null);
  const [verResolvidos, setVerResolvidos] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [ficha, setFicha] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const ler = async (cols: string) => {
      const out: Uso[] = [];
      for (let de = 0; ; de += 1000) {
        const { data, error } = await sb.from("usos_cupom").select(cols).order("id").range(de, de + 999);
        if (error) return null;
        out.push(...((data as unknown as Uso[]) || []));
        if (!data || data.length < 1000) return out;
      }
    };
    const cols = "chave, codigo, nome, empresa, whatsapp, situacao, turma, usado_em";
    setUsos((await ler(`${cols}, whatsapp_questionario`)) || (await ler(cols)) || []);
    const { data, error } = await sb.from("codigos_externos").select("*");
    setSemTabela(!!error);
    setExternos((data as CodigoExterno[]) || []);
  }, [sb]);
  useEffect(() => { carregar(); }, [carregar, d]);
  const { avisoEl, avisar } = useAviso(sb, async () => { await recarregar(); await carregar(); });

  const origem = useMemo(() => origemDoCodigo(d.contatos, d.codigos, d.avulsos, nomeDe, d.cuponsPonto, d.cuponsAnfitriao), [d, nomeDe]);
  // Cupom do card "Interessado em parceria" cujo dono foi excluído (ou é do time, ou está numa saída do funil): o uso fica aqui.
  const avisoDono = useMemo(() => {
    const m = new Map<string, string>();
    for (const cp of d.cuponsAnfitriao) {
      const aviso = avisoDoCupomPendente(cp, d.porId);
      if (aviso) m.set(cp.codigo.toLowerCase(), aviso);
    }
    return m;
  }, [d.cuponsAnfitriao, d.porId]);
  const idsAnfitriao = useMemo(() => new Set(d.anfitrioes.map((a) => a.contato_id)), [d.anfitrioes]);
  // Uso próprio (cupom antigo com o nome da pessoa), convite repassado (dono no CRM) ou dono desconhecido.
  const classificar = useMemo(() => criarClassificador({ contatos: d.contatos, anfitrioes: idsAnfitriao, responsaveis: d.responsaveis, origem }), [d, idsAnfitriao, origem]);
  const linhas = useMemo(() => codigosNaoIdentificados(usos, origem, externos, classificar), [usos, origem, externos, classificar]);
  const nProprio = linhas.filter((l) => !l.resolvido && soUsoProprio(l)).length;
  const pendentes = linhas.filter((l) => !l.resolvido && (verProprio || !soUsoProprio(l)));
  const resolvidos = linhas.filter((l) => l.resolvido);
  // Dono provável de cada código: candidatos pontuados (nome, sobrenome, empresa, perfil Parceiro, "Repassado por").
  const analise = useMemo(() => donosDosCodigos(linhas.filter((l) => !l.resolvido && !soUsoProprio(l)),
    { contatos: d.contatos, anfitrioes: idsAnfitriao, responsaveis: d.responsaveis, usos, presencas: d.presencas }).analisados, [linhas, d, idsAnfitriao, usos]);
  const anfitrioes = useMemo(() => [...d.anfitrioes].sort((a, b) => nomeDe(a.contato_id).localeCompare(nomeDe(b.contato_id), "pt")), [d.anfitrioes, nomeDe]);
  const anfFicha = ficha ? d.anfitrioes.find((a) => a.contato_id === ficha) : undefined;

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

  // Botão de 1 clique: usa o contato, programa pelo perfil, regra padrão, "Por que é parceiro" e "Já viu o workshop".
  async function cadastrarDono(l: LinhaExterno, c: Candidato) {
    const contato = d.porId.get(c.id!);
    if (!contato) return;
    const resumo = resumoDoCodigo(l.codigo, usos, d.presencas, { nome: contato.nome, telefone: contato.telefone });
    setSalvando(true);
    const r = await confirmarDono(l.codigo, contato.id, porQueParceiro(l.codigo, resumo), viuWorkshop(contato));
    setSalvando(false);
    if (!r.ok) return avisar({ texto: erroLigar({ message: r.erro }) });
    avisar({ texto: textoDono(contato.nome, l.codigo, r), acaoId: r.acao_id, extra: r.anfitriao_id ? { rotulo: "Editar detalhes", fazer: () => setFicha(r.anfitriao_id!) } : undefined });
    await recarregar();
    await carregar();
  }

  // Liga ao ponto de contato e passa para ele quem usou o código e está "Sem ponto de contato" ou com o Walter Danilo.
  // Quem está com outro ponto de contato não muda e aparece na lista para revisar.
  async function ligarPonto(codigo: string, ponto: string) {
    const achados = contatosDoCodigo(usos, codigo, d.contatos);
    setSalvando(true);
    const { data, error } = await sb.rpc("ligar_codigo_ponto_mover", { p_codigo: codigo, p_ponto: ponto, p_contatos: achados.map((c) => c.id) });
    setSalvando(false);
    if (error) return avisar({ texto: erroLigar(error) });
    const r = data as { acao_id: number | null; movidos: string[]; ja_ligado: boolean };
    const revisar = achados.filter((c) => !r.movidos.includes(c.id) && !SEM_CARTEIRA.includes(c.ponto_contato || "") && c.ponto_contato !== ponto)
      .map((c) => ({ contato_id: c.id, nome: c.nome, atual: c.ponto_contato })).sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
    const n = r.movidos.length;
    avisar({
      texto: r.ja_ligado ? `${codigo} já estava ligado a ${ponto}.`
        : `${codigo} ligado a ${ponto}.${n ? ` ${n} ${n === 1 ? "pessoa passou" : "pessoas passaram"} para a carteira dele.` : ""}${revisar.length ? ` ${revisar.length} com outro ponto de contato para revisar.` : ""}`,
      acaoId: r.acao_id,
    });
    if (revisar.length) setConflitos({ codigo, ponto, lista: revisar });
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
  const primeiro = (nome: string) => nome.split(" ")[0];

  // O que o clique vai fazer (mostrado antes) e os botões para o candidato escolhido (ou o dono claro).
  const botoesDono = (l: LinhaExterno, c: Candidato) => {
    const contato = c.id ? d.porId.get(c.id) : undefined;
    const resumo = contato ? resumoDoCodigo(l.codigo, usos, d.presencas, { nome: contato.nome, telefone: contato.telefone }) : null;
    const emSaida = !!contato && SAIDAS.includes(contato.status);
    return (
      <>
        {contato && resumo && (
          <span className="sub">
            {seloDono(l.codigo, resumo)}.{" "}
            {c.anfitriao ? "Já é anfitrião: o código e quem usou passam a contar para ele."
              : emSaida ? `Está em "${contato.status}": não dá para cadastrar por aqui.`
              : `Ao cadastrar: usa o cadastro que já existe, programa ${programaDoPerfil(contato.tipo) === "cliente" ? "Cliente que indica" : "Parceiro"}, regra padrão, "Por que é parceiro" preenchido e quem usou o código vira convidado dele.`}
          </span>
        )}
        <div className="acoes-linha">
          {contato && (c.anfitriao || !emSaida) && (
            <button type="button" className="primary" disabled={salvando || semTabela} onClick={() => cadastrarDono(l, c)}>
              {c.anfitriao ? `Confirmar dono: ${primeiro(c.nome)}` : `Cadastrar ${primeiro(c.nome)} como anfitrião`}
            </button>
          )}
          {c.ponto && (
            <button type="button" className={c.tipo === "ponto" ? "primary" : ""} disabled={salvando || semTabela} onClick={() => ligarPonto(l.codigo, c.ponto!)}>
              Ligar ao ponto de contato {c.ponto}
            </button>
          )}
        </div>
      </>
    );
  };

  const donoProvavel = (l: LinhaExterno) => {
    const a = analise.get(l.codigo.toLowerCase());
    if (!a || !a.candidatos.length) return null;
    if (a.claro) return (
      <div className="dono-provavel">
        <span>Dono provável: <b>{rotuloCandidato(a.claro)}</b> <span className="sub">({motivoCandidato(a.claro)})</span></span>
        {botoesDono(l, a.claro)}
      </div>
    );
    const i = escolhaEm[l.codigo];
    const c = i == null ? undefined : a.candidatos[i];
    return (
      <div className="dono-provavel">
        <span>{a.candidatos.length === 1 ? "Possível dono. Confira se é a pessoa:" : `Possíveis donos (${a.candidatos.length}). Escolha quem é:`}</span>
        <ul className="candidatos">
          {a.candidatos.map((x, k) => (
            <li key={k}>
              <label>
                <input type="radio" name={`dono-${l.codigo}`} checked={i === k} onChange={() => setEscolhaEm({ ...escolhaEm, [l.codigo]: k })} />
                <span><b>{rotuloCandidato(x)}</b>{x.tipo === "ponto" ? " · ponto de contato" : x.anfitriao ? " · já é anfitrião" : ""}<br /><span className="sub">{motivoCandidato(x)}</span></span>
              </label>
            </li>
          ))}
        </ul>
        {c && botoesDono(l, c)}
      </div>
    );
  };

  const opcoesManuais = (l: LinhaExterno) => (
    <>
      <button type="button" disabled={salvando || semTabela} onClick={() => setCadastrarPara({ codigo: l.codigo })}>Cadastrar anfitrião novo</button>
      {anfitrioes.length > 0 && (
        <>
          <select aria-label={`Ligar ${l.codigo} a um anfitrião`} value={ligarEm[l.codigo] ?? ""} onChange={(e) => setLigarEm({ ...ligarEm, [l.codigo]: e.target.value })}>
            <option value="">Ligar a anfitrião já cadastrado…</option>
            {anfitrioes.map((a) => <option key={a.contato_id} value={a.contato_id}>{nomeDe(a.contato_id)}</option>)}
          </select>
          {ligarEm[l.codigo] && <button type="button" disabled={salvando} onClick={() => resolver(l.codigo, ligarEm[l.codigo])}>Ligar a {primeiro(nomeDe(ligarEm[l.codigo]))}</button>}
        </>
      )}
      <select aria-label={`Ligar ${l.codigo} a um ponto de contato`} value={pontoEm[l.codigo] ?? ""} onChange={(e) => setPontoEm({ ...pontoEm, [l.codigo]: e.target.value })}>
        <option value="">Ligar a ponto de contato…</option>
        {d.responsaveis.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      {pontoEm[l.codigo] && <button type="button" disabled={salvando || semTabela} onClick={() => ligarPonto(l.codigo, pontoEm[l.codigo])}>Ligar a {primeiro(pontoEm[l.codigo])}</button>}
    </>
  );

  const tabela = (lista: LinhaExterno[], resolvida: boolean) => (
    <div className="tbl-wrap">
      <table className="admin-table">
        <thead>
          <tr><th></th><th>Código</th><th>Quem usou</th><th>Classificação</th><th>Turmas</th><th>Último uso</th><th>{resolvida ? "Decisão" : "O que fazer"}</th></tr>
        </thead>
        <tbody>
          {lista.map((l) => {
            const temCandidato = !!analise.get(l.codigo.toLowerCase())?.candidatos.length;
            return (
              <Fragment key={l.codigo}>
                <tr>
                  <td>
                    <button type="button" className="linkbtn" aria-expanded={aberto === l.codigo} aria-label={`Ver quem usou ${l.codigo}`}
                      onClick={() => setAberto(aberto === l.codigo ? null : l.codigo)}>{aberto === l.codigo ? "▾" : "▸"}</button>
                  </td>
                  <td>
                    <b className="mono">{l.codigo}</b><br /><span className="sub">{visiveis(l).length} {visiveis(l).length === 1 ? "pessoa" : "pessoas"}</span>
                    {avisoDono.has(l.codigo.toLowerCase()) && <><br /><span className="chip n1">Cupom do card: {avisoDono.get(l.codigo.toLowerCase())}</span></>}
                  </td>
                  <td>{quem(l)}</td>
                  <td>{classeDaLinha(l)}</td>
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
                    ) : soUsoProprio(l) ? (
                      <div className="acoes-linha">
                        <span className="sub">Só o próprio dono usou. Não precisa fazer nada.</span>
                        <button type="button" disabled={salvando || semTabela} onClick={() => setIgnorar({ codigo: l.codigo, motivo: "Uso próprio (cupom antigo)" })}>Não é anfitrião</button>
                      </div>
                    ) : (
                      <div className="acoes-linha">
                        {donoProvavel(l)}
                        {temCandidato && !outrasEm[l.codigo]
                          ? <button type="button" className="linkbtn" onClick={() => setOutrasEm({ ...outrasEm, [l.codigo]: true })}>Outras opções</button>
                          : opcoesManuais(l)}
                        <button type="button" disabled={salvando || semTabela}
                          onClick={() => setIgnorar({ codigo: l.codigo, motivo: l.dono?.tipo === "ponto" ? `Cupom do ponto de contato ${l.dono.nome}` : "" })}>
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
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <p className="sub">
        Cupons usados no weevoedu.com que não são de nenhum anfitrião, ponto de contato, convite ao parceiro ou cortesia do sistema.
        O CRM procura o dono provável entre os contatos e o time pelo nome, sobrenome e empresa do código (ex.: CONVIDADO_CAIO_TAG
        acha Caio Santos, da Tag), pelo perfil Parceiro e pelo &quot;Repassado por&quot;. Com um dono claro, um clique cadastra a pessoa como
        anfitrião (ou liga ao ponto de contato) e liga a ela quem usou o código. Com mais de um possível, escolha quem é. Nada é ligado
        sem o seu clique, e cada ação tem &quot;Desfazer&quot;. Cupom antigo com o nome da pessoa usado por ela mesma é &quot;Uso próprio&quot; e fica escondido.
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
            <h2 id="confTitle">Convidados com outro ponto de contato</h2>
            <p className="sub">
              Estas pessoas usaram {conflitos.codigo} e já estão na carteira de outro ponto de contato, por isso não mudaram. Elas contam como
              convidados de {conflitos.ponto} de qualquer jeito; aqui você decide só de quem fica a carteira.
            </p>
            <table className="admin-table">
              <tbody>
                {conflitos.lista.map((c) => (
                  <tr key={c.contato_id}>
                    <td><b>{c.nome}</b><div className="sub">hoje com {c.atual}</div></td>
                    <td style={{ textAlign: "right" }}>
                      <button type="button" onClick={() => trocarCarteira(c.contato_id, conflitos.ponto)}>Passar para {primeiro(conflitos.ponto)}</button>{" "}
                      <button type="button" className="linkbtn" onClick={() => manter(c.contato_id)}>Manter com {primeiro(c.atual)}</button>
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
      {anfFicha && <Ficha {...ctx} a={anfFicha} fechar={() => setFicha(null)} />}
      {avisoEl}
    </>
  );
}
