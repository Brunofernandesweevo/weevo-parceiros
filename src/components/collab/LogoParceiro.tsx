"use client";

import { useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Parceiro } from "@/lib/collab";
import type { Acoes } from "./CollabApp";

// Logo do parceiro para as imagens de divulgação (migração 0036). O arquivo vai para a pasta pública "logos-parceiros"
// e o card guarda o endereço público. Trocar sobe um arquivo novo (o nome nunca se repete, para não ficar imagem velha
// guardada no navegador de ninguém).
const PASTA = "logos-parceiros";
const TIPOS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg" };
const MAXIMO = 5 * 1024 * 1024;

export default function LogoParceiro({ sb, p, acoes }: { sb: SupabaseClient; p: Parceiro; acoes: Acoes }) {
  const [ocupado, setOcupado] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const url = p.logo_url || "";

  const enviar = async (arquivo: File | undefined) => {
    if (entrada.current) entrada.current.value = "";
    if (!arquivo) return;
    const ext = TIPOS[arquivo.type];
    if (!ext) { acoes.avisar("O logo precisa ser PNG ou JPG"); return; }
    if (arquivo.size > MAXIMO) { acoes.avisar("O logo passa de 5 MB. Use uma imagem menor."); return; }
    setOcupado(true);
    try {
      const caminho = `${p.id}/logo-${Date.now()}.${ext}`;
      const up = await sb.storage.from(PASTA).upload(caminho, arquivo, { contentType: arquivo.type });
      if (up.error) {
        acoes.avisar(/bucket|not found/i.test(up.error.message) ? "Não salvou: falta aplicar a migração 0036 no Supabase" : "Não consegui enviar o logo: " + up.error.message);
        return;
      }
      const publico = sb.storage.from(PASTA).getPublicUrl(caminho).data.publicUrl;
      if (await acoes.salvar(p.id, { logo_url: publico })) acoes.avisar("Logo salvo");
    } finally {
      setOcupado(false);
    }
  };
  const remover = async () => {
    if (!window.confirm("Tirar o logo deste card? O arquivo continua guardado na pasta de logos.")) return;
    if (await acoes.salvar(p.id, { logo_url: "" })) acoes.avisar("Logo removido do card");
  };

  return (
    <div className="wv-logo-parceiro">
      <span className="rot">Logo do parceiro</span>
      <div className="lin">
        {url
          // eslint-disable-next-line @next/next/no-img-element
          ? <a href={url} target="_blank" rel="noopener" title="Abrir o logo"><img src={url} alt={`Logo de ${p.empresa || p.nome}`} /></a>
          : <span className="wv-mut">Nenhum logo ainda (PNG ou JPG, até 5 MB).</span>}
        <input ref={entrada} type="file" accept="image/png,image/jpeg" hidden aria-label={`Logo de ${p.nome}`} onChange={(e) => enviar(e.target.files?.[0])} />
        <button type="button" className="wv-b s" disabled={ocupado} onClick={() => entrada.current?.click()}>{ocupado ? "Enviando…" : url ? "Trocar logo" : "Enviar logo"}</button>
        {url && <button type="button" className="wv-b s" disabled={ocupado} onClick={remover}>Remover</button>}
      </div>
    </div>
  );
}
