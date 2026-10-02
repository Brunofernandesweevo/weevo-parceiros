"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { cleanEmpresa, fmtWhen, msgPedidoCupom, type Contato } from "@/lib/regras";

type Usuario = { email: string; nome: string | null; admin: boolean };
type Responsavel = { nome: string; ativo: boolean };
type Indicacao = Contato & { cupom_criado_em: string | null };

export default function Admin({ email }: { email: string }) {
  const sb = useMemo(() => criarClienteNavegador(), []);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [resps, setResps] = useState<Responsavel[]>([]);
  const [msg, setMsg] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uNome, setUNome] = useState("");
  const [uAdmin, setUAdmin] = useState(false);
  const [rNome, setRNome] = useState("");
  const [indicacoes, setIndicacoes] = useState<Indicacao[]>([]);
  const [quemCadastrou, setQuemCadastrou] = useState<Record<string, string>>({});

  const carregar = useCallback(async () => {
    const [u, r] = await Promise.all([
      sb.from("usuarios_autorizados").select("*").order("email"),
      sb.from("responsaveis").select("nome, ativo").order("nome"),
    ]);
    setUsuarios((u.data as Usuario[]) || []);
    setResps(((r.data as Responsavel[]) || []).sort((a, b) => a.nome.localeCompare(b.nome, "pt")));
  }, [sb]);

  const carregarIndicacoes = useCallback(async () => {
    const [c, ev] = await Promise.all([
      sb.from("contatos").select("*").eq("origem", "indicacao").is("removido_em", null).order("criado_em", { ascending: false }),
      sb.from("eventos").select("contato_id, usuario_email").eq("tipo", "criacao"),
    ]);
    setIndicacoes((c.data as Indicacao[]) || []);
    setQuemCadastrou(Object.fromEntries((ev.data || []).map((e) => [e.contato_id, e.usuario_email])));
  }, [sb]);

  useEffect(() => {
    carregar();
    carregarIndicacoes();
    // novas indicações aparecem sozinhas, sem recarregar a página
    const canal = sb
      .channel("admin-indicacoes")
      .on("postgres_changes", { event: "*", schema: "public", table: "contatos" }, (p) => {
        if ((p.new as Contato)?.origem === "indicacao") carregarIndicacoes();
      })
      .subscribe();
    return () => {
      sb.removeChannel(canal);
    };
  }, [sb, carregar, carregarIndicacoes]);

  async function marcarCupom(c: Indicacao, criado: boolean) {
    const { error } = await sb.rpc("marcar_cupom_criado", { p_id: c.id, p_criado: criado });
    setMsg(error ? "Não consegui salvar. Tente de novo." : criado ? `Cupom de ${c.nome} marcado como criado.` : `Cupom de ${c.nome} voltou para pendente.`);
    if (!error) carregarIndicacoes();
  }

  async function copiar(txt: string, aviso: string) {
    try {
      await navigator.clipboard.writeText(txt);
      setMsg(aviso);
    } catch {
      setMsg("Não deu para copiar.");
    }
  }

  const nomeDe = (email?: string) => (email ? usuarios.find((u) => u.email === email)?.nome || email : "");
  const pendentes = indicacoes.filter((c) => !c.cupom_criado_em);
  const ordenadas = [...pendentes, ...indicacoes.filter((c) => c.cupom_criado_em)];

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

      <section className="admin-sec" aria-labelledby="tInd">
        <h2 id="tInd">Novas indicações: cupons ({pendentes.length} pendente{pendentes.length === 1 ? "" : "s"})</h2>
        {indicacoes.length === 0 ? (
          <p className="sub">Nenhuma indicação nova cadastrada ainda. Quando alguém do time cadastrar, ela aparece aqui na hora.</p>
        ) : (
          <div className="tbl-wrap">
            <table className="admin-table">
              <thead>
                <tr><th>Cupom criado</th><th>Cupom sugerido</th><th>Indicação</th><th>Telefone</th><th>Ponto de contato</th><th>Cadastrada</th></tr>
              </thead>
              <tbody>
                {ordenadas.map((c) => (
                  <tr key={c.id} style={c.cupom_criado_em ? { opacity: 0.6 } : undefined}>
                    <td>
                      <label style={{ display: "flex", gap: 6, alignItems: "center", whiteSpace: "nowrap" }}>
                        <input type="checkbox" checked={!!c.cupom_criado_em} onChange={(e) => marcarCupom(c, e.target.checked)} aria-label={`Cupom de ${c.nome} criado`} />
                        {c.cupom_criado_em ? `Sim, ${fmtWhen(c.cupom_criado_em)}` : "Pendente"}
                      </label>
                    </td>
                    <td>
                      <span className="mono">{c.cupom || "Sem cupom"}</span>{" "}
                      {c.cupom && <button type="button" className="linkbtn" onClick={() => copiar(c.cupom!, `Cupom ${c.cupom} copiado.`)}>Copiar</button>}
                    </td>
                    <td>
                      <b>{c.nome}</b>
                      {cleanEmpresa(c.empresa) && <div className="sub">{cleanEmpresa(c.empresa)}</div>}
                      <button type="button" className="linkbtn" onClick={() => copiar(msgPedidoCupom(c), "Dados da indicação copiados.")}>Copiar dados</button>
                    </td>
                    <td className="mono">{c.telefone || "Sem telefone"}</td>
                    <td>{c.ponto_contato || "Sem ponto de contato"}</td>
                    <td>{fmtWhen(c.criado_em)}{quemCadastrou[c.id] && <div className="sub">por {nomeDe(quemCadastrou[c.id])}</div>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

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
