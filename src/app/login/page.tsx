"use client";

import { useState } from "react";

export default function Login() {
  const [email, setEmail] = useState("");
  const [entrando, setEntrando] = useState(false);
  const [erro, setErro] = useState("");

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return setErro("Digite seu e-mail.");
    setErro("");
    setEntrando(true);
    const r = await fetch("/auth/entrar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    }).catch(() => null);
    const dados = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && dados.ok) {
      window.location.href = "/";
      return;
    }
    setEntrando(false);
    setErro(dados.erro || "Não consegui entrar. Confira sua conexão e tente de novo.");
  }

  return (
    <main className="login">
      <div className="login-box">
        <h1>Convites de Parceiros Weevo</h1>
        <form onSubmit={entrar} className="login-form">
          <p className="sub">Entre com o seu e-mail do time.</p>
          <label className="f" htmlFor="email">
            E-mail
            <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </label>
          <button className="primary" type="submit" disabled={entrando}>
            {entrando ? "Entrando..." : "Entrar"}
          </button>
        </form>
        {erro && <p className="err" role="alert">{erro}</p>}
      </div>
    </main>
  );
}
