"use client";

import { useMemo, useState } from "react";
import {
  Anfitriao, Codigo, ICP, PROGRAMAS, RETRIBUICOES, SITUACOES, farol, foiPresente, hojeSP, icpPontos, kitDoMes, mesDe, nomeMes,
  reais, sugerirBase, vagasSocio,
} from "@/lib/parceiros";
import { waHtml } from "@/lib/regras";
import { baixarCSV, copyText } from "@/lib/navegador";
import { erroAmigavel, type Ctx } from "./Crm";

const rotulo = (lista: { valor: string; rotulo: string }[], v: string | null) => lista.find((x) => x.valor === v)?.rotulo || "";

export default function Anfitrioes(ctx: Ctx) {
  const { d, sb, admin, recarregar, toast, nomeDe } = ctx;
  const hoje = hojeSP();
  const mes = mesDe(hoje);
  const [busca, setBusca] = useState("");
  const [fPrograma, setFPrograma] = useState("");
  const [fSituacao, setFSituacao] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const [novo, setNovo] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const linhas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return d.anfitrioes
      .filter((a) => (!fPrograma || a.programa === fPrograma) && (!fSituacao || a.situacao === fSituacao))
      .filter((a) => !q || (nomeDe(a.contato_id) + " " + a.base_codigo).toLowerCase().includes(q))
      .map((a) => {
        const cods = d.codigos.filter((c) => c.anfitriao_id === a.contato_id && (a.programa === "cliente" || c.mes === mes));
        const meus = d.convidados.filter((c) => c.anfitriao_id === a.contato_id);
        return {
          a, cods, usados: cods.filter((c) => c.situacao === "enviado" || c.situacao === "usado").length,
          presentes: meus.filter(foiPresente).length, compras: meus.filter((c) => c.etapa === "Comprou a imersão").length,
          luz: farol(a, d.convidados, d.codigos, d.edicoes, hoje),
        };
      })
      .sort((x, y) => Number(y.a.situacao === "ativo") - Number(x.a.situacao === "ativo") || nomeDe(x.a.contato_id).localeCompare(nomeDe(y.a.contato_id), "pt"));
  }, [d, busca, fPrograma, fSituacao, nomeDe, mes, hoje]);

  async function gerarTodos() {
    setOcupado(true);
    const { data, error } = await sb.rpc("gerar_codigos_do_mes");
    setOcupado(false);
    if (error) return toast(erroAmigavel(error));
    await recarregar();
    toast(`Códigos de ${nomeMes(hoje)} conferidos para ${data} parceiro(s) ativo(s)`);
  }

  async function sincronizar() {
    setOcupado(true);
    const r = await fetch("/api/parceiros/stripe", { method: "POST" }).catch(() => null);
    const res = r ? await r.json().catch(() => ({})) : {};
    setOcupado(false);
    await recarregar();
    const motivos: Record<string, string> = {
      nao_configurado: "Ligação com a landing page não configurada aqui (CUPONS_API_TOKEN). Crie os códigos à mão e marque como criados.",
      lp_sem_senha: "A landing page ainda não tem a senha de integração (COUPON_CREATE_API_TOKEN no Railway).",
      senha_invalida: "A landing page recusou a senha de integração. Confira se é a mesma nos dois sistemas.",
    };
    if (!res.ok) return toast(motivos[res.motivo] || "Não consegui falar com a landing page. Tente de novo.");
    toast(`Landing page: ${res.criados ?? 0} criados, ${res.ja_existiam ?? 0} já existiam, ${res.falhas ?? 0} falhas`);
  }

  function exportar() {
    baixarCSV(`anfitrioes-${hoje}.csv`, ["Anfitrião", "Programa", "Situação", "Código base", "ICP (de 5)", "Retribuição", "Onda", "Treino", "Convites do mês usados", "Presentes", "Imersões"],
      linhas.map((l) => [nomeDe(l.a.contato_id), l.a.programa, l.a.situacao, l.a.base_codigo, icpPontos(l.a), l.a.retribuicao || "", l.a.onda, l.a.treino_em || "", `${l.usados}/${l.cods.length}`, l.presentes, l.compras]));
  }

  const semStripe = d.codigos.filter((c) => !c.stripe_criado_em && (c.situacao === "livre" || c.situacao === "enviado")).length;

  return (
    <>
      <div className="crm-barra">
        <input type="search" placeholder="Buscar anfitrião ou código" aria-label="Buscar anfitrião" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select aria-label="Programa" value={fPrograma} onChange={(e) => setFPrograma(e.target.value)}>
          <option value="">Todos os programas</option>
          <option value="parceiro">Parceiro</option>
          <option value="cliente">Cliente que indica</option>
        </select>
        <select aria-label="Situação" value={fSituacao} onChange={(e) => setFSituacao(e.target.value)}>
          <option value="">Todas as situações</option>
          {SITUACOES.map((s) => <option key={s.valor} value={s.valor}>{s.rotulo}</option>)}
        </select>
        <button type="button" className="primary" onClick={() => setNovo(true)}>+ Novo anfitrião</button>
      </div>
      <div className="crm-barra">
        <button type="button" onClick={gerarTodos} disabled={ocupado}>Gerar códigos de {nomeMes(hoje)} (todos os ativos)</button>
        <button type="button" onClick={sincronizar} disabled={ocupado}>Enviar códigos para a landing page{semStripe ? ` (${semStripe} pendentes)` : ""}</button>
        <button type="button" onClick={exportar}>Baixar CSV</button>
      </div>

      {linhas.length === 0 ? (
        <div className="empty">Nenhum anfitrião ainda. Clique em &quot;+ Novo anfitrião&quot; para promover um contato.</div>
      ) : (
        <div className="tbl-wrap">
          <table className="admin-table">
            <thead>
              <tr><th></th><th>Anfitrião</th><th>Programa</th><th>Situação</th><th>ICP</th><th>Convites {d.anfitrioes.some((a) => a.programa === "parceiro") ? `(${nomeMes(hoje)})` : ""}</th><th>Presentes</th><th>Imersões</th><th>Retribuição</th></tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.a.contato_id} className="clicavel" onClick={() => setAberto(l.a.contato_id)}>
                  <td><span className={`farol ${l.luz}`} title={{ verde: "Presente nos últimos 90 dias", ambar: "Usando convites, sem presente ainda", vermelho: "Ativo sem uso", cinza: "Não ativo" }[l.luz]} /></td>
                  <td><b>{nomeDe(l.a.contato_id)}</b><div className="sub mono">{l.a.base_codigo}</div></td>
                  <td>{l.a.programa === "parceiro" ? "Parceiro" : "Cliente"}</td>
                  <td>{rotulo(SITUACOES, l.a.situacao)}</td>
                  <td>{icpPontos(l.a)}/5</td>
                  <td>{l.cods.length ? `${l.usados}/${l.cods.length}` : "nenhum"}</td>
                  <td>{l.presentes}</td>
                  <td>{l.compras}</td>
                  <td>{l.a.programa === "parceiro" ? rotulo(RETRIBUICOES, l.a.retribuicao) || "a definir" : "50% para amigos"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {novo && <NovoAnfitriao {...ctx} fechar={() => setNovo(false)} abrir={(id) => { setNovo(false); setAberto(id); }} />}
      {aberto && d.anfitrioes.find((a) => a.contato_id === aberto) && (
        <Ficha {...ctx} a={d.anfitrioes.find((a) => a.contato_id === aberto)!} fechar={() => setAberto(null)} admin={admin} />
      )}
    </>
  );
}

function NovoAnfitriao({ d, sb, recarregar, toast, fechar, abrir }: Ctx & { fechar: () => void; abrir: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [programa, setPrograma] = useState<"parceiro" | "cliente">("parceiro");
  const [base, setBase] = useState("");
  const [erro, setErro] = useState("");
  const ja = new Set(d.anfitrioes.map((a) => a.contato_id));
  const usadas = new Set(d.anfitrioes.map((a) => a.base_codigo.toLowerCase()));
  const achados = q.trim().length < 2 ? [] : d.contatos
    .filter((c) => !c.removido_em && !ja.has(c.id) && (c.nome + " " + c.empresa).toLowerCase().includes(q.trim().toLowerCase()))
    .slice(0, 12);

  function escolher(id: string) {
    const c = d.porId.get(id)!;
    setEscolhido(id);
    setPrograma(c.tipo === "Parceiro" ? "parceiro" : "cliente");
    setBase(sugerirBase(c.nome, c.empresa, usadas));
  }

  async function salvar() {
    if (!escolhido) return setErro("Escolha o contato.");
    if (!/^[A-Za-z0-9]{2,24}$/.test(base)) return setErro("O código base aceita só letras e números, de 2 a 24 caracteres.");
    const { error } = await sb.from("anfitrioes").insert({ contato_id: escolhido, programa, base_codigo: base, situacao: "candidato" });
    if (error) return setErro(erroAmigavel(error));
    await recarregar();
    toast("Anfitrião criado");
    abrir(escolhido);
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="novoAnf" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in">
        <h2 id="novoAnf">Novo anfitrião</h2>
        <label className="f">Buscar contato da base
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setEscolhido(null); }} placeholder="Nome ou empresa" />
        </label>
        {!escolhido && achados.length > 0 && (
          <ul className="hist">
            {achados.map((c) => (
              <li key={c.id}><button type="button" className="linkbtn" onClick={() => escolher(c.id)}>{c.nome}{c.empresa ? ` (${c.empresa})` : ""}</button> <span className="sub">{c.tipo === "Cliente" ? "Potencial cliente" : c.tipo || "Nenhum perfil"} · {c.ponto_contato || "sem ponto de contato"}</span></li>
            ))}
          </ul>
        )}
        {escolhido && (
          <>
            <p className="sub">Contato: <b>{d.porId.get(escolhido)?.nome}</b></p>
            <label className="f">Programa
              <select value={programa} onChange={(e) => setPrograma(e.target.value as "parceiro" | "cliente")}>
                {PROGRAMAS.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}
              </select>
            </label>
            <label className="f">Código base (aparece nos códigos: {programa === "parceiro" ? "Convidados" : "Amigos"}_{base || "Base"}_01)
              <input value={base} onChange={(e) => setBase(e.target.value.replace(/[^A-Za-z0-9]/g, ""))} maxLength={24} />
            </label>
          </>
        )}
        {erro && <p className="err" role="alert">{erro}</p>}
        <div className="novo-actions">
          <button type="button" className="primary" onClick={salvar} disabled={!escolhido}>Criar anfitrião</button>
          <button type="button" onClick={fechar}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}

function Ficha({ d, sb, admin, recarregar, toast, nomeDe, irPara, a, fechar }: Ctx & { a: Anfitriao; fechar: () => void }) {
  const hoje = hojeSP();
  const mes = mesDe(hoje);
  const [f, setF] = useState<Anfitriao>(a);
  const [salvando, setSalvando] = useState(false);
  const contato = d.porId.get(a.contato_id);
  const cods = d.codigos.filter((c) => c.anfitriao_id === a.contato_id).sort((x, y) => y.numero - x.numero);
  const doMes = cods.filter((c) => (a.programa === "cliente" ? true : c.mes === mes) && c.situacao !== "expirado").sort((x, y) => x.numero - y.numero);
  const meus = d.convidados.filter((c) => c.anfitriao_id === a.contato_id);
  const minhas = d.comissoes.filter((c) => c.anfitriao_id === a.contato_id);
  const proxima = d.edicoes.find((e) => e.data >= hoje) || null;
  const kit = doMes.length ? kitDoMes(contato?.nome || "", a, doMes.filter((c) => c.situacao === "livre" || c.situacao === "enviado"), proxima, hoje) : "";
  const set = <K extends keyof Anfitriao>(k: K, v: Anfitriao[K]) => setF((x) => ({ ...x, [k]: v }));

  async function salvar() {
    if (a.programa === "parceiro" && f.situacao === "ativo" && !ICP.every((i) => f[i.campo]))
      return toast("Marque os 5 critérios do ICP antes de deixar o parceiro como Ativo.");
    setSalvando(true);
    const { contato_id, criado_em, ...campos } = f;
    void criado_em;
    const { error } = await sb.from("anfitrioes").update({ ...campos, treino_em: campos.treino_em || null }).eq("contato_id", contato_id);
    setSalvando(false);
    if (error) return toast(erroAmigavel(error));
    await recarregar();
    toast("Anfitrião salvo");
  }

  async function gerar() {
    const { error } = await sb.rpc("gerar_codigos", { p_anfitriao: a.contato_id });
    if (error) return toast(erroAmigavel(error));
    await recarregar();
    toast("Códigos gerados");
  }

  async function extra() {
    const { data, error } = await sb.rpc("codigo_extra", { p_anfitriao: a.contato_id });
    if (error) return toast(erroAmigavel(error));
    await recarregar();
    toast(`Código extra: ${(data as Codigo).codigo}`);
  }

  async function marcarStripe(c: Codigo, criado: boolean) {
    const { error } = await sb.from("codigos").update({ stripe_criado_em: criado ? new Date().toISOString() : null, stripe_erro: null }).eq("codigo", c.codigo);
    if (error) return toast(erroAmigavel(error));
    await recarregar();
  }

  const icpOk = ICP.every((i) => f[i.campo]);

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="fichaAnf" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in largo">
        <h2 id="fichaAnf">{nomeDe(a.contato_id)}</h2>
        <p className="sub">
          {a.programa === "parceiro" ? "Parceiro: 5 cortesias por mês (100%)" : "Cliente que indica: 3 presentes de 50%"} · código base <b className="mono">{a.base_codigo}</b>
          {contato?.telefone ? ` · ${contato.telefone}` : ""}{contato?.ponto_contato ? ` · ponto de contato: ${contato.ponto_contato}` : ""}
        </p>

        <div className="ficha-grid">
          <label className="f">Situação
            <select value={f.situacao} onChange={(e) => set("situacao", e.target.value as Anfitriao["situacao"])}>
              {SITUACOES.map((s) => <option key={s.valor} value={s.valor}>{s.rotulo}</option>)}
            </select>
          </label>
          {a.programa === "parceiro" && (
            <label className="f">Retribuição escolhida
              <select value={f.retribuicao || ""} onChange={(e) => set("retribuicao", (e.target.value || null) as Anfitriao["retribuicao"])}>
                <option value="">A definir</option>
                {RETRIBUICOES.map((r) => <option key={r.valor} value={r.valor}>{r.rotulo}</option>)}
              </select>
            </label>
          )}
          <label className="f">Motivação
            <select value={f.motivacao || ""} onChange={(e) => set("motivacao", e.target.value || null)}>
              <option value="">A descobrir</option>
              <option>Dinheiro</option><option>Status</option><option>Social</option>
            </select>
          </label>
          <label className="f">Onda
            <select value={f.onda} onChange={(e) => set("onda", e.target.value)}>
              <option value="">Sem onda</option><option value="1">Onda 1</option><option value="2">Onda 2</option><option value="Qualificar">Qualificar</option>
            </select>
          </label>
          <label className="f">Responsável na Weevo
            <input list="respList" value={f.responsavel} onChange={(e) => set("responsavel", e.target.value)} />
            <datalist id="respList">{d.responsaveis.map((r) => <option key={r} value={r} />)}</datalist>
          </label>
          <label className="f">Treino de 20 min feito em
            <input type="date" value={f.treino_em || ""} onChange={(e) => set("treino_em", e.target.value || null)} />
          </label>
        </div>

        <fieldset className="icp">
          <legend>ICP do anfitrião ({ICP.filter((i) => f[i.campo]).length}/5){a.programa === "parceiro" && !icpOk ? ": precisa dos 5 para ficar Ativo" : ""}</legend>
          {ICP.map((i) => (
            <label key={i.campo}><input type="checkbox" checked={f[i.campo]} onChange={(e) => set(i.campo, e.target.checked)} /> {i.rotulo}</label>
          ))}
        </fieldset>
        {a.programa === "parceiro" && f.situacao === "ativo" && !icpOk && (
          <p className="err">O Manual pede os 5 critérios do ICP antes de ativar o anfitrião.</p>
        )}

        <label className="f">5 nomes escolhidos no treino
          <textarea style={{ minHeight: 60 }} value={f.nomes_treino} onChange={(e) => set("nomes_treino", e.target.value)} />
        </label>
        <div className="ficha-grid">
          <label className="f">Acordos especiais
            <textarea style={{ minHeight: 60 }} value={f.acordos} onChange={(e) => set("acordos", e.target.value)} placeholder="Ex.: Nov4, cortesia 1 a cada 3 + palco" />
          </label>
          <label className="f">Notas
            <textarea style={{ minHeight: 60 }} value={f.notas} onChange={(e) => set("notas", e.target.value)} />
          </label>
        </div>
        <div className="novo-actions">
          <button type="button" className="primary" onClick={salvar} disabled={salvando}>Salvar ficha</button>
          <span className="sub">Vagas do sócio conquistadas: <b>{vagasSocio(a, d.convidados)}</b> (1 a cada 3 donos presentes)</span>
        </div>

        <h3>Códigos {a.programa === "parceiro" ? `de ${nomeMes(hoje)}` : ""}</h3>
        <div className="novo-actions">
          <button type="button" onClick={gerar}>{a.programa === "parceiro" ? `Gerar códigos de ${nomeMes(hoje)}` : "Gerar os 3 presentes"}</button>
          {admin && <button type="button" onClick={extra}>+ Código extra (lista de espera)</button>}
          {kit && <button type="button" onClick={async () => toast((await copyText(kit)) ? "Kit copiado. Cole no WhatsApp do anfitrião." : "Não deu para copiar.")}>Copiar kit do mês</button>}
        </div>
        {cods.length === 0 ? (
          <p className="sub">Nenhum código ainda.</p>
        ) : (
          <div className="tbl-wrap">
            <table className="admin-table">
              <thead><tr><th>Código</th><th>Mês</th><th>Desconto</th><th>Situação</th><th>Landing page</th><th>Convidado</th></tr></thead>
              <tbody>
                {cods.map((c) => {
                  const conv = d.convidados.find((x) => x.codigo === c.codigo);
                  return (
                    <tr key={c.codigo}>
                      <td><span className="mono"><b>{c.codigo}</b></span> <button type="button" className="linkbtn" onClick={async () => toast((await copyText(c.codigo)) ? "Código copiado" : "Não deu para copiar.")}>Copiar</button></td>
                      <td>{c.mes ? nomeMes(c.mes) : "único"}</td>
                      <td>{c.desconto}%</td>
                      <td>{c.situacao}</td>
                      <td>
                        {c.stripe_criado_em ? "criado" : c.situacao === "expirado" ? "" : "pendente"}{" "}
                        {c.situacao !== "expirado" && (
                          <button type="button" className="linkbtn" onClick={() => marcarStripe(c, !c.stripe_criado_em)}>{c.stripe_criado_em ? "desmarcar" : "marcar criado"}</button>
                        )}
                        {c.stripe_erro && <div className="err">{c.stripe_erro}</div>}
                      </td>
                      <td>{conv ? conv.nome : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {kit && (
          <details>
            <summary className="linkbtn">Ver o kit do mês</summary>
            <div className="preview" dangerouslySetInnerHTML={{ __html: waHtml(kit) }} />
          </details>
        )}

        <h3>Convidados ({meus.length})</h3>
        {meus.length === 0 ? <p className="sub">Nenhum convidado ainda.</p> : (
          <ul className="hist">
            {meus.map((c) => <li key={c.id}>{c.nome}{c.empresa ? ` (${c.empresa})` : ""} · <b>{c.etapa}</b>{c.codigo ? ` · ${c.codigo}` : ""}</li>)}
          </ul>
        )}
        <button type="button" className="linkbtn" onClick={() => { fechar(); irPara("convidados", a.contato_id); }}>Ver na aba Convidados</button>

        {a.programa === "parceiro" && (
          <>
            <h3>Comissões</h3>
            {minhas.length === 0 ? <p className="sub">Nenhuma comissão.</p> : (
              <ul className="hist">
                {minhas.map((c) => <li key={c.id}>{d.convidados.find((x) => x.id === c.convidado_id)?.nome} · {reais(Number(c.valor))} · {c.status}</li>)}
              </ul>
            )}
          </>
        )}

        <div className="novo-actions"><button type="button" onClick={fechar}>Fechar</button></div>
      </div>
    </div>
  );
}
