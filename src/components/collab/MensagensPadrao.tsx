"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ETAPA, ORDEM, type EtapaId, type Mensagem } from "@/lib/collab";

// Mensagens padrão (antiga coluna P/Q/R da aba Workshop em Collab). Como na planilha: para mudar uma mensagem já usada,
// crie uma versão nova com outro nome; o nome de uma versão existente não muda.
export default function MensagensPadrao({ sb, mensagens, setMensagens, avisar }: {
  sb: SupabaseClient; mensagens: Mensagem[]; setMensagens: (f: (l: Mensagem[]) => Mensagem[]) => void; avisar: (t: string) => void;
}) {
  const [nova, setNova] = useState<{ forma: string; etapa: EtapaId; texto: string } | null>(null);

  const salvar = async (m: Mensagem, patch: Partial<Mensagem>) => {
    // Só uma padrão por etapa.
    if (patch.padrao) {
      const outras = mensagens.filter((x) => x.etapa === (patch.etapa ?? m.etapa) && x.id !== m.id && x.padrao);
      for (const o of outras) await sb.from("collab_mensagens").update({ padrao: false }).eq("id", o.id);
      setMensagens((l) => l.map((x) => (outras.some((o) => o.id === x.id) ? { ...x, padrao: false } : x)));
    }
    const { data, error } = await sb.from("collab_mensagens").update({ ...patch, atualizado_em: new Date().toISOString() }).eq("id", m.id).select().single();
    if (error) return avisar("Não salvou: " + error.message);
    setMensagens((l) => l.map((x) => (x.id === m.id ? (data as Mensagem) : x)));
    avisar("Mensagem salva");
  };

  const criar = async () => {
    if (!nova) return;
    const { data, error } = await sb.from("collab_mensagens")
      .insert({ forma: nova.forma.trim(), etapa: nova.etapa, texto: nova.texto, padrao: !mensagens.some((m) => m.etapa === nova.etapa), ordem: mensagens.length + 1 })
      .select().single();
    if (error) return avisar(/duplicate|unique/i.test(error.message) ? "Já existe uma mensagem com esse nome" : "Não salvou: " + error.message);
    setMensagens((l) => [...l, data as Mensagem]);
    setNova(null);
    avisar("Mensagem criada");
  };

  return (
    <>
      <div className="wv-cabeca">
        <div>
          <h1>Mensagens <em>padrão</em></h1>
          <p>São as mesmas da planilha. {"{nome}"} e {"{remetente}"} entram sozinhos. Para atualizar uma mensagem já usada, crie uma versão nova com outro nome.</p>
        </div>
        <div className="wv-ferr">
          <button className="wv-b p" onClick={() => setNova({ forma: "", etapa: "a_abordar", texto: "" })}>+ Nova versão</button>
        </div>
      </div>

      {nova && (
        <div className="wv-bloco">
          <h3>Nova versão</h3>
          <div className="wv-form">
            <label>Nome da versão<input value={nova.forma} onChange={(e) => setNova({ ...nova, forma: e.target.value })} placeholder="Ex.: Workshop em Collab v2" /></label>
            <label>Etapa<select value={nova.etapa} onChange={(e) => setNova({ ...nova, etapa: e.target.value as EtapaId })}>
              {ORDEM.map((id) => <option key={id} value={id}>{ETAPA[id].nome}</option>)}
            </select></label>
            <label className="larga">Texto<textarea rows={8} value={nova.texto} onChange={(e) => setNova({ ...nova, texto: e.target.value })} /></label>
          </div>
          <div className="wv-linha">
            <button className="wv-b p" disabled={!nova.forma.trim() || !nova.texto.trim()} onClick={criar}>Criar</button>
            <button className="wv-b" onClick={() => setNova(null)}>Cancelar</button>
          </div>
        </div>
      )}

      <div className="wv-msgs">
        {ORDEM.map((id) => {
          const lista = mensagens.filter((m) => m.etapa === id);
          if (!lista.length) return null;
          return (
            <section key={id} className="wv-bloco">
              <h3><span className="num">{String(ORDEM.indexOf(id) + 1).padStart(2, "0")}</span>{ETAPA[id].nome}</h3>
              {lista.map((m) => <Editor key={m.id + m.texto + m.padrao + m.etapa} m={m} salvar={(patch) => salvar(m, patch)} />)}
            </section>
          );
        })}
        <p className="wv-mut">
          Etapas sem mensagem padrão ainda: {ORDEM.filter((id) => !mensagens.some((m) => m.etapa === id) && id !== "concluido").map((id) => ETAPA[id].nome).join(", ") || "nenhuma"}.
        </p>
      </div>
    </>
  );
}

function Editor({ m, salvar }: { m: Mensagem; salvar: (patch: Partial<Mensagem>) => void }) {
  const [texto, setTexto] = useState(m.texto);
  const [etapa, setEtapa] = useState(m.etapa);
  const mudou = texto !== m.texto || etapa !== m.etapa;
  return (
    <div style={{ display: "grid", gap: 8, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
      <div className="wv-linha" style={{ justifyContent: "space-between" }}>
        <b>{m.forma}{m.padrao && <span className="wv-tag t" style={{ marginLeft: 8 }}>Padrão</span>}</b>
        <div className="wv-linha">
          <select value={etapa} onChange={(e) => setEtapa(e.target.value)} aria-label="Etapa" style={{ width: "auto" }}>
            {ORDEM.map((id) => <option key={id} value={id}>{ETAPA[id].nome}</option>)}
          </select>
          {!m.padrao && <button className="wv-b s" onClick={() => salvar({ padrao: true })}>Tornar padrão</button>}
        </div>
      </div>
      <textarea rows={Math.min(14, Math.max(4, texto.split("\n").length + 2))} value={texto} onChange={(e) => setTexto(e.target.value)} aria-label={`Texto de ${m.forma}`} />
      {mudou && (
        <div className="wv-linha">
          <button className="wv-b p s" onClick={() => salvar({ texto, etapa })}>Salvar</button>
          <button className="wv-b s" onClick={() => { setTexto(m.texto); setEtapa(m.etapa); }}>Desfazer</button>
        </div>
      )}
    </div>
  );
}
