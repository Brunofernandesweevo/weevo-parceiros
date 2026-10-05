"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { ETAPAS_INTERESSE, ETAPA_CURTA, SEMP, SEM_PERFIL, rotuloPerfil, STATUSES, cleanEmpresa, fmtWhen, msgPedidoCupom, tabelaEtapas, type Contato } from "@/lib/regras";

type Usuario = { email: string; nome: string | null; admin: boolean; operacao: boolean; responsavel: string | null };
type Config = Record<string, number>;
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
  const [uResp, setUResp] = useState("");
  const [rNome, setRNome] = useState("");
  const [config, setConfig] = useState<Config | null>(null);
  const [indicacoes, setIndicacoes] = useState<Indicacao[]>([]);
  const [quemCadastrou, setQuemCadastrou] = useState<Record<string, string>>({});
  const [todos, setTodos] = useState<Contato[]>([]);
  const [perfilTabela, setPerfilTabela] = useState("");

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

  const [semPerfil, setSemPerfil] = useState<Contato[]>([]);
  const [quemMarcou, setQuemMarcou] = useState<Record<string, string>>({});
  const carregarSemPerfil = useCallback(async () => {
    const [c, ev] = await Promise.all([
      sb.from("contatos").select("*").eq("status", SEMP).is("removido_em", null).order("status_atualizado_em", { ascending: false, nullsFirst: false }),
      sb.from("eventos").select("contato_id, usuario_email, em").eq("tipo", "status").eq("para", SEMP).order("em", { ascending: true }),
    ]);
    setSemPerfil((c.data as Contato[]) || []);
    // fica o registro mais recente de cada contato
    setQuemMarcou(Object.fromEntries((ev.data || []).map((e) => [e.contato_id, e.usuario_email])));
  }, [sb]);

  async function devolverParaLista(c: Contato) {
    const { error } = await sb.rpc("mudar_status", { p_id: c.id, p_status: "A contatar" });
    setMsg(error ? "Não consegui salvar. Tente de novo." : `${c.nome} voltou para "A contatar".`);
    if (!error) carregarSemPerfil();
  }

  const carregarTodos = useCallback(async () => {
    const lista: Contato[] = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await sb.from("contatos").select("id, ponto_contato, status, tipo, removido_em").order("id").range(de, de + 999);
      if (error || !data) break;
      lista.push(...(data as Contato[]));
      if (data.length < 1000) break;
    }
    setTodos(lista);
  }, [sb]);

  useEffect(() => {
    sb.from("config_programa").select("*").eq("id", 1).maybeSingle().then(({ data }) => setConfig(data as Config));
    carregar();
    carregarIndicacoes();
    carregarTodos();
    carregarSemPerfil();
    // novas indicações aparecem sozinhas, sem recarregar a página
    const canal = sb
      .channel("admin-indicacoes")
      .on("postgres_changes", { event: "*", schema: "public", table: "contatos" }, (p) => {
        const novo = p.new as Contato;
        if (novo?.origem === "indicacao") carregarIndicacoes();
        carregarSemPerfil();
        if (novo?.id)
          setTodos((l) => {
            const i = l.findIndex((c) => c.id === novo.id);
            if (i < 0) return [...l, novo];
            const n = l.slice();
            n[i] = novo;
            return n;
          });
      })
      .subscribe();
    return () => {
      sb.removeChannel(canal);
    };
  }, [sb, carregar, carregarIndicacoes, carregarTodos, carregarSemPerfil]);

  const [gerando, setGerando] = useState<string | null>(null);
  async function gerarNoStripe(c: Indicacao) {
    setGerando(c.id);
    const r = await fetch("/api/cupons/gerar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contato_id: c.id }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setGerando(null);
    const motivos: Record<string, string> = {
      nao_configurado: "A ligação com o weevoedu.com ainda não foi configurada (falta CUPONS_API_TOKEN na Vercel).",
      lp_sem_senha: "O weevoedu.com ainda não tem a senha de integração (COUPON_CREATE_API_TOKEN no Railway).",
      senha_invalida: "O weevoedu.com recusou a senha de integração. Confira se é a mesma na Vercel e no Railway.",
    };
    setMsg(d.ok ? `Cupom ${c.cupom} criado no Stripe.` : motivos[d.motivo] || "Não consegui criar o cupom no weevoedu.com. Tente de novo ou crie à mão.");
    if (d.ok) carregarIndicacoes();
  }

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
  const tabela = useMemo(() => tabelaEtapas(todos, perfilTabela), [todos, perfilTabela]);
  const resumoEtapas = useMemo(() => {
    const g = tabelaEtapas(todos).geral;
    const soma = (lista: string[]) => lista.reduce((t, st) => t + (g.porEtapa[st] || 0), 0);
    return { total: g.total, contatados: g.total - soma(["A contatar", SEMP]), interesse: soma(ETAPAS_INTERESSE) };
  }, [todos]);
  const celula = (n?: number) => (n ? <b>{n}</b> : <span className="sub">0</span>);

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
    if (await feito(sb.from("usuarios_autorizados").upsert({ email: em, nome: uNome.trim() || null, admin: uAdmin, responsavel: uResp || null }), `${em} liberado.`)) {
      setUEmail(""); setUNome(""); setUAdmin(false); setUResp("");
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
          <p className="sub">Quem pode entrar no sistema e quem aparece como ponto de contato. Cada pessoa vê só os contatos da carteira dela; admin e Operação veem todos.</p>
        </div>
        <a className="btn" href="/">Voltar aos convites</a>
      </header>
      {msg && <div className="alert" role="status">{msg}</div>}

      <details className="admin-sec">
        <summary>
          <h2 id="tInd">Novas indicações: cupons</h2>
          <span className="resumo">{pendentes.length} pendente{pendentes.length === 1 ? "" : "s"} · {indicacoes.length} no total</span>
        </summary>
        <div className="admin-corpo">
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
                      {c.cupom && !c.cupom_criado_em && (
                        <div>
                          <button type="button" className="linkbtn" disabled={gerando === c.id} onClick={() => gerarNoStripe(c)}>
                            {gerando === c.id ? "Criando..." : "Criar no Stripe"}
                          </button>
                        </div>
                      )}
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
        </div>
      </details>

      <details className="admin-sec">
        <summary>
          <h2 id="tEtapas">Convidados por etapa e ponto de contato</h2>
          <span className="resumo">{resumoEtapas.total} contatos · {resumoEtapas.contatados} já contatados · {resumoEtapas.interesse} aceitaram o convite</span>
        </summary>
        <div className="admin-corpo">
        <div>
          <select aria-label="Perfil da tabela" value={perfilTabela} onChange={(e) => setPerfilTabela(e.target.value)} style={{ width: "auto" }}>
            <option value="">Todos os perfis</option>
            <option value="Parceiro">Parceiro</option>
            <option value="Cliente">Potencial cliente</option>
            <option value={SEM_PERFIL}>Nenhum perfil</option>
          </select>
        </div>
        <div className="tbl-wrap">
          <table className="admin-table etapas">
            <thead>
              <tr>
                <th>Ponto de contato</th>
                {STATUSES.map((st) => <th key={st} title={st}>{ETAPA_CURTA[st] || st}</th>)}
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {tabela.linhas.map((l) => (
                <tr key={l.ponto}>
                  <td>{l.ponto}</td>
                  {STATUSES.map((st) => <td key={st}>{celula(l.porEtapa[st])}</td>)}
                  <td><b>{l.total}</b></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th>Total</th>
                {STATUSES.map((st) => <th key={st}>{tabela.geral.porEtapa[st] || 0}</th>)}
                <th>{tabela.geral.total}</th>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="sub">Atualiza sozinha quando alguém do time muda um contato. Passe o mouse no nome da coluna para ver a etapa completa.</p>
        </div>
      </details>

      <details className="admin-sec">
        <summary>
          <h2 id="tSemPerfil">Contatos sem perfil</h2>
          <span className="resumo">{semPerfil.length} contato{semPerfil.length === 1 ? "" : "s"}</span>
        </summary>
        <div className="admin-corpo">
        <p className="sub">Quem o time marcou com o botão &quot;Sem perfil&quot; (não tem perfil para parceria nem para cliente).</p>
        {semPerfil.length === 0 ? (
          <p className="sub">Ninguém marcado como sem perfil.</p>
        ) : (
          <div className="tbl-wrap">
            <table className="admin-table">
              <thead>
                <tr><th>Contato</th><th>Telefone</th><th>Ponto de contato</th><th>Perfil</th><th>Marcado</th><th></th></tr>
              </thead>
              <tbody>
                {semPerfil.map((c) => (
                  <tr key={c.id}>
                    <td><b>{c.nome}</b>{cleanEmpresa(c.empresa) && <div className="sub">{cleanEmpresa(c.empresa)}</div>}</td>
                    <td className="mono">{c.telefone || "Sem telefone"}</td>
                    <td>{c.ponto_contato || "Sem ponto de contato"}</td>
                    <td>{rotuloPerfil(c.tipo)}</td>
                    <td>
                      {fmtWhen(c.status_atualizado_em) || "Antes do sistema"}
                      {quemMarcou[c.id] && <div className="sub">{["importacao", "migração de etapas"].includes(quemMarcou[c.id]) ? "marcado antes do sistema" : `por ${nomeDe(quemMarcou[c.id])}`}</div>}
                    </td>
                    <td><button type="button" className="linkbtn" onClick={() => devolverParaLista(c)}>Devolver para &quot;A contatar&quot;</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        </div>
      </details>

      <details className="admin-sec">
        <summary>
          <h2 id="tUs">E-mails autorizados</h2>
          <span className="resumo">{usuarios.length} pessoa{usuarios.length === 1 ? "" : "s"} com acesso</span>
        </summary>
        <div className="admin-corpo">
        <form className="admin-add" onSubmit={addUsuario}>
          <input type="email" placeholder="email@empresa.com" aria-label="E-mail" value={uEmail} onChange={(e) => setUEmail(e.target.value)} />
          <input placeholder="Nome" aria-label="Nome" value={uNome} onChange={(e) => setUNome(e.target.value)} />
          <select aria-label="Carteira" value={uResp} onChange={(e) => setUResp(e.target.value)}>
            <option value="">Carteira (ponto de contato)</option>
            {resps.map((r) => <option key={r.nome} value={r.nome}>{r.nome}</option>)}
          </select>
          <label><input type="checkbox" checked={uAdmin} onChange={(e) => setUAdmin(e.target.checked)} /> Admin</label>
          <button className="primary" type="submit">Liberar acesso</button>
        </form>
        <div className="tbl-wrap">
          <table className="admin-table">
            <thead><tr><th>E-mail</th><th>Nome</th><th title="Contatos que essa pessoa vê">Carteira</th><th>Admin</th><th title="Acessa o CRM de Parceiros">Operação</th><th></th></tr></thead>
            <tbody>
              {usuarios.map((u) => (
                <tr key={u.email}>
                  <td>{u.email}</td>
                  <td>{u.nome}</td>
                  <td>
                    {u.admin || u.operacao ? <span className="sub">vê todos</span> : (
                      <select aria-label={`Carteira de ${u.email}`} value={u.responsavel || ""}
                        onChange={(e) => feito(sb.from("usuarios_autorizados").update({ responsavel: e.target.value || null }).eq("email", u.email), "Carteira alterada.")}>
                        <option value="">Nenhuma (não vê contatos)</option>
                        {resps.map((r) => <option key={r.nome} value={r.nome}>{r.nome}</option>)}
                      </select>
                    )}
                  </td>
                  <td>
                    <input type="checkbox" aria-label={`Admin: ${u.email}`} checked={u.admin} disabled={u.email === email}
                      onChange={(e) => feito(sb.from("usuarios_autorizados").update({ admin: e.target.checked }).eq("email", u.email), "Permissão alterada.")} />
                  </td>
                  <td>
                    <input type="checkbox" aria-label={`Operação: ${u.email}`} checked={u.operacao || u.admin} disabled={u.admin}
                      onChange={(e) => feito(sb.from("usuarios_autorizados").update({ operacao: e.target.checked }).eq("email", u.email), "Permissão alterada.")} />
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
        </div>
      </details>

      <details className="admin-sec">
        <summary>
          <h2 id="tParam">Parâmetros do programa de parceiros</h2>
          <span className="resumo">{config ? `${config.cortesias_parceiro} cortesias/mês · ${config.percentual_comissao}% de comissão` : ""}</span>
        </summary>
        <div className="admin-corpo">
          {config && (
            <div className="ficha-grid">
              {([
                ["valor_imersao", "Valor da imersão (R$)"], ["percentual_comissao", "Comissão do parceiro (%)"], ["prazo_compra_dias", "Prazo para a compra contar (dias)"],
                ["cortesias_parceiro", "Cortesias do parceiro por mês"], ["desconto_parceiro", "Desconto das cortesias (%)"], ["presentes_cliente", "Presentes do cliente que indica"],
                ["desconto_cliente", "Desconto dos presentes (%)"], ["capacidade_padrao", "Lugares por edição"],
              ] as const).map(([k, r]) => (
                <label key={k} className="f">{r}
                  <input type="number" defaultValue={config[k]} onBlur={(e) => {
                    const v = Number(e.target.value);
                    if (v !== config[k] && v >= 0) feito(sb.from("config_programa").update({ [k]: v }).eq("id", 1), "Parâmetro salvo. Vale para os próximos códigos e comissões.").then((ok) => ok && setConfig({ ...config, [k]: v }));
                  }} />
                </label>
              ))}
            </div>
          )}
          <p className="sub">Mudanças valem dali em diante: códigos e comissões já criados não mudam.</p>
        </div>
      </details>

      <details className="admin-sec">
        <summary>
          <h2 id="tResp">Responsáveis (pontos de contato)</h2>
          <span className="resumo">{resps.filter((r) => r.ativo).length} ativos</span>
        </summary>
        <div className="admin-corpo">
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
        </div>
      </details>
    </div>
  );
}
