"use client";

import { copyText } from "@/lib/navegador";
import { phoneDigits, waHtml } from "@/lib/regras";

// Janela com o texto de agradecimento a quem convidou alguém que foi ao workshop:
// prévia, botão de copiar e botão que abre o WhatsApp já com o texto.
export default function ModalAgradecer({ para, telefone, texto, toast, fechar }: {
  para: string;
  telefone: string;
  texto: string;
  toast: (m: string) => void;
  fechar: () => void;
}) {
  const ph = phoneDigits(telefone);
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="agrTitle" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in">
        <h2 id="agrTitle">Agradecer {para}</h2>
        <p className="sub">
          Copie o texto e cole no WhatsApp, ou abra o WhatsApp direto com a mensagem pronta.
          {!ph && " Não temos o telefone de quem convidou, então o WhatsApp vai pedir para você escolher a conversa."}
        </p>
        <div className="preview" dangerouslySetInnerHTML={{ __html: waHtml(texto) }} />
        <div className="novo-actions">
          <button type="button" className="primary" autoFocus
            onClick={async () => toast((await copyText(texto)) ? "Agradecimento copiado. Cole no WhatsApp." : "Não deu para copiar. Tente de novo.")}>
            Copiar texto
          </button>
          <a className="btn" href={`https://wa.me/${ph}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener">
            Abrir no WhatsApp
          </a>
          <button type="button" onClick={fechar}>Fechar</button>
        </div>
      </div>
    </div>
  );
}
