"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ETAPA, linhaVazia, mesDe, mudarMes, resumoDoMes, rotuloMes, vieramNoTotal, type MesPadrao, type Parceiro } from "@/lib/collab";

// Aba "Parceiros padrão" (dentro de Todos os parceiros). Quem virou parceiro padrão no funil (botão no card
// concluído) aparece aqui, com o controle de cada mês: convites do mês oferecidos, quantos ele convidou e
// quantos convidados dele vieram. Fica na tabela collab_padrao_mes (migração 0031).
// "+ Adicionar parceiro padrão": escolhe alguém que já está no CRM ou cadastra quem ainda não está.
const fmtData = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");
const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export type NovoPadrao = { nome: string; empresa: string; whatsapp: string; segmento: string };

export default function ParceirosPadrao({ sb, padroes, todos, tornarPadrao, criarPadrao, abrir, deixarDeSer, avisar }: {
  sb: SupabaseClient;
  padroes: Parceiro[];
  todos: Parceiro[]; // para escolher quem vira padrão
  tornarPadrao: (p: Parceiro, desde: string) => Promise<boolean>;
  criarPadrao: (dados: NovoPadrao, desde: string) => Promise<boolean>;
  abrir: (id: string) => void;
  deixarDeSer: (p: Parceiro) => Promise<boolean>;
  avisar: (t: string) => void;
}) {
  const [mes, setMes] = useState(mesDe());
  const [linhas, setLinhas] = useState<MesPadrao[]>([]);
  const [erro, setErro] = useState("");
  const [tirando, setTirando] = useState<string | null>(null);
  const [adicionando, setAdicionando] = useState(false);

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

  // Só quem já era padrão no mês escolhido.
  const doMes = useMemo(() => padroes
    .filter((p) => !p.padrao_desde || mesDe(new Date(p.padrao_desde)) <= mes)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), [padroes, mes]);
  const resumo = resumoDoMes(doMes, linhas, mes);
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

      <div className="wv-kpis">
        <div className="wv-kpi"><div className="v">{resumo.parceiros}</div><div className="r">parceiros padrão</div></div>
        <div className="wv-kpi"><div className="v">{resumo.oferecidos}<small> de {resumo.parceiros}</small></div><div className="r">com os convites do mês oferecidos</div></div>
        <div className="wv-kpi"><div className="v">{resumo.convidados}</div><div className="r">convidados no mês</div></div>
        <div className="wv-kpi"><div className="v">{resumo.vieram}</div><div className="r">convidados que vieram</div></div>
      </div>

      <div className="wv-tab-wrap">
        <table className="wv-tab">
          <thead>
            <tr><th>Parceiro</th><th>Convites do mês oferecidos?</th><th>Convidou no mês</th><th>Vieram</th><th>Vieram no total</th><th>Observação do mês</th><th></th></tr>
          </thead>
          <tbody>
            {doMes.map((p) => {
              const l = linhaDe(p.id);
              return (
                <tr key={`${p.id}-${mes}`}>
                  <td>
                    <button type="button" className="wv-link" onClick={() => abrir(p.id)}><b>{p.nome}</b></button>
                    {p.empresa && <div>{p.empresa}</div>}
                    <div className="wv-mut">Padrão desde {fmtData(p.padrao_desde)}</div>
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
                  <td><Numero valor={l.convidados} rotulo={`Convidados de ${p.nome} no mês`} salvar={(n) => salvar(p.id, { convidados: n }, "Convidados salvos")} /></td>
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
            })}
            {doMes.length === 0 && (
              <tr><td colSpan={7} className="wv-mut">
                Nenhum parceiro padrão em {rotuloMes(mes)}. Use o botão + Adicionar parceiro padrão, ou o botão ★ Tornar parceiro padrão no card concluído do Funil.
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
      {adicionando && (
        <AdicionarPadrao candidatos={todos.filter((p) => !p.padrao_desde)} fechar={() => setAdicionando(false)}
          tornarPadrao={async (p, desde) => { const ok = await tornarPadrao(p, desde); if (ok) setAdicionando(false); }}
          criarPadrao={async (d, desde) => { const ok = await criarPadrao(d, desde); if (ok) setAdicionando(false); }} />
      )}
    </div>
  );
}

// Janela "Adicionar parceiro padrão": busca quem já está no CRM (qualquer etapa) ou cadastra alguém novo.
// Quem é cadastrado aqui entra direto como Concluído no funil, já marcado como padrão.
function AdicionarPadrao({ candidatos, fechar, tornarPadrao, criarPadrao }: {
  candidatos: Parceiro[];
  fechar: () => void;
  tornarPadrao: (p: Parceiro, desde: string) => Promise<void>;
  criarPadrao: (d: NovoPadrao, desde: string) => Promise<void>;
}) {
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

        <h3 className="wv-add-tit">Já está no CRM</h3>
        <input type="search" autoFocus placeholder="Buscar por nome, empresa ou WhatsApp" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar no CRM" />
        {t && (
          <ul className="wv-iguais">
            {achados.map((p) => (
              <li key={p.id}>
                <span><b>{p.nome}</b>{p.empresa && ` · ${p.empresa}`}<span className="wv-mut"> · {ETAPA[p.etapa]?.nome}</span></span>
                <button className="wv-b s p" disabled={salvando} onClick={() => rodar(() => tornarPadrao(p, desde))}>★ Tornar padrão</button>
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
          <button className="wv-b p" disabled={!novo.nome.trim() || salvando}
            onClick={() => rodar(() => criarPadrao({ nome: novo.nome.trim(), empresa: novo.empresa.trim(), whatsapp: novo.whatsapp.trim(), segmento: novo.segmento.trim() }, desde))}>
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
