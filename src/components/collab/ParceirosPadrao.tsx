"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ETAPA, TIPOS_PADRAO, linhaVazia, mesDe, mudarMes, resumoDoMes, rotuloMes, serieMensal, ultimosMeses, vieramNoTotal, type MesPadrao, type Parceiro, type TipoPadrao,
  codigoValido, donoDoCupom, mesDoUso, usosDoParceiro, type UsoCupom } from "@/lib/collab";
import GraficoPadrao, { type SerieGrafico } from "./GraficoPadrao";

// Aba "Parceiros padrão" (dentro de Todos os parceiros). Quem virou parceiro padrão no funil (botão no card
// concluído) aparece aqui, com o controle de cada mês: convites do mês oferecidos, quantos ele convidou e
// quantos convidados dele vieram. Fica na tabela collab_padrao_mes (migração 0031).
// "+ Adicionar parceiro padrão": escolhe alguém que já está no CRM ou cadastra quem ainda não está.
// Divididos em internos e externos (migração 0032), com gráficos dos últimos 6 meses.
const fmtData = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");
const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export type NovoPadrao = { nome: string; empresa: string; whatsapp: string; segmento: string };

type Filtro = "todos" | TipoPadrao | "sem";
const SERIES: SerieGrafico[] = TIPOS_PADRAO.map((t) => ({ id: t.id, nome: t.plural, classe: `s-${t.id}` }));
const MESES_GRAFICO = 6;

export default function ParceirosPadrao({ sb, padroes, todos, tornarPadrao, criarPadrao, abrir, deixarDeSer, mudarTipo, salvarCupons, avisar }: {
  sb: SupabaseClient;
  padroes: Parceiro[];
  todos: Parceiro[]; // para escolher quem vira padrão
  tornarPadrao: (p: Parceiro, desde: string, tipo: TipoPadrao) => Promise<boolean>;
  criarPadrao: (dados: NovoPadrao, desde: string, tipo: TipoPadrao) => Promise<boolean>;
  abrir: (id: string) => void;
  salvarCupons: (p: Parceiro, cupons: string[]) => Promise<boolean>;
  deixarDeSer: (p: Parceiro) => Promise<boolean>;
  mudarTipo: (p: Parceiro, tipo: TipoPadrao | null) => Promise<boolean>;
  avisar: (t: string) => void;
}) {
  const [mes, setMes] = useState(mesDe());
  const [linhas, setLinhas] = useState<MesPadrao[]>([]);
  const [erro, setErro] = useState("");
  const [tirando, setTirando] = useState<string | null>(null);
  const [adicionando, setAdicionando] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [pessoa, setPessoa] = useState(""); // "" = todas as pessoas

  const carregar = useCallback(async () => {
    const { data, error } = await sb.from("collab_padrao_mes").select("*");
    if (error) {
      setErro(/collab_padrao_mes|schema cache|does not exist/i.test(error.message)
        ? "Falta aplicar a migração 0031 no Supabase (arquivo 15_migracao_0031_parceiro_padrao.sql na pasta colar-no-supabase)."
        : error.message);
      return;
    }
    setErro("");
    setLinhas((data || []) as MesPadrao[]);
  }, [sb]);
  useEffect(() => { carregar(); }, [carregar]);

  // Usos dos cupons dos parceiros padrão (tabela usos_cupom: quem usou e quando, vindo do weevoedu.com).
  const [usos, setUsos] = useState<UsoCupom[]>([]);
  const [verUsos, setVerUsos] = useState<Parceiro | null>(null);
  const codigos = useMemo(() => [...new Set(padroes.flatMap((p) => p.cupons || []).map((c) => c.toLowerCase()))].sort(), [padroes]);
  useEffect(() => {
    if (!codigos.length) { setUsos([]); return; }
    let vivo = true;
    sb.from("usos_cupom").select("codigo, nome, email, whatsapp, empresa, situacao, turma, usado_em, registrado_em")
      .or(codigos.map((c) => `codigo.ilike.${c}`).join(","))
      .then(({ data, error }) => { if (vivo && !error) setUsos((data || []) as UsoCupom[]); });
    return () => { vivo = false; };
  }, [sb, codigos]);

  // Só quem já era padrão no mês escolhido.
  const doMes = useMemo(() => padroes
    .filter((p) => !p.padrao_desde || mesDe(new Date(p.padrao_desde)) <= mes)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), [padroes, mes]);
  const tipoDe = (p: Parceiro): Exclude<Filtro, "todos"> => p.padrao_tipo || "sem";
  const conta = (f: Exclude<Filtro, "todos">) => doMes.filter((p) => tipoDe(p) === f).length;
  const semTipo = conta("sem");
  // Filtro por pessoa: tabela, números do topo e gráficos mostram só ela.
  const pessoas = useMemo(() => [...padroes].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), [padroes]);
  const escolhida = pessoa ? todos.find((p) => p.id === pessoa) || null : null;
  const filtrados = escolhida ? doMes.filter((p) => p.id === escolhida.id)
    : filtro === "todos" ? doMes : doMes.filter((p) => tipoDe(p) === filtro);
  const resumo = resumoDoMes(filtrados, linhas, mes);
  // Grupos da tabela: Internos, Externos e (se houver) Sem tipo.
  const grupos = ([...TIPOS_PADRAO.map((t) => ({ id: t.id as Exclude<Filtro, "todos">, nome: t.plural })), { id: "sem" as const, nome: "Sem tipo" }])
    .map((g) => ({ ...g, lista: filtrados.filter((p) => tipoDe(p) === g.id) }))
    .filter((g) => g.lista.length > 0);
  // Gráficos: últimos 6 meses até o mês escolhido, por tipo (inclui quem já deixou de ser padrão).
  const meses = ultimosMeses(mes, MESES_GRAFICO);
  const serie = useMemo(() => serieMensal(todos, linhas, meses), [todos, linhas, meses.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const seriesGrafico: SerieGrafico[] = escolhida
    ? [{ id: "pessoa", nome: escolhida.nome, classe: `s-${escolhida.padrao_tipo || "interno"}` }]
    : SERIES;
  const pontos = (k: "convidados" | "vieram") => escolhida
    ? meses.map((m) => {
        const l = linhas.find((x) => x.parceiro_id === escolhida.id && x.mes === m);
        return { mes: m, valores: { pessoa: l?.[k] ?? 0 } };
      })
    : serie.map((pt) => ({ mes: pt.mes, valores: { interno: pt.interno[k], externo: pt.externo[k] } }));
  const semTipoNoGrafico = !escolhida && serie.reduce((s, pt) => s + pt.sem.convidados + pt.sem.vieram, 0) > 0;
  const linhaDe = (pid: string) => linhas.find((l) => l.parceiro_id === pid && l.mes === mes) || linhaVazia(pid, mes);

  // Grava a linha do mês: muda se já existe; senão, cria.
  const salvar = async (pid: string, patch: Partial<MesPadrao>, msg: string) => {
    const nova = { ...linhaDe(pid), ...patch };
    const { parceiro_id, mes: m, oferecido, oferecido_em, convidados, vieram, obs } = nova;
    const dados = { oferecido, oferecido_em, convidados, vieram, obs };
    let r = await sb.from("collab_padrao_mes").update(dados).eq("parceiro_id", parceiro_id).eq("mes", m).select();
    if (!r.error && !(r.data as unknown[] | null)?.length) r = await sb.from("collab_padrao_mes").insert({ parceiro_id, mes: m, ...dados }).select();
    if (r.error) { avisar("Não salvou: " + r.error.message); return false; }
    const gravada = ((r.data as MesPadrao[] | null)?.[0]) || nova;
    setLinhas((l) => [...l.filter((x) => !(x.parceiro_id === pid && x.mes === m)), gravada]);
    avisar(msg);
    return true;
  };

  if (erro) return <div className="wv-al risco" role="alert"><span aria-hidden>⚠</span><span><b>Risco:</b> {erro}</span></div>;

  return (
    <div className="wv-padroes">
      <div className="wv-mes" role="group" aria-label="Mês">
        <button className="wv-b s" onClick={() => setMes(mudarMes(mes, -1))} aria-label="Mês anterior">◀</button>
        <b>{rotuloMes(mes).replace(/^./, (c) => c.toUpperCase())}</b>
        <button className="wv-b s" onClick={() => setMes(mudarMes(mes, 1))} aria-label="Próximo mês">▶</button>
        {mes !== mesDe() && <button className="wv-b s" onClick={() => setMes(mesDe())}>Este mês</button>}
        <button className="wv-b p wv-mes-add" onClick={() => setAdicionando(true)}>+ Adicionar parceiro padrão</button>
      </div>

      <div className="wv-subabas wv-filtro-tipo" role="tablist" aria-label="Tipo de parceiro padrão">
        <button role="tab" aria-selected={!pessoa && filtro === "todos"} onClick={() => { setFiltro("todos"); setPessoa(""); }}>Todos <span className="n">{doMes.length}</span></button>
        {TIPOS_PADRAO.map((t) => (
          <button key={t.id} role="tab" aria-selected={!pessoa && filtro === t.id} onClick={() => { setFiltro(t.id); setPessoa(""); }}><i className={`wv-ponto s-${t.id}`} aria-hidden />{t.plural} <span className="n">{conta(t.id)}</span></button>
        ))}
        {(semTipo > 0 || filtro === "sem") && <button role="tab" aria-selected={!pessoa && filtro === "sem"} onClick={() => { setFiltro("sem"); setPessoa(""); }}>Sem tipo <span className="n">{semTipo}</span></button>}
        <label className="wv-filtro-pessoa">
          <span>Pessoa</span>
          <select value={pessoa} onChange={(e) => { setPessoa(e.target.value); if (e.target.value) setFiltro("todos"); }} aria-label="Filtrar por pessoa">
            <option value="">Todas as pessoas</option>
            {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}{p.empresa ? ` · ${p.empresa}` : ""}</option>)}
          </select>
          {pessoa && <button type="button" className="wv-b s" onClick={() => setPessoa("")}>Limpar</button>}
        </label>
      </div>
      {semTipo > 0 && (
        <div className="wv-al atencao" role="status"><span aria-hidden>⚠</span><span><b>Atenção:</b> {semTipo === 1 ? "1 parceiro padrão está" : `${semTipo} parceiros padrão estão`} sem tipo. Escolha Interno ou Externo na coluna Tipo da tabela.</span></div>
      )}

      <div className="wv-kpis">
        <div className="wv-kpi"><div className="v">{resumo.parceiros}</div><div className="r">parceiros padrão</div></div>
        <div className="wv-kpi"><div className="v">{resumo.oferecidos}<small> de {resumo.parceiros}</small></div><div className="r">com os convites do mês oferecidos</div></div>
        <div className="wv-kpi"><div className="v">{resumo.convidados}</div><div className="r">convidados no mês</div></div>
        <div className="wv-kpi"><div className="v">{resumo.vieram}</div><div className="r">convidados que vieram</div></div>
      </div>

      <div className="wv-grafs">
        <GraficoPadrao titulo="Convidados por mês" subtitulo={`${escolhida ? `Quantos ${escolhida.nome} convidou` : "Quantos os parceiros padrão convidaram"} · ${rotuloMes(meses[0])} a ${rotuloMes(mes)}`}
          series={seriesGrafico} pontos={pontos("convidados")} destaque={mes} />
        <GraficoPadrao titulo="Vieram por mês" subtitulo={`${escolhida ? `Convidados de ${escolhida.nome} que vieram` : "Convidados deles que vieram"} · ${rotuloMes(meses[0])} a ${rotuloMes(mes)}`}
          series={seriesGrafico} pontos={pontos("vieram")} destaque={mes} />
      </div>
      {semTipoNoGrafico && <p className="wv-mut" style={{ margin: 0, fontSize: 12 }}>Os números de parceiros sem tipo não entram nos gráficos até você escolher Interno ou Externo.</p>}

      <div className="wv-tab-wrap">
        <table className="wv-tab">
          <thead>
            <tr><th>Parceiro</th><th>Tipo</th><th>Convites do mês oferecidos?</th><th>Convidou no mês</th><th>Vieram</th><th>Vieram no total</th><th>Observação do mês</th><th></th></tr>
          </thead>
          <tbody>
            {grupos.map((g) => [
              <tr key={`g-${g.id}`} className="wv-grupo"><th colSpan={8} scope="colgroup">
                {g.id !== "sem" && <i className={`wv-ponto s-${g.id}`} aria-hidden />}{g.nome} <span className="wv-mut">· {g.lista.length}</span>
              </th></tr>,
              ...g.lista.map((p) => {
              const l = linhaDe(p.id);
              return (
                <tr key={`${p.id}-${mes}`}>
                  <td>
                    <button type="button" className="wv-link" onClick={() => abrir(p.id)}><b>{p.nome}</b></button>
                    {p.empresa && <div>{p.empresa}</div>}
                    <Cupons p={p} todos={todos} avisar={avisar} salvar={(c) => salvarCupons(p, c)} />
                    <div className="wv-mut">Padrão desde {fmtData(p.padrao_desde)}</div>
                  </td>
                  <td>
                    <select aria-label={`Tipo de ${p.nome}`} value={p.padrao_tipo || ""} className={p.padrao_tipo ? "" : "wv-sem-tipo"}
                      onChange={(e) => mudarTipo(p, (e.target.value || null) as TipoPadrao | null)}>
                      <option value="">Escolher…</option>
                      {TIPOS_PADRAO.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                    </select>
                  </td>
                  <td>
                    <label className="wv-oferecido">
                      <input type="checkbox" checked={l.oferecido}
                        onChange={(e) => salvar(p.id, { oferecido: e.target.checked, oferecido_em: e.target.checked ? hoje() : null },
                          e.target.checked ? `Convites de ${rotuloMes(mes)} oferecidos a ${p.nome}` : "Desmarcado")} />
                      {l.oferecido ? <span>Sim{l.oferecido_em && <span className="wv-mut"> · {fmtData(l.oferecido_em)}</span>}</span>
                        : <span className="wv-falta">Ainda não</span>}
                    </label>
                  </td>
                  <td>
                    <Numero valor={l.convidados} rotulo={`Convidados de ${p.nome} no mês`} salvar={(n) => salvar(p.id, { convidados: n }, "Convidados salvos")} />
                    {(p.cupons || []).length > 0 && (() => {
                      const n = usosDoParceiro(p, usos).filter((u) => mesDoUso(u) === mes).length;
                      return <button type="button" className="wv-usos" onClick={() => setVerUsos(p)} title="Ver quem usou os cupons e quando">{n === 1 ? "1 uso" : `${n} usos`} do cupom no mês</button>;
                    })()}
                  </td>
                  <td><Numero valor={l.vieram} rotulo={`Convidados de ${p.nome} que vieram`} salvar={(n) => salvar(p.id, { vieram: n }, "Salvo")} /></td>
                  <td>{vieramNoTotal(p.id, linhas)}</td>
                  <td><Texto valor={l.obs} rotulo={`Observação de ${p.nome} no mês`} salvar={(t) => salvar(p.id, { obs: t }, "Observação salva")} /></td>
                  <td>
                    {tirando === p.id ? (
                      <span className="wv-linha" style={{ flexWrap: "nowrap" }}>
                        <button className="wv-b s" onClick={async () => { if (await deixarDeSer(p)) setTirando(null); }}>Sim, tirar</button>
                        <button className="wv-b s" onClick={() => setTirando(null)}>Não</button>
                      </span>
                    ) : (
                      <button className="wv-b s" title="Tira da lista de parceiros padrão (o histórico dos meses fica guardado)" onClick={() => setTirando(p.id)}>Deixar de ser padrão</button>
                    )}
                  </td>
                </tr>
              );
            })])}
            {filtrados.length === 0 && (
              <tr><td colSpan={8} className="wv-mut">
                {doMes.length === 0
                  ? `Nenhum parceiro padrão em ${rotuloMes(mes)}. Use o botão + Adicionar parceiro padrão, ou o botão ★ Tornar parceiro padrão no card concluído do Funil.`
                  : escolhida ? `${escolhida.nome} ainda não era parceiro padrão em ${rotuloMes(mes)}.` : "Nenhum parceiro padrão desse tipo neste mês."}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
      {verUsos && <UsosDoCupom p={verUsos} usos={usosDoParceiro(verUsos, usos)} mes={mes} fechar={() => setVerUsos(null)} />}
      {adicionando && (
        <AdicionarPadrao candidatos={todos.filter((p) => !p.padrao_desde)} fechar={() => setAdicionando(false)}
          tipoInicial={filtro === "interno" || filtro === "externo" ? filtro : null}
          tornarPadrao={async (p, desde, tipo) => { const ok = await tornarPadrao(p, desde, tipo); if (ok) setAdicionando(false); }}
          criarPadrao={async (d, desde, tipo) => { const ok = await criarPadrao(d, desde, tipo); if (ok) setAdicionando(false); }} />
      )}
    </div>
  );
}

// Janela "Adicionar parceiro padrão": busca quem já está no CRM (qualquer etapa) ou cadastra alguém novo.
// Quem é cadastrado aqui entra direto como Concluído no funil, já marcado como padrão.
function AdicionarPadrao({ candidatos, fechar, tipoInicial, tornarPadrao, criarPadrao }: {
  candidatos: Parceiro[];
  fechar: () => void;
  tipoInicial: TipoPadrao | null;
  tornarPadrao: (p: Parceiro, desde: string, tipo: TipoPadrao) => Promise<void>;
  criarPadrao: (d: NovoPadrao, desde: string, tipo: TipoPadrao) => Promise<void>;
}) {
  const [tipo, setTipo] = useState<TipoPadrao | null>(tipoInicial);
  const [busca, setBusca] = useState("");
  const [desde, setDesde] = useState(hoje());
  const [novo, setNovo] = useState<NovoPadrao>({ nome: "", empresa: "", whatsapp: "", segmento: "" });
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") fechar(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [fechar]);
  const t = busca.trim().toLowerCase();
  const digitos = t.replace(/\D/g, "");
  const achados = t
    ? candidatos.filter((p) => `${p.nome} ${p.empresa} ${p.segmento}`.toLowerCase().includes(t)
        || (digitos.length >= 4 && p.whatsapp.replace(/\D/g, "").includes(digitos))).slice(0, 8)
    : [];
  const campo = (k: keyof NovoPadrao) => ({ value: novo[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setNovo({ ...novo, [k]: e.target.value }) });
  const rodar = async (f: () => Promise<void>) => { setSalvando(true); await f(); setSalvando(false); };

  return (
    <div className="wv-modal" onClick={fechar}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Adicionar parceiro padrão">
        <h2>Adicionar parceiro padrão</h2>
        <label className="wv-mut" style={{ display: "grid", gap: 4, fontSize: 12 }}>Padrão desde
          <input type="date" value={desde} max={hoje()} onChange={(e) => setDesde(e.target.value || hoje())} style={{ maxWidth: 200 }} />
        </label>
        <fieldset className="wv-tipo-escolha">
          <legend>Interno ou externo?</legend>
          {TIPOS_PADRAO.map((t) => (
            <label key={t.id}><input type="radio" name="tipo-padrao" checked={tipo === t.id} onChange={() => setTipo(t.id)} />{t.nome}</label>
          ))}
          {!tipo && <span className="wv-falta">Escolha antes de adicionar</span>}
        </fieldset>

        <h3 className="wv-add-tit">Já está no CRM</h3>
        <input type="search" autoFocus placeholder="Buscar por nome, empresa ou WhatsApp" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar no CRM" />
        {t && (
          <ul className="wv-iguais">
            {achados.map((p) => (
              <li key={p.id}>
                <span><b>{p.nome}</b>{p.empresa && ` · ${p.empresa}`}<span className="wv-mut"> · {ETAPA[p.etapa]?.nome}</span></span>
                <button className="wv-b s p" disabled={salvando || !tipo} onClick={() => tipo && rodar(() => tornarPadrao(p, desde, tipo))}>★ Tornar padrão</button>
              </li>
            ))}
            {achados.length === 0 && <li className="wv-mut">Ninguém com esse nome no CRM. Cadastre abaixo.</li>}
          </ul>
        )}

        <h3 className="wv-add-tit">Ainda não está no CRM</h3>
        <div className="wv-form">
          <label className="larga">Nome<input {...campo("nome")} /></label>
          <label>Empresa<input {...campo("empresa")} /></label>
          <label>WhatsApp<input {...campo("whatsapp")} inputMode="tel" /></label>
          <label>Segmento<input {...campo("segmento")} /></label>
        </div>
        <p className="wv-mut" style={{ margin: 0, fontSize: 12 }}>Entra no funil já em Concluído, marcado como parceiro padrão.</p>
        <div className="wv-linha">
          <button className="wv-b p" disabled={!novo.nome.trim() || salvando || !tipo}
            onClick={() => tipo && rodar(() => criarPadrao({ nome: novo.nome.trim(), empresa: novo.empresa.trim(), whatsapp: novo.whatsapp.trim(), segmento: novo.segmento.trim() }, desde, tipo))}>
            {salvando ? "Salvando…" : "Cadastrar como parceiro padrão"}
          </button>
          <button className="wv-b" onClick={fechar}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}

// Número editável: salva ao sair do campo ou com Enter. Vazio = não informado.
function Numero({ valor, rotulo, salvar }: { valor: number | null; rotulo: string; salvar: (n: number | null) => Promise<boolean> }) {
  const [v, setV] = useState(valor == null ? "" : String(valor));
  useEffect(() => { setV(valor == null ? "" : String(valor)); }, [valor]);
  const concluir = () => {
    const t = v.trim();
    const n = t === "" ? null : Math.round(Number(t));
    if (n !== null && (!Number.isFinite(n) || n < 0)) { setV(valor == null ? "" : String(valor)); return; }
    if (n !== valor) salvar(n);
  };
  return (
    <input className="wv-num" type="number" min={0} inputMode="numeric" aria-label={rotulo} placeholder="—" value={v}
      onChange={(e) => setV(e.target.value)} onBlur={concluir}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { setV(valor == null ? "" : String(valor)); } }} />
  );
}

function Texto({ valor, rotulo, salvar }: { valor: string; rotulo: string; salvar: (t: string) => Promise<boolean> }) {
  const [v, setV] = useState(valor);
  useEffect(() => { setV(valor); }, [valor]);
  return (
    <input aria-label={rotulo} placeholder="Ex.: mandou no grupo dele" value={v} maxLength={300}
      onChange={(e) => setV(e.target.value)} onBlur={() => { if (v.trim() !== valor) salvar(v.trim()); }}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setV(valor); }} />
  );
}

// Cupons que representam o parceiro: etiquetas com × para tirar e "+ cupom" para incluir.
function Cupons({ p, todos, salvar, avisar }: { p: Parceiro; todos: Parceiro[]; salvar: (c: string[]) => Promise<boolean>; avisar: (t: string) => void }) {
  const [novo, setNovo] = useState<string | null>(null);
  const [tirando, setTirando] = useState<string | null>(null);
  const lista = p.cupons || [];
  const incluir = async () => {
    const c = (novo || "").trim();
    if (!c) { setNovo(null); return; }
    if (!codigoValido(c)) { avisar("Cupom só com letras, números, _ e - (sem espaço)"); return; }
    if (lista.some((x) => x.toLowerCase() === c.toLowerCase())) { setNovo(null); return; }
    const dono = donoDoCupom(c, todos, p.id);
    if (dono) { avisar(`Esse cupom já está com ${dono.nome}`); return; }
    if (await salvar([...lista, c])) { setNovo(null); avisar(`Cupom ${c} ligado a ${p.nome}`); }
  };
  return (
    <div className="wv-cupons" aria-label={`Cupons de ${p.nome}`}>
      {lista.map((c) => tirando === c ? (
        <span key={c} className="wv-cupom tirar">Tirar {c}?
          <button type="button" onClick={async () => { if (await salvar(lista.filter((x) => x !== c))) { setTirando(null); avisar(`Cupom ${c} tirado`); } }}>Sim</button>
          <button type="button" onClick={() => setTirando(null)}>Não</button>
        </span>
      ) : (
        <span key={c} className="wv-cupom">🎟 {c}<button type="button" aria-label={`Tirar o cupom ${c}`} onClick={() => setTirando(c)}>×</button></span>
      ))}
      {novo === null ? (
        <button type="button" className="wv-cupom-mais" onClick={() => setNovo("")}>+ cupom</button>
      ) : (
        <input className="wv-cupom-campo" autoFocus value={novo} placeholder="Código do cupom" aria-label={`Novo cupom de ${p.nome}`} maxLength={60}
          onChange={(e) => setNovo(e.target.value.replace(/\s/g, ""))} onBlur={incluir}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); incluir(); } if (e.key === "Escape") { e.stopPropagation(); setNovo(null); } }} />
      )}
    </div>
  );
}

// Janela "Usos do cupom": quem usou os cupons do parceiro, quando e em qual turma.
function UsosDoCupom({ p, usos, mes, fechar }: { p: Parceiro; usos: UsoCupom[]; mes: string; fechar: () => void }) {
  const [todosMeses, setTodosMeses] = useState(false);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") fechar(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [fechar]);
  const lista = todosMeses ? usos : usos.filter((u) => mesDoUso(u) === mes);
  const dataHora = (u: UsoCupom) => new Date(u.usado_em || u.registrado_em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="wv-modal" onClick={fechar}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Usos dos cupons de ${p.nome}`} className="wv-usos-modal">
        <h2>Quem usou os cupons de {p.nome}</h2>
        <div className="wv-cupons">{(p.cupons || []).map((c) => <span key={c} className="wv-cupom">🎟 {c}</span>)}</div>
        <div className="wv-subabas" role="tablist" aria-label="Período">
          <button role="tab" aria-selected={!todosMeses} onClick={() => setTodosMeses(false)}>{rotuloMes(mes).replace(/^./, (c) => c.toUpperCase())} <span className="n">{usos.filter((u) => mesDoUso(u) === mes).length}</span></button>
          <button role="tab" aria-selected={todosMeses} onClick={() => setTodosMeses(true)}>Todos os meses <span className="n">{usos.length}</span></button>
        </div>
        {lista.length ? (
          <div className="wv-tab-wrap">
            <table className="wv-tab">
              <thead><tr><th>Quando</th><th>Quem</th><th>Contato</th><th>Cupom</th><th>Turma</th><th>Situação</th></tr></thead>
              <tbody>
                {lista.map((u, i) => (
                  <tr key={`${u.codigo}-${u.email}-${i}`}>
                    <td style={{ whiteSpace: "nowrap" }}>{dataHora(u)}</td>
                    <td><b>{u.nome || "Sem nome"}</b>{u.empresa && <div className="wv-mut">{u.empresa}</div>}</td>
                    <td>{u.whatsapp && <div>{u.whatsapp}</div>}{u.email && <div className="wv-mut">{u.email}</div>}</td>
                    <td>{u.codigo}</td>
                    <td>{u.turma}</td>
                    <td>{u.situacao}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="wv-mut">Ninguém usou esses cupons {todosMeses ? "ainda" : `em ${rotuloMes(mes)}`}. Os usos chegam do site weevoedu.com.</p>
        )}
        <p className="wv-mut" style={{ margin: 0, fontSize: 12 }}>Use esta lista para preencher "Convidou no mês" e "Vieram". O número não é preenchido sozinho.</p>
        <div className="wv-linha"><button className="wv-b" onClick={fechar}>Fechar</button></div>
      </div>
    </div>
  );
}
