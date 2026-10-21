"use client";

import { useMemo, useState } from "react";
import { ETAPAS_ATIVO, ETAPAS_INDICOU, ETAPAS_VEIO, PERFIS, SAIDAS, SEMP, SEM_PERFIL, SEM_PONTO, STATUSES, bateBusca, cleanEmpresa, fmtWhen, msgAgradecimento, rotuloPerfil, type Contato } from "@/lib/regras";
import { baixarCSV, copyText } from "@/lib/navegador";
import { criarClassificador, origemDoCodigo, quemIndicou, type Indicacao } from "@/lib/usos-cupom";
import { donoDoCupom, hojeSP, rotuloNaLP, type CupomAnfitriao } from "@/lib/parceiros";
import { ROTULO_ENVIO, dadosFaltando, estadoIcp, etiquetaWorkshop, icpPontosContato, proximaMensagem, temPerfilParceiro } from "@/lib/workshop";
import { erroAmigavel, type ContatoMin, type Ctx } from "./Crm";
import ModalAgradecer from "../ModalAgradecer";
import { CriarCupomAnfitriao, Ficha } from "./Anfitrioes";
import { NoWeevo } from "./PontosContato";
import { ModalDados, ModalExcluir, ModalIcp, ModalParceria } from "./ModalWorkshop";
import ModalIndicados from "./ModalIndicados";
import { possiveisDuplicados, validarTelefone } from "@/lib/ligar-dados";
import { LinhaDuplicado, LinhaTime, ModalEditarDados, ModalJuntar, SeloDono, Sugestoes, naoEDuplicado, useAviso, useIgnorados, useLigacoes, type ContatoLig } from "../LigarDados";

// Kanban do funil da etapa 1: só quem já recebeu pelo menos a primeira mensagem.
// Quem entrou pelo workshop sem algum dado essencial fica na coluna "Faltam dados" até ser completado.
const FALTAM = "Faltam dados";
const COLUNAS = STATUSES.filter((s) => s !== "A contatar");
const ENCERRADAS = SAIDAS;
const curto = (s: string) => (s === SEMP ? "Sem perfil" : s);
const SEM_INDICACAO = "__sem";
const COM_PERFIL = 3; // ICP a partir de 3 de 5 conta como "com perfil"

export default function Funil(ctx: Ctx) {
  const { d, sb, toast, recarregar } = ctx;
  const hoje = hojeSP();
  // Vindo do Painel (verificação dos anfitriões), já abre buscando a pessoa.
  const [busca, setBusca] = useState(ctx.filtroInicial);
  const [ponto, setPonto] = useState("");
  const [perfil, setPerfil] = useState("");
  const [nota, setNota] = useState(0);
  const [turma, setTurma] = useState("");
  const [filtroIcp, setFiltroIcp] = useState("");
  const [indicador, setIndicador] = useState("");
  const [verEncerradas, setVerEncerradas] = useState(true);
  const [mudou, setMudou] = useState<Record<string, string>>({}); // mudanças otimistas até recarregar
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [agradecer, setAgradecer] = useState<ContatoMin | null>(null);
  const [ficha, setFicha] = useState<string | null>(null);
  const [indicados, setIndicados] = useState<string | null>(null);
  const [verIcp, setVerIcp] = useState<string | null>(null);
  const [completar, setCompletar] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [excluir, setExcluir] = useState<string | null>(null);
  // Cupom direto no card "Interessado em parceria" (migração 0025).
  const [cupomPara, setCupomPara] = useState<string | null>(null);
  const [noSite, setNoSite] = useState<CupomAnfitriao | null>(null);
  const cupomDe = useMemo(() => {
    const m = new Map<string, CupomAnfitriao>();
    for (const cp of d.cuponsAnfitriao) {
      const dono = donoDoCupom(cp);
      if (dono && !m.has(dono)) m.set(dono, cp);
    }
    return m;
  }, [d.cuponsAnfitriao]);
  const copiarCupom = async (codigo: string) => toast((await copyText(codigo)) ? `Cupom ${codigo} copiado` : "Não deu para copiar. Tente de novo.");
  const anfFicha = ficha ? d.anfitrioes.find((a) => a.contato_id === ficha) : undefined;
  // Dados ligados (migração 0024): dono provável de código, dado achado no site, duplicados e quem é do time.
  const { lig, recarregarLig } = useLigacoes(true);
  const { ignorados, recarregarIgn } = useIgnorados(sb, true);
  const depois = async () => { await recarregar(); await recarregarLig(); await recarregarIgn(); };
  const { avisoEl, avisar } = useAviso(sb, depois);
  const [editar, setEditar] = useState<string | null>(null);
  const [juntar, setJuntar] = useState<[ContatoLig, ContatoLig] | null>(null);
  const duplicados = useMemo(() => possiveisDuplicados(d.contatos, ignorados), [d.contatos, ignorados]);
  const porIdLig = d.porId as unknown as Map<string, ContatoLig>;

  const statusDe = (c: ContatoMin) => mudou[c.id] ?? c.status;
  // Data do workshop em que a pessoa esteve: a que veio do weevoedu.com ou, para os antigos, a turma do cupom usado.
  const dataWs = (c: ContatoMin) => c.data_workshop || (ETAPAS_VEIO.includes(statusDe(c)) && c.cupom ? d.turmaDoCupom.get(c.cupom.toLowerCase()) || null : null);
  const faltam = (c: ContatoMin) => (c.origem === "workshop" ? dadosFaltando(c) : []);
  const comPerfil = (c: ContatoMin) => icpPontosContato(c.icp) >= COM_PERFIL;
  // Régua da mensagem de parceria: o que mandar agora (ou em quantos dias) para quem tem perfil de parceiro.
  const regua = (c: ContatoMin) => (temPerfilParceiro(c) ? proximaMensagem(d.envios.get(c.id) || {}, hoje) : undefined);
  const mandarHoje = (c: ContatoMin) => { const r = regua(c); return !!r && r.dias === 0; };

  // Quem indicou cada contato (cupom usado no weevoedu.com, cupom do ponto de contato, convite ao parceiro ou carteira).
  const indicacoes = useMemo(() => {
    const origem = origemDoCodigo(d.contatos, d.codigos, d.avulsos, ctx.nomeDe, d.cuponsPonto, d.cuponsAnfitriao);
    const pontoDoContato = new Map(d.cuponsPonto.filter((p) => p.contato_id).map((p) => [p.contato_id!, p.ponto_contato]));
    // Cupom antigo com o nome da pessoa: uso próprio não indica ninguém; repassado mostra o dono (nunca o código).
    const classificar = criarClassificador({ contatos: d.contatos, anfitrioes: new Set(d.anfitrioes.map((a) => a.contato_id)), responsaveis: d.responsaveis, origem });
    const m = new Map<string, Indicacao | null>();
    for (const c of d.contatos) if (!c.removido_em)
      m.set(c.id, quemIndicou(c, { usosPorTel: d.usosPorTel, origem, pontoDoContato, externos: d.externos, codigosDePonto: d.codigosDePonto, responsaveis: d.responsaveis, nomeDe: ctx.nomeDe, classificar }));
    return m;
  }, [d, ctx.nomeDe]);
  const indicadoPor = (c: ContatoMin) => indicacoes.get(c.id) || null;

  // Quem é do time Weevo/Grupo SB não entra nas listas de parceria.
  const base = useMemo(() => d.contatos.filter((c) => !c.removido_em && !c.do_time && statusDe(c) !== "A contatar"), [d.contatos, mudou]); // eslint-disable-line react-hooks/exhaustive-deps
  const pontos = useMemo(() => [...new Set(base.map((c) => c.ponto_contato || SEM_PONTO))].sort((a, b) => a.localeCompare(b, "pt")), [base]);
  const indicadores = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of base) { const q = indicadoPor(c)?.quem; if (q) m.set(q, (m.get(q) || 0) + 1); }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "pt"));
  }, [base, indicacoes]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtrados = useMemo(() => base.filter((c) => {
    if (ponto && (c.ponto_contato || SEM_PONTO) !== ponto) return false;
    if (perfil && (c.tipo || "") !== (perfil === SEM_PERFIL ? "" : perfil)) return false;
    if (nota && (c.nota || 0) < nota) return false;
    if (turma && dataWs(c) !== turma) return false;
    if (filtroIcp === "perfil" && !comPerfil(c)) return false;
    if (filtroIcp === "mandar" && !mandarHoje(c)) return false;
    if (filtroIcp && !["perfil", "mandar"].includes(filtroIcp) && estadoIcp(c) !== filtroIcp) return false;
    if (indicador === SEM_INDICACAO ? !!indicadoPor(c) : indicador && indicadoPor(c)?.quem !== indicador) return false;
    if (busca.trim() && !bateBusca(c as unknown as Contato, busca) && !(indicadoPor(c)?.quem || "").toLowerCase().includes(busca.trim().toLowerCase())) return false;
    return true;
  }), [base, ponto, perfil, nota, turma, filtroIcp, indicador, busca, indicacoes]); // eslint-disable-line react-hooks/exhaustive-deps

  // Turmas mais recentes, com quantos estiveram e quantos têm perfil: atalho para filtrar e chamar quem acabou de vir.
  const turmas = useMemo(() => {
    const m = new Map<string, { total: number; perfil: number; aConfirmar: number }>();
    for (const c of base) {
      const t = dataWs(c);
      if (!t) continue;
      const l = m.get(t) || { total: 0, perfil: 0, aConfirmar: 0 };
      l.total++;
      if (comPerfil(c)) l.perfil++;
      if (estadoIcp(c) === "sugerido") l.aConfirmar++;
      m.set(t, l);
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 10);
  }, [base]); // eslint-disable-line react-hooks/exhaustive-deps

  const temFaltam = filtrados.some((c) => faltam(c).length > 0);
  const colunas = [...(temFaltam ? [FALTAM] : []), ...COLUNAS.filter((s) => verEncerradas || !ENCERRADAS.includes(s))];
  const porColuna = (st: string) =>
    filtrados.filter((c) => (st === FALTAM ? faltam(c).length > 0 : statusDe(c) === st && !faltam(c).length))
      .sort((a, b) => (dataWs(b) || "").localeCompare(dataWs(a) || "") || (b.status_atualizado_em || "").localeCompare(a.status_atualizado_em || "") || a.nome.localeCompare(b.nome, "pt"));

  async function mover(id: string, st: string) {
    const c = d.porId.get(id);
    if (!c || statusDe(c) === st) return;
    if (st === FALTAM) return toast("Essa coluna é só de quem está sem algum dado. Use \"Completar dados\" no card.");
    setMudou((m) => ({ ...m, [id]: st }));
    const { error } = await sb.rpc("mudar_status", { p_id: id, p_status: st });
    if (error) {
      setMudou((m) => { const n = { ...m }; delete n[id]; return n; });
      return toast(erroAmigavel(error));
    }
    // A partir de "Anfitrião ativo" o banco cria o cadastro de anfitrião e os cupons (migração 0017). Em "Anfitrião
    // ativo", quem já tinha cadastro passa a Ativo e o que faltar vira pendência no Painel, sem travar (migração 0025).
    const virouAnfitriao = ETAPAS_ATIVO.includes(st) && !d.anfitrioes.some((a) => a.contato_id === id);
    let pendente = false;
    if (st === "Anfitrião ativo") {
      const { data: a, error: e2 } = await sb.rpc("ativar_parceiro", { p_contato: id });
      if (e2 && !/Could not find the function|PGRST202/.test(e2.message)) toast(erroAmigavel(e2));
      pendente = !!(a as { cadastro_pendente?: boolean } | null)?.cadastro_pendente;
    }
    toast(`${c.nome.split(" ")[0]} agora em "${curto(st)}"${virouAnfitriao ? " e já aparece em Anfitriões, com cupons próprios" : ""}${pendente ? ". O que falta no cadastro está nas Pendências do Painel." : ""}`);
    await recarregar();
    setMudou((m) => { const n = { ...m }; delete n[id]; return n; });
    // Já indicou: pergunta quem foi indicado, para contar e agradecer na aba Anfitriões.
    if (st === "Já indicou pessoas") setIndicados(id);
  }

  // Card em etapa de anfitrião sem cadastro (ex.: etapa mudada antes da migração 0017): cria na hora, sem mexer na etapa.
  async function criarAnfitriao(c: ContatoMin) {
    const { error } = await sb.rpc("garantir_anfitriao", { p_contato_id: c.id });
    if (error) return toast(erroAmigavel(error));
    toast(`${c.nome.split(" ")[0]} agora aparece em Anfitriões, com cupons próprios.`);
    await recarregar();
  }

  function exportar() {
    baixarCSV(`funil-${hoje}.csv`, ["Etapa", "Nome", "Empresa", "Cargo", "E-mail", "Indicado por", "Ponto de contato", "Perfil", "Nota", "Telefone", "Cupom", "Workshop", "ICP", "Atualizado"],
      colunas.flatMap((st) => porColuna(st).map((c) => [st, c.nome, cleanEmpresa(c.empresa), c.cargo, c.email, indicadoPor(c)?.quem || "", c.ponto_contato || SEM_PONTO, rotuloPerfil(c.tipo), c.nota ?? "", c.telefone, c.cupom || "",
        dataWs(c)?.split("-").reverse().join("/") || "", estadoIcp(c) === "sem" ? "" : `${icpPontosContato(c.icp)}/5 ${estadoIcp(c) === "confirmado" ? "confirmado" : "sugerido"}`, fmtWhen(c.status_atualizado_em)])));
  }

  const vc = verIcp ? d.porId.get(verIcp) : undefined;
  const cc = completar ? d.porId.get(completar) : undefined;
  const mc = mensagem ? d.porId.get(mensagem) : undefined;
  const xc = excluir ? d.porId.get(excluir) : undefined;
  const ehAnfitriao = (id: string) => d.anfitrioes.some((a) => a.contato_id === id);
  const ic = indicados ? d.porId.get(indicados) : undefined;
  // Indicados de cada parceiro (sem os tirados) e o parceiro que indicou cada contato.
  const { nIndicados, anfitriaoDe } = useMemo(() => {
    const n = new Map<string, number>(), de = new Map<string, string>();
    for (const v of d.convidados) if (v.etapa !== "Desistiu") {
      n.set(v.anfitriao_id, (n.get(v.anfitriao_id) || 0) + 1);
      if (v.contato_id) de.set(v.contato_id, v.anfitriao_id);
    }
    return { nIndicados: n, anfitriaoDe: de };
  }, [d.convidados]);

  return (
    <>
      <div className="crm-barra">
        <input type="search" placeholder="Buscar nome, empresa, cupom ou telefone" aria-label="Buscar no funil" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select aria-label="Ponto de contato" value={ponto} onChange={(e) => setPonto(e.target.value)}>
          <option value="">Todos os pontos de contato</option>
          {pontos.map((p) => <option key={p} value={p}>{p} ({base.filter((c) => (c.ponto_contato || SEM_PONTO) === p).length})</option>)}
        </select>
        <select aria-label="Perfil" value={perfil} onChange={(e) => setPerfil(e.target.value)}>
          <option value="">Todos os perfis</option>
          {PERFIS.map((p) => <option key={p.valor} value={p.valor || SEM_PERFIL}>{p.rotulo}</option>)}
        </select>
        <select aria-label="ICP" value={filtroIcp} onChange={(e) => setFiltroIcp(e.target.value)}>
          <option value="">Qualquer ICP</option>
          <option value="perfil">Com perfil (ICP {COM_PERFIL}+ de 5)</option>
          <option value="sugerido">ICP sugerido, a confirmar</option>
          <option value="confirmado">ICP confirmado</option>
          <option value="sem">Sem ICP</option>
          <option value="mandar">Mensagem de parceria para mandar hoje ({base.filter(mandarHoje).length})</option>
        </select>
        <select aria-label="Indicado por" value={indicador} onChange={(e) => setIndicador(e.target.value)}>
          <option value="">Indicado por qualquer pessoa</option>
          {indicadores.map(([q, n]) => <option key={q} value={q}>{q} ({n})</option>)}
          <option value={SEM_INDICACAO}>Sem indicação registrada</option>
        </select>
        <select aria-label="Nota mínima" value={nota} onChange={(e) => setNota(Number(e.target.value))}>
          <option value={0}>Qualquer nota</option>
          <option value={3}>Nota 3 ou mais</option>
          <option value={4}>Nota 4 ou mais</option>
          <option value={5}>Só nota 5</option>
        </select>
      </div>

      {turmas.length > 0 && (
        <div className="ws-turmas" role="group" aria-label="Filtrar por turma do workshop">
          <span className="sub">Workshops:</span>
          {turmas.map(([t, n]) => {
            const e = etiquetaWorkshop(t, hoje);
            return (
              <button key={t} type="button" className={`ws-turma ${e.classe} ${turma === t ? "ativa" : ""}`} aria-pressed={turma === t}
                onClick={() => setTurma(turma === t ? "" : t)}
                title={`${n.total} estiveram · ${n.perfil} com perfil (ICP ${COM_PERFIL}+) · ${n.aConfirmar} com ICP a confirmar`}>
                <b>{t.slice(8, 10)}/{t.slice(5, 7)}</b>
                <span>{n.total} {n.total === 1 ? "pessoa" : "pessoas"}{n.perfil ? ` · ${n.perfil} com perfil` : ""}</span>
              </button>
            );
          })}
          {turma && <button type="button" className="linkbtn" onClick={() => setTurma("")}>Ver todas</button>}
        </div>
      )}

      <div className="crm-barra">
        <label className="mini" style={{ fontSize: 14, color: "var(--fg)" }}>
          <input type="checkbox" style={{ width: "auto" }} checked={verEncerradas} onChange={(e) => setVerEncerradas(e.target.checked)} /> Mostrar saídas (faltou, sem interesse e sem perfil)
        </label>
        <button type="button" onClick={exportar}>Baixar CSV</button>
        <span className="sub">{filtrados.length} de {base.length} contatos já abordados. Arraste o card para mudar a etapa. Quem esteve no workshop mais recente aparece primeiro.</span>
      </div>

      <div className="kanban" role="list" aria-label="Funil por etapa">
        {colunas.map((st) => {
          const cards = porColuna(st);
          return (
            <section
              key={st}
              role="listitem"
              aria-label={`${curto(st)}: ${cards.length}`}
              className={`kb-col ${ENCERRADAS.includes(st) ? "encerrada" : ""} ${st === FALTAM ? "faltam" : ""} ${sobre === st ? "sobre" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setSobre(st); }}
              onDragLeave={() => setSobre((s) => (s === st ? null : s))}
              onDrop={(e) => { e.preventDefault(); setSobre(null); const id = e.dataTransfer.getData("text/plain") || arrastando; if (id) mover(id, st); }}
            >
              <header className="kb-cab"><span>{curto(st)}</span><b>{cards.length}</b></header>
              <div className="kb-cards">
                {cards.length === 0 && <p className="sub kb-vazio">Ninguém aqui</p>}
                {cards.slice(0, 200).map((c) => {
                  const ws = dataWs(c);
                  const et = ws ? etiquetaWorkshop(ws, hoje) : null;
                  const ei = estadoIcp(c);
                  const falta = faltam(c);
                  return (
                    <article
                      key={c.id}
                      className={`kb-card ${arrastando === c.id ? "arrastando" : ""} ${et ? et.classe : ""}`}
                      draggable
                      onDragStart={(e) => { e.dataTransfer.setData("text/plain", c.id); e.dataTransfer.effectAllowed = "move"; setArrastando(c.id); }}
                      onDragEnd={() => setArrastando(null)}
                    >
                      {et && <div className={`ws-data ${et.classe}`} title={`Esteve no workshop de ${ws!.split("-").reverse().join("/")}`}>{et.texto}</div>}
                      <div className="kb-nome">{c.nome}</div>
                      {(cleanEmpresa(c.empresa) || c.cargo) && <div className="kb-emp">{[cleanEmpresa(c.empresa), c.cargo].filter(Boolean).join(" · ")}</div>}
                      {(() => {
                        const ind = indicadoPor(c);
                        return ind
                          ? <div className="kb-indicou" title={`Como: ${ind.como}`}>Indicado por <b>{ind.quem}</b></div>
                          : c.origem === "workshop" ? <div className="kb-indicou sem">Indicação não registrada</div> : null;
                      })()}
                      {ETAPAS_ATIVO.includes(statusDe(c)) && !ehAnfitriao(c.id) && !mudou[c.id] && (
                        <div className="kb-alerta" role="status">
                          <span className="chip n1">Sem cadastro de anfitrião</span>
                          <button type="button" className="primary" style={{ marginTop: 4, width: "100%", justifyContent: "center" }} onClick={() => criarAnfitriao(c)}>Criar anfitrião</button>
                        </div>
                      )}
                      {statusDe(c) === "Interessado em parceria" && !c.do_time && !mudou[c.id] && (() => {
                        const cp = cupomDe.get(c.id);
                        return cp ? (
                          <div className="kb-indicou">
                            Cupom: <b className="mono">{cp.codigo}</b>{" "}
                            <button type="button" className="linkbtn" onClick={() => copiarCupom(cp.codigo)} aria-label={`Copiar o cupom ${cp.codigo}`}>Copiar</button>
                          </div>
                        ) : (
                          <button type="button" className="primary" style={{ marginTop: 4, width: "100%", justifyContent: "center" }} onClick={() => setCupomPara(c.id)}
                            title={`Criar o cupom de ${c.nome.split(" ")[0]} para repassar a quem quiser convidar`}>
                            Criar cupom
                          </button>
                        );
                      })()}
                      {anfitriaoDe.has(c.id) && <div className="kb-indicou">Anfitrião: <b>{ctx.nomeDe(anfitriaoDe.get(c.id)!)}</b></div>}
                      <div className="kb-chips">
                        {c.tipo && <span className={`chip ${c.tipo === "Parceiro" ? "parc" : "cli"}`}>{rotuloPerfil(c.tipo)}</span>}
                        {c.nota != null && <span className={`chip n${c.nota}`}>Nota {c.nota}</span>}
                        {c.veio_workshop && !et && <span className="chip veio">Já veio</span>}
                        {ei !== "sem" && (
                          <button type="button" className={`chip chip-btn ${ei === "confirmado" ? (comPerfil(c) ? "n5" : "n1") : "n3"}`} onClick={() => setVerIcp(c.id)}
                            title={ei === "confirmado" ? "ICP confirmado. Clique para ver ou corrigir." : "ICP sugerido pela pesquisa. Clique para conferir e confirmar."}>
                            ICP {icpPontosContato(c.icp)}/5{ei === "sugerido" ? " · confirmar" : ""}
                          </button>
                        )}
                        {falta.length > 0 && <span className="chip n1">Falta: {falta.join(", ")}</span>}
                        {!falta.length && c.telefone.trim() && validarTelefone(c.telefone).estado === "incompleto" && <span className="chip n1">Telefone incompleto</span>}
                      </div>
                      {c.tipo === "Parceiro" && !!lig?.donos[c.id]?.length && (
                        <SeloDono c={c} donos={lig.donos[c.id]} podeAgir depois={depois} avisar={avisar} editarDetalhes={(id) => setFicha(id)} />
                      )}
                      {!!lig?.sugestoes[c.id]?.length && <Sugestoes c={c} lista={lig.sugestoes[c.id]} sb={sb} depois={depois} avisar={avisar} />}
                      {!!duplicados.get(c.id)?.length && (
                        <LinhaDuplicado dups={duplicados.get(c.id)!} porId={porIdLig} podeAgir
                          juntar={(o) => setJuntar([c, o])} ignorar={(o) => naoEDuplicado(sb, c, o, avisar, depois)} />
                      )}
                      {lig?.time[c.id] && <LinhaTime c={c} motivo={lig.time[c.id]} sb={sb} depois={depois} avisar={avisar} />}
                      <div className="kb-meta">{c.ponto_contato || SEM_PONTO}{c.status_atualizado_em ? ` · ${fmtWhen(c.status_atualizado_em)}` : ""}</div>
                      {falta.length > 0 ? (
                        <button type="button" className="primary" style={{ width: "100%", justifyContent: "center" }} onClick={() => setCompletar(c.id)}>Completar dados</button>
                      ) : (
                        <select aria-label={`Etapa de ${c.nome}`} value={statusDe(c)} onChange={(e) => mover(c.id, e.target.value)}>
                          {STATUSES.map((s) => <option key={s} value={s}>{curto(s)}</option>)}
                        </select>
                      )}
                      {(() => {
                        const r = regua(c);
                        if (r === undefined) return null;
                        const rot = r === null ? "Mensagens de parceria enviadas" : r.tipo === "parceria_audio" ? "Mensagem de parceria" :
                          r.dias === 0 ? `Mandar ${ROTULO_ENVIO[r.tipo]} hoje` : `${ROTULO_ENVIO[r.tipo].replace(/^./, (x) => x.toUpperCase())} em ${r.dias} ${r.dias === 1 ? "dia" : "dias"}`;
                        return (
                          <button type="button" className={r && r.dias === 0 ? "primary" : ""} style={{ marginTop: 4, width: "100%", justifyContent: "center" }}
                            onClick={() => setMensagem(c.id)}>{rot}</button>
                        );
                      })()}
                      {ei === "sem" && et && (
                        <button type="button" style={{ marginTop: 4, width: "100%", justifyContent: "center" }} onClick={() => setVerIcp(c.id)}>Avaliar ICP</button>
                      )}
                      {ETAPAS_VEIO.includes(statusDe(c)) && c.ponto_contato && c.origem !== "workshop" && (
                        <button type="button" style={{ marginTop: 6, width: "100%", justifyContent: "center" }} onClick={() => setAgradecer(c)}
                          title={`Agradecer ${c.ponto_contato} por ter convidado ${c.nome}`}>
                          Agradecer quem convidou
                        </button>
                      )}
                      {ETAPAS_INDICOU.includes(statusDe(c)) && (
                        <button type="button" style={{ marginTop: 6, width: "100%", justifyContent: "center" }} onClick={() => setIndicados(c.id)}
                          title={`Escolher quem ${c.nome.split(" ")[0]} indicou`}>
                          Indicados ({nIndicados.get(c.id) || 0})
                        </button>
                      )}
                      <button type="button" className="linkbtn lapis" onClick={() => setEditar(c.id)} aria-label={`Editar dados de ${c.nome}`}>✎ Editar dados</button>
                      {!ehAnfitriao(c.id) && (
                        <button type="button" className="linkbtn kb-excluir" onClick={() => setExcluir(c.id)} aria-label={`Excluir ${c.nome}`}>Excluir</button>
                      )}
                    </article>
                  );
                })}
                {cards.length > 200 && <p className="sub kb-vazio">e mais {cards.length - 200}. Use os filtros.</p>}
              </div>
            </section>
          );
        })}
      </div>

      {cupomPara && (
        <CriarCupomAnfitriao {...ctx} anfitriao={cupomPara} interessado fechar={() => setCupomPara(null)}
          naoCriadoNoSite={(cp) => { setCupomPara(null); setNoSite(cp); }} />
      )}
      {noSite && (
        <NoWeevo {...ctx} cupom={noSite} tipo="anfitriao" parceiro={rotuloNaLP("pacote", ctx.nomeDe(donoDoCupom(noSite)))} fechar={() => setNoSite(null)} />
      )}
      {ic && <ModalIndicados ctx={ctx} c={ic} fechar={() => setIndicados(null)} />}
      {anfFicha && <Ficha {...ctx} a={anfFicha} fechar={() => setFicha(null)} />}
      {vc && <ModalIcp c={vc} sb={sb} toast={toast} recarregar={recarregar} fechar={() => setVerIcp(null)} abrirMensagem={() => { setVerIcp(null); setMensagem(vc.id); }} />}
      {xc && <ModalExcluir c={xc} sb={sb} toast={toast} recarregar={recarregar} fechar={() => setExcluir(null)} />}
      {mc && <ModalParceria c={mc} d={d} sb={sb} toast={toast} recarregar={recarregar} fechar={() => setMensagem(null)} />}
      {cc && <ModalDados c={cc} sb={sb} toast={toast} recarregar={recarregar} fechar={() => setCompletar(null)} />}
      {agradecer && (
        <ModalAgradecer para={agradecer.ponto_contato} telefone="" texto={msgAgradecimento(agradecer, d.contatos)} toast={toast} fechar={() => setAgradecer(null)} />
      )}
      {editar && d.porId.get(editar) && (
        <ModalEditarDados c={d.porId.get(editar)!} sb={sb} sugestoes={lig?.sugestoes[editar]} fechar={() => setEditar(null)} depois={depois} avisar={avisar} />
      )}
      {juntar && (
        <ModalJuntar a={juntar[0]} b={juntar[1]} anfitrioes={new Set(d.anfitrioes.map((a) => a.contato_id))} sb={sb} fechar={() => setJuntar(null)} depois={depois} avisar={avisar} />
      )}
      {avisoEl}
    </>
  );
}
