"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Parceiro } from "@/lib/collab";
import { caminhoDaImagem, chaveDaImagem, type Envio } from "@/lib/collab-envios";

// Espaço para anexar a imagem de um envio (uma por card e por envio). O arquivo fica na pasta privada "convites" do
// Supabase, que só aceita PNG e não deixa apagar nem trocar arquivo: trocar sobe um novo, remover só desliga do card.
// Qual arquivo vale fica em collab_ajustes (chave imagem_<card>_<envio>), igual para o time todo.
const PASTA = "convites";
const MUDOU = "weevo-imagem-envio"; // avisa a Rotina e o card, que podem estar abertos juntos
const LADO_MAXIMO = 1600;

async function paraPng(arquivo: File): Promise<Blob> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, LADO_MAXIMO / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, falha) => c.toBlob((b) => (b ? ok(b) : falha(new Error("imagem inválida"))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function ImagemEnvio({ sb, p, e, avisar }: { sb: SupabaseClient; p: Parceiro; e: Envio; avisar: (t: string) => void }) {
  const chave = chaveDaImagem(p.id, e.id);
  const [estado, setEstado] = useState<"lendo" | "vazia" | "pronta" | "erro">("lendo");
  const [imagem, setImagem] = useState<{ blob: Blob; url: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const vez = useRef(0); // só a leitura mais recente vale

  const ler = useCallback(async () => {
    const minha = ++vez.current;
    const { data, error } = await sb.from("collab_ajustes").select("valor").eq("chave", chave);
    if (minha !== vez.current) return;
    if (error) { setEstado("erro"); return; }
    const caminho = (data as { valor: { caminho?: string } }[] | null)?.[0]?.valor?.caminho;
    if (!caminho) { setImagem(null); setEstado("vazia"); return; }
    const arq = await sb.storage.from(PASTA).download(caminho);
    if (minha !== vez.current) return;
    if (arq.error || !arq.data) { setImagem(null); setEstado("erro"); return; }
    const blob = new Blob([arq.data], { type: "image/png" });
    setImagem({ blob, url: URL.createObjectURL(blob) });
    setEstado("pronta");
  }, [sb, chave]);
  useEffect(() => {
    ler();
    const ouvir = (ev: Event) => { if ((ev as CustomEvent<string>).detail === chave) ler(); };
    window.addEventListener(MUDOU, ouvir);
    return () => { vez.current++; window.removeEventListener(MUDOU, ouvir); };
  }, [ler, chave]);
  useEffect(() => () => { if (imagem) URL.revokeObjectURL(imagem.url); }, [imagem]);

  const guardar = async (caminho: string) => {
    const valor = { caminho };
    const r = await sb.from("collab_ajustes").update({ valor }).eq("chave", chave).select();
    const erro = r.error || (!r.data?.length ? (await sb.from("collab_ajustes").insert({ chave, valor }).select()).error : null);
    if (erro) throw erro;
    window.dispatchEvent(new CustomEvent(MUDOU, { detail: chave }));
  };
  const anexar = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    if (!arquivo.type.startsWith("image/")) { avisar("Escolha um arquivo de imagem"); return; }
    setOcupado(true);
    try {
      const png = await paraPng(arquivo);
      const caminho = caminhoDaImagem(p.id, e.id, Date.now());
      const up = await sb.storage.from(PASTA).upload(caminho, png, { contentType: "image/png" });
      if (up.error) throw up.error;
      await guardar(caminho);
      avisar("Imagem anexada");
    } catch {
      avisar("Não consegui anexar a imagem. Tente de novo.");
    }
    setOcupado(false);
    if (entrada.current) entrada.current.value = "";
  };
  const remover = async () => {
    if (!window.confirm(`Tirar a imagem "${e.imagem}" deste card?`)) return;
    setOcupado(true);
    try { await guardar(""); avisar("Imagem removida"); } catch { avisar("Não consegui remover a imagem"); }
    setOcupado(false);
  };
  const copiar = async () => {
    if (!imagem) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": imagem.blob })]);
      avisar("Imagem copiada: cole no WhatsApp");
    } catch { avisar("Não consegui copiar. Use Baixar imagem."); }
  };

  return (
    <div className="wv-imagem">
      <input ref={entrada} type="file" accept="image/*" hidden aria-label={`Imagem ${e.imagem}, ${p.nome}`} onChange={(ev) => anexar(ev.target.files?.[0])} />
      {estado === "lendo" && <span className="wv-mut">Carregando imagem…</span>}
      {estado === "erro" && <span className="wv-al risco"><span aria-hidden>⚠</span>Não consegui abrir a imagem. Anexe de novo ou recarregue a página.</span>}
      {estado === "vazia" && <span className="wv-al atencao"><span aria-hidden>◐</span>Falta anexar a imagem &quot;{e.imagem}&quot;</span>}
      {estado === "pronta" && imagem && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <a href={imagem.url} target="_blank" rel="noopener" title="Ver a imagem inteira"><img src={imagem.url} alt={`Imagem ${e.imagem}`} /></a>
          <button type="button" className="wv-b s" onClick={copiar}>Copiar imagem</button>
          <a className="wv-b s" href={imagem.url} download={`${e.imagem} - ${p.empresa || p.nome}.png`}>Baixar imagem</a>
        </>
      )}
      {estado !== "lendo" && <button type="button" className="wv-b s" disabled={ocupado} onClick={() => entrada.current?.click()}>{ocupado ? "Salvando…" : estado === "pronta" ? "Trocar" : "Anexar imagem"}</button>}
      {estado === "pronta" && <button type="button" className="wv-b s" disabled={ocupado} onClick={remover}>Remover</button>}
    </div>
  );
}
