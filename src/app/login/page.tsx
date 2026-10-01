"use client";

import { useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";

function mensagemErro(msg: string) {
  if (/database error|nao_autorizado|not allowed|signups not allowed/i.test(msg)) return "Este e-mail não está liberado. Peça acesso ao Raí.";
  if (/rate limit|seconds|too many/i.test(msg)) return "Muitos pedidos de link em pouco tempo. Espere alguns minutos e tente de novo.";
  if (/invalid/i.test(msg)) return "Confira o e-mail digitado.";
  return "Não consegui enviar o link. Tente de novo.";
}

export default function Login() {
  const [email, setEmail] = useState("");
  const [estado, setEstado] = useState<"" | "enviando" | "enviado">("");
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("erro"))
      setErro("O link expirou ou foi aberto em outro navegador. Peça um novo link e abra neste mesmo navegador.");
  }, []);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const em = email.trim().toLowerCase();
    if (!em) return setErro("Digite seu e-mail.");
    setErro("");
    setEstado("enviando");
    const { error } = await criarClienteNavegador().auth.signInWithOtp({
      email: em,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setEstado("");
      setErro(mensagemErro(error.message));
    } else setEstado("enviado");
  }

  return (
    <main className="login">
      <div className="login-box">
        <h1>Convites de Parceiros Weevo</h1>
        {estado === "enviado" ? (
          <p className="sub">
            Pronto. Enviamos um link de acesso para <b>{email.trim().toLowerCase()}</b>. Abra o e-mail <b>neste mesmo navegador</b> e clique no link.
            Se não chegar em 2 minutos, confira a caixa de spam.
          </p>
        ) : (
          <form onSubmit={enviar} className="login-form">
            <p className="sub">Entre com o seu e-mail do time. Você recebe um link de acesso, sem senha.</p>
            <label className="f" htmlFor="email">
              E-mail
              <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
            </label>
            <button className="primary" type="submit" disabled={estado === "enviando"}>
              {estado === "enviando" ? "Enviando..." : "Enviar link de acesso"}
            </button>
          </form>
        )}
        {erro && <p className="err" role="alert">{erro}</p>}
      </div>
    </main>
  );
}
