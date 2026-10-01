"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";

type Usuario = { email: string; nome: string | null; admin: boolean };
type Responsavel = { nome: string; ativo: boolean };

export default function Admin({ email }: { email: string }) {
  const sb = useMemo(() => criarClienteNavegador(), []);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [resps, setResps] = useState<Responsavel[]>([]);
  const [msg, setMsg] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uNome, setUNome] = useState("");
  const [uAdmin, setUAdmin] = useState(false);
  const [rNome, setRNome] = useState("");

  const carregar = useCallback(async () => {
    const [u, r] = await Promise.all([
      sb.from("usuarios_autorizados").select("*").order("email"),
      sb.from("responsaveis").select("nome, ativo").order("nome"),
    ]);
    setUsuarios((u.data as Usuario[]) || []);
    setResps(((r.data as Responsavel[]) || []).sort((a, b) => a.nome.localeCompare(b.nome, "pt")));
  }, [sb]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function feito(p: PromiseLike<{ error: unknown }>, ok: string) {
    const { error } = await p;
    setMsg(error ? "Não consegui salvar. Tente de novo." : ok);
    if (!error) carregar();
    return !error;
  }

  async function addUsuario(e: React.FormEvent) {
    e.preventDefault();
    const em = uEmail.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(em)) return setMsg("Digite um e-mail válido.");
    if (await feito(sb.from("usuarios_autorizados").upsert({ email: em, nome: uNome.trim() || null, admin: uAdmin }), `${em} liberado.`)) {
      setUEmail(""); setUNome(""); setUAdmin(false);
    }
  }

  async function addResp(e: React.FormEvent) {
    e.preventDefault();
    const n = rNome.trim();
    if (!n) return setMsg("Digite o nome do responsável.");
    if (await feito(sb.from("responsaveis").upsert({ nome: n, ativo: true }), `${n} incluído.`)) setRNome("");
  }

  return (
    <div className="wrap">
      <header className="top">
        <div>
          <h1>Administração</h1>
          <p className="sub">Quem pode entrar no sistema e quem aparece como ponto de contato.</p>
        </div>
        <a className="btn" href="/">Voltar aos convites</a>
      </header>
      {msg && <div className="alert" role="status">{msg}</div>}

      <section className="admin-sec" aria-labelledby="tUs">
        <h2 id="tUs">E-mails autorizados</h2>
        <form className="admin-add" onSubmit={addUsuario}>
          <input type="email" placeholder="email@empresa.com" aria-label="E-mail" value={uEmail} onChange={(e) => setUEmail(e.target.value)} />
          <input placeholder="Nome" aria-label="Nome" value={uNome} onChange={(e) => setUNome(e.target.value)} />
          <label><input type="checkbox" checked={uAdmin} onChange={(e) => setUAdmin(e.target.checked)} /> Admin</label>
          <button className="primary" type="submit">Liberar acesso</button>
        </form>
        <div className="tbl-wrap">
          <table className="admin-table">
            <thead><tr><th>E-mail</th><th>Nome</th><th>Admin</th><th></th></tr></thead>
            <tbody>
              {usuarios.map((u) => (
                <tr key={u.email}>
                  <td>{u.email}</td>
                  <td>{u.nome}</td>
                  <td>
                    <input type="checkbox" aria-label={`Admin: ${u.email}`} checked={u.admin} disabled={u.email === email}
                      onChange={(e) => feito(sb.from("usuarios_autorizados").update({ admin: e.target.checked }).eq("email", u.email), "Permissão alterada.")} />
                  </td>
                  <td>
                    {u.email !== email && (
                      <button type="button" onClick={() => confirm(`Tirar o acesso de ${u.email}?`) && feito(sb.from("usuarios_autorizados").delete().eq("email", u.email), `Acesso de ${u.email} removido.`)}>
                        Tirar acesso
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="admin-sec" aria-labelledby="tResp">
        <h2 id="tResp">Responsáveis (pontos de contato)</h2>
        <form className="admin-add" onSubmit={addResp} style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
          <input placeholder="Nome do responsável" aria-label="Nome do responsável" value={rNome} onChange={(e) => setRNome(e.target.value)} />
          <button className="primary" type="submit">Incluir</button>
        </form>
        <div className="tbl-wrap">
          <table className="admin-table">
            <thead><tr><th>Nome</th><th>Ativo na lista</th></tr></thead>
            <tbody>
              {resps.map((r) => (
                <tr key={r.nome}>
                  <td>{r.nome}</td>
                  <td>
                    <input type="checkbox" aria-label={`Ativo: ${r.nome}`} checked={r.ativo}
                      onChange={(e) => feito(sb.from("responsaveis").update({ ativo: e.target.checked }).eq("nome", r.nome), "Lista atualizada.")} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="sub">Desativar tira o nome das sugestões. Quem ainda é ponto de contato de algum contato continua aparecendo.</p>
      </section>
    </div>
  );
}
