"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { horaInicio, rotuloD, type Parceiro } from "@/lib/collab";
import { ENVIOS, textoDoEnvio } from "@/lib/collab-envios";
import ImagemEnvio from "./ImagemEnvio";

// As três mensagens dos grupos (D-7, D-1 e D0), já com a empresa, a data e a hora do card. Marcar o envio é no
// checklist da etapa ou na aba Rotina.
export default function MensagensGrupo({ sb, p, avisar, copiar }: { sb: SupabaseClient; p: Parceiro; avisar: (t: string) => void; copiar: (texto: string) => void }) {
  const falta = [!p.empresa.trim() && "a empresa", !p.data_collab && "a data da collab", !horaInicio(p) && "a hora de início"].filter(Boolean);
  return (
    <section className="wv-bloco">
      <h3>Mensagens dos grupos</h3>
      <p className="wv-mut">Envie a imagem com o texto como legenda.{p.data_collab && ` Hoje é ${rotuloD(p.data_collab)}.`}</p>
      {falta.length > 0 && <div className="wv-al atencao"><span aria-hidden>◐</span><span>Preencha {falta.join(", ")} nos dados do parceiro para o texto sair completo.</span></div>}
      {ENVIOS.map((e) => {
        const texto = textoDoEnvio(e, p);
        return (
          <details key={e.id} className="wv-envio">
            <summary><b>{e.dia ? `D-${e.dia}` : "D0"}</b> · Imagem &quot;{e.imagem}&quot; no {e.grupo}{p.checklist?.[e.id] ? " · enviada" : ""}</summary>
            <ImagemEnvio sb={sb} p={p} e={e} avisar={avisar} />
            <div className="wv-msg">{texto}</div>
            <button type="button" className="wv-b s" onClick={() => copiar(texto)}>Copiar mensagem</button>
          </details>
        );
      })}
    </section>
  );
}
