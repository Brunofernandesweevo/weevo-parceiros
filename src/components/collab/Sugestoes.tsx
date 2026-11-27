"use client";

import { useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { chavePessoa, possiveisRepetidos, type Parceiro } from "@/lib/collab";
import type { Acoes } from "./CollabApp";

type Perfil = {
  chave: string; nome: string; empresa: string; telefone: string; perfil: string; nota: number | null; icp: string; situacao_icp: string;
  segmento: string; potencial_collab: string; motivo_collab: string; resumo: string; excluido: string;
};

// Aba "Sugestões" da planilha: donos de empresa B2B com potencial de collab, melhores notas primeiro,
// sem quem já está no funil.
export default function Sugestoes({ sb, parceiros, acoes, abrir }: {
  sb: SupabaseClient; parceiros: Parceiro[]; acoes: Acoes; abrir: (id: string) => void;
}) {
  const [perfis, setPerfis] = useState<Perfil[] | null>(null);
  const [segmento, setSegmento] = useState("");
  const [busca, setBusca] = useState("");
  const [todos, setTodos] = useState(false);
  const [limite, setLimite] = useState(30);

  useEffect(() => {
    (async () => {
      const lista: Perfil[] = [];
      for (let de = 0; ; de += 1000) {
        const { data, error } = await sb.from("collab_perfis")
          .select("chave, nome, empresa, telefone, perfil, nota, icp, situacao_icp, segmento, potencial_collab, motivo_collab, resumo, excluido")
          .range(de, de + 999);
        if (error || !data?.length) break;
        lista.push(...(data as Perfil[]));
        if (data.length < 1000) break;
      }
      setPerfis(lista);
    })();
  }, [sb]);

  const noFunil = useMemo(() => {
    const s = new Set<string>();
    for (const p of parceiros) { s.add(chavePessoa(p.nome, p.whatsapp)); s.add(chavePessoa(p.nome, "")); }
    return s;
  }, [parceiros]);

  const segmentos = useMemo(() => [...new Set((perfis || []).map((p) => p.segmento).filter(Boolean))].sort(), [perfis]);
  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return (perfis || [])
      .filter((p) => !p.excluido && (todos || /^sim$/i.test(p.potencial_collab)))
      .filter((p) => !noFunil.has(chavePessoa(p.nome, p.telefone)) && !noFunil.has(chavePessoa(p.nome, "")))
      .filter((p) => !segmento || p.segmento === segmento)
      .filter((p) => !t || `${p.nome} ${p.empresa} ${p.segmento}`.toLowerCase().includes(t))
      .sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1) || a.nome.localeCompare(b.nome));
  }, [perfis, todos, noFunil, segmento, busca]);

  const abordar = async (p: Perfil) => {
    const novo = await acoes.criar({
      nome: p.nome, empresa: p.empresa, whatsapp: p.telefone, segmento: p.segmento === "Sem segmento" ? "" : p.segmento,
      nota: p.nota, por_que: p.motivo_collab || p.resumo, origem: "sugestao",
    });
    if (novo) { acoes.avisar(`${p.nome} entrou em Parceiros a abordar`); abrir(novo.id); }
  };

  return (
    <>
      <div className="wv-cabeca">
        <div>
          <h1>Sugestões de <em>collab</em></h1>
          <p>POP etapa 1: dono de empresa B2B com muitos clientes empresários e contato próximo com eles. Quem já está no funil sai da lista.</p>
        </div>
        <div className="wv-ferr">
          <input type="search" placeholder="Buscar…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
          <select value={segmento} onChange={(e) => setSegmento(e.target.value)} aria-label="Segmento">
            <option value="">Todos os segmentos</option>
            {segmentos.map((s) => <option key={s}>{s}</option>)}
          </select>
          <label className="wv-mut" style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} style={{ width: "auto" }} />
            Ver toda a Base de perfis
          </label>
        </div>
      </div>

      {perfis === null && <p className="wv-mut">Carregando a Base de perfis…</p>}
      {perfis?.length === 0 && (
        <div className="wv-caixa">
          A Base de perfis ainda está vazia no sistema. Ela chega quando o script da planilha roda pela primeira vez
          (menu <b>CRM novo → Enviar tudo agora</b> na planilha).
        </div>
      )}
      {!!perfis?.length && (
        <div className="wv-tab-wrap">
          <table className="wv-tab">
            <thead><tr><th>Nome</th><th>Empresa</th><th>Segmento</th><th>Nota</th><th>Por que sugerir</th><th></th></tr></thead>
            <tbody>
              {lista.slice(0, limite).map((p) => (
                <tr key={p.chave}>
                  <td><b>{p.nome}</b><div className="wv-mut">{p.telefone || "sem WhatsApp"}</div></td>
                  <td>{p.empresa}</td>
                  <td>{p.segmento}</td>
                  <td>{p.nota ?? ""}</td>
                  <td className="wv-mut">{p.motivo_collab || p.resumo}</td>
                  <td>{(() => {
                    // Mesma pessoa com outro nome ou empresa escrita diferente (ex.: Rilayne · Fly Sales): não sugere de novo.
                    const ja = possiveisRepetidos({ nome: p.nome, empresa: p.empresa, whatsapp: p.telefone }, parceiros)[0];
                    return ja
                      ? <button className="wv-b s" title={`Já no funil como ${ja.p.nome} (${ja.motivo})`} onClick={() => abrir(ja.p.id)}>Já no funil: {ja.p.nome}</button>
                      : <button className="wv-b p s" onClick={() => abordar(p)}>Abordar</button>;
                  })()}</td>
                </tr>
              ))}
              {lista.length === 0 && <tr><td colSpan={6} className="wv-mut">Ninguém com esse filtro.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {lista.length > limite && <div><button className="wv-b" onClick={() => setLimite(limite + 30)}>Ver mais 30 (de {lista.length})</button></div>}
    </>
  );
}
