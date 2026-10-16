"use client";

import { useRef } from "react";
import { copyText } from "@/lib/navegador";
import { phoneDigits, waHtml } from "@/lib/regras";

// Janela com o texto de agradecimento a quem convidou alguém que foi ao workshop:
// prévia, botão de copiar e botão que abre o WhatsApp já com o texto.
// aoAgradecer: chamado uma vez quando o texto é copiado ou o WhatsApp é aberto (guarda o dia do agradecimento).
export default function ModalAgradecer({ para, telefone, texto, toast, fechar, aoAgradecer }: {
  para: string;
  telefone: string;
  texto: string;
  toast: (m: string) => void;
  fechar: () => void;
  aoAgradecer?: () => void;
}) {
  const ph = phoneDigits(telefone);
  const feito = useRef(false);
  const registrar = () => {
    if (feito.current || !aoAgradecer) return;
    feito.current = true;
    aoAgradecer();
  };
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="agrTitle" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in">
        <h2 id="agrTitle">Agradecer {para}</h2>
        <p className="sub">
          Copie o texto e cole no WhatsApp, ou abra o WhatsApp direto com a mensagem pronta.
          {!ph && " Não temos o telefone de quem convidou, então o WhatsApp vai pedir para você escolher a conversa."}
          {aoAgradecer && " Ao copiar ou abrir o WhatsApp, o agradecimento fica registrado com a data de hoje."}
        </p>
        <div className="preview" dangerouslySetInnerHTML={{ __html: waHtml(texto) }} />
        <div className="novo-actions">
          <button type="button" className="primary" autoFocus
            onClick={async () => {
              const ok = await copyText(texto);
              if (ok) registrar();
              toast(ok ? "Agradecimento copiado. Cole no WhatsApp." : "Não deu para copiar. Tente de novo.");
            }}>
            Copiar texto
          </button>
          <a className="btn" href={`https://wa.me/${ph}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener" onClick={registrar}>
            Abrir no WhatsApp
          </a>
          <button type="button" onClick={fechar}>Fechar</button>
        </div>
      </div>
    </div>
  );
}
