"use client";

// Peças de tela para ligar dados que já estão no sistema (pedido do Bruno em 19/10/2026), usadas nos cards de Convites
// e do Funil: selo e botão do dono de código, editar dados, dado sugerido, possível duplicado, "do time" e o aviso com
// "Desfazer". Toda ação passa por uma função do banco (migração 0024) que grava o histórico e pode ser desfeita.

import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { previaJuntar, quemFica, validarTelefone, type CampoDado, type ContatoDuplicado, type DonoCard, type Duplicado, type Sugestao } from "@/lib/ligar-dados";
import { cleanEmpresa } from "@/lib/regras";

export type ContatoLig = {
  id: string; nome: string; empresa: string; telefone: string; status: string; email?: string; cargo?: string; tipo?: string;
  cupom?: string | null; icp?: unknown; data_workshop?: string | null; ponto_contato?: string; removido_em?: string | null; do_time?: boolean;
};
export const paraDuplicado = (c: ContatoLig): ContatoDuplicado => ({ ...c, email: c.email || "", cargo: c.cargo || "", ponto_contato: c.ponto_contato || "" });
const primeiro = (nome: string) => nome.trim().split(/\s+/)[0] || nome;
const comEmpresa = (c: Pick<ContatoLig, "nome" | "empresa">) => `${c.nome}${cleanEmpresa(c.empresa) ? ` (${cleanEmpresa(c.empresa)})` : ""}`;

export function erroLigar(e: unknown) {
  const m = String((e as { message?: string })?.message || e || "");
  if (/function .*(editar_dados|confirmar_dono_codigo|juntar_contatos|marcar_do_time|desfazer_acao|ignorar_duplicado|ligar_codigo_ponto_mover)|schema cache/i.test(m))
    return "Falta aplicar a migração 0024 no Supabase.";
  if (/telefone_invalido/.test(m)) return "Confira o WhatsApp: com DDD, 10 ou 11 números.";
  if (/email_invalido/.test(m)) return "Confira o e-mail.";
  if (/contato_em_saida/.test(m)) return "Essa pessoa está em Faltou ao workshop, Não tem interesse ou Sem perfil. Nada foi mudado.";
  if (/contato_do_time/.test(m)) return "Essa pessoa está marcada como do time. Nada foi mudado.";
  if (/sem_anfitriao/.test(m)) return "Não consegui cadastrar essa pessoa como anfitriã. Confira a etapa dela.";
  if (/dois_anfitrioes/.test(m)) return "Os dois cadastros já são anfitriões. Fale com o admin para juntar.";
  if (/sai_e_anfitriao/.test(m)) return "O cadastro arquivado não pode ser anfitrião. Troque quem fica.";
  if (/contato_nao_encontrado/.test(m)) return "Não achei esse contato. Recarregue a página.";
  if (/acao_nao_encontrada/.test(m)) return "Não achei essa ação para desfazer.";
  if (/so_operacao|row-level security|permission denied/i.test(m)) return "Seu usuário não tem permissão para isso.";
  return "Não consegui salvar. Tente de novo.";
}

// ---------- dados ligados (rota do servidor) ----------

export type Ligacoes = { donos: Record<string, DonoCard[]>; sugestoes: Record<string, Sugestao[]>; time: Record<string, string> };

// Só Admin e Operação (a rota recusa os outros e a tela segue sem esses avisos).
export function useLigacoes(ativo: boolean) {
  const [lig, setLig] = useState<Ligacoes | null>(null);
  const recarregarLig = useCallback(async () => {
    if (!ativo) return;
    const r = await fetch("/api/parceiros/ligacoes").then((x) => x.json()).catch(() => null);
    if (r?.ok) setLig({ donos: r.donos || {}, sugestoes: r.sugestoes || {}, time: r.time || {} });
  }, [ativo]);
  useEffect(() => { recarregarLig(); }, [recarregarLig]);
  return { lig, recarregarLig };
}

// Pares marcados como "Não é duplicado".
export function useIgnorados(sb: SupabaseClient, ativo: boolean) {
  const [ignorados, setIgnorados] = useState<Set<string>>(new Set());
  const recarregarIgn = useCallback(async () => {
    if (!ativo) return;
    const { data, error } = await sb.from("duplicados_ignorados").select("a, b");
    if (!error) setIgnorados(new Set((data || []).map((r) => `${r.a}|${r.b}`)));
  }, [sb, ativo]);
  useEffect(() => { recarregarIgn(); }, [recarregarIgn]);
  return { ignorados, recarregarIgn };
}

export async function naoEDuplicado(sb: SupabaseClient, a: ContatoLig, b: ContatoLig, avisar: (a: Aviso) => void, depois: () => unknown) {
  const { error } = await sb.rpc("ignorar_duplicado", { p_a: a.id, p_b: b.id });
  if (error) return avisar({ texto: erroLigar(error) });
  avisar({ texto: `${primeiro(a.nome)} e ${primeiro(b.nome)} não aparecem mais como duplicados.` });
  await depois();
}

// ---------- aviso com Desfazer ----------

export type Aviso = { texto: string; acaoId?: number | null; extra?: { rotulo: string; fazer: () => void } };

export function useAviso(sb: SupabaseClient, depois: () => unknown) {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const avisar = useCallback((a: Aviso, segundos = 15) => {
    setAviso(a);
    clearTimeout(t.current);
    t.current = setTimeout(() => setAviso(null), segundos * 1000);
  }, []);
  async function desfazer(id: number) {
    const { error } = await sb.rpc("desfazer_acao", { p_id: id });
    avisar({ texto: error ? erroLigar(error) : "Desfeito. Tudo voltou ao que era." }, 5);
    await depois();
  }
  const avisoEl = aviso && (
    <div className="aviso-acao" role="status">
      <span>{aviso.texto}</span>
      {!!aviso.acaoId && <button type="button" onClick={() => desfazer(aviso.acaoId!)}>Desfazer</button>}
      {aviso.extra && <button type="button" onClick={() => { aviso.extra!.fazer(); setAviso(null); }}>{aviso.extra.rotulo}</button>}
      <button type="button" aria-label="Fechar aviso" onClick={() => setAviso(null)}>Fechar</button>
    </div>
  );
  return { avisoEl, avisar };
}

// ---------- 1 clique: dono do código ----------

type RespostaDono = { ok: boolean; erro?: string; acao_id?: number | null; anfitriao_id?: string; criou?: boolean; ja_ligado?: boolean; convidados?: number };

export async function confirmarDono(codigo: string, contatoId: string, motivo: string, viu: boolean): Promise<RespostaDono> {
  return fetch("/api/parceiros/dono-codigo", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ codigo, contato_id: contatoId, motivo, viu }),
  }).then((x) => x.json()).catch(() => ({ ok: false, erro: "falha de conexão" }));
}

export function textoDono(nome: string, codigo: string, r: RespostaDono) {
  if (r.ja_ligado) return `${codigo} já estava ligado a ${primeiro(nome)}. Nada mudou.`;
  const conv = r.convidados ? ` ${r.convidados} ${r.convidados === 1 ? "pessoa que usou o código virou convidada" : "pessoas que usaram o código viraram convidadas"} dele.` : "";
  return r.criou ? `${primeiro(nome)} cadastrado como anfitrião e ligado a ${codigo}.${conv}` : `${codigo} ligado a ${primeiro(nome)}.${conv}`;
}

// Selo no card: "Dono do código CONVIDADO_X: N convidados, M vieram" e o botão de 1 clique.
export function SeloDono({ c, donos, podeAgir, depois, avisar, editarDetalhes }: {
  c: ContatoLig; donos: DonoCard[]; podeAgir: boolean; depois: () => unknown; avisar: (a: Aviso) => void; editarDetalhes: (anfitriaoId: string) => void;
}) {
  const [salvando, setSalvando] = useState(false);
  async function clicar(dn: DonoCard) {
    setSalvando(true);
    const r = await confirmarDono(dn.codigo, c.id, dn.porQue, dn.viu);
    setSalvando(false);
    if (!r.ok) return avisar({ texto: erroLigar({ message: r.erro }) });
    avisar({ texto: textoDono(c.nome, dn.codigo, r), acaoId: r.acao_id, extra: r.anfitriao_id ? { rotulo: "Editar detalhes", fazer: () => editarDetalhes(r.anfitriao_id!) } : undefined });
    await depois();
  }
  return (
    <>
      {donos.map((dn) => (
        <div key={dn.codigo} className="liga dono">
          <span><b>{dn.selo}</b> <span className="sub">({dn.motivo})</span></span>
          {podeAgir && (
            <button type="button" className="primary" disabled={salvando} onClick={() => clicar(dn)}
              title={`Usa o cadastro que já existe, programa pelo perfil e regra padrão. Por que é parceiro: ${dn.porQue}`}>
              {dn.anfitriao ? `Confirmar dono: ${primeiro(c.nome)}` : `Cadastrar ${primeiro(c.nome)} como anfitrião`}
            </button>
          )}
        </div>
      ))}
    </>
  );
}

// ---------- telefone e dados ----------

export function TelefoneCard({ telefone }: { telefone: string }) {
  const t = validarTelefone(telefone);
  if (t.estado === "vazio") return <span className="nophone">Sem telefone</span>;
  return (
    <>
      <span className="mono">{telefone}</span>
      {t.estado === "incompleto" && <span className="tel-incompleto" title={t.motivo}>telefone incompleto</span>}
    </>
  );
}

const ROTULO: Record<CampoDado, string> = { telefone: "WhatsApp", email: "E-mail", empresa: "Empresa", cargo: "Cargo", nome: "Nome" };
const CAMPO_RPC: Record<CampoDado, string> = { telefone: "p_telefone", email: "p_email", empresa: "p_empresa", cargo: "p_cargo", nome: "p_nome" };
const vazioRpc = (id: string) => ({ p_id: id, p_nome: "", p_telefone: "", p_email: "", p_empresa: "", p_cargo: "" });

// "WhatsApp encontrado no admin: (84) 98836-9032. Usar?"
export function Sugestoes({ c, lista, sb, depois, avisar }: { c: ContatoLig; lista: Sugestao[]; sb: SupabaseClient; depois: () => unknown; avisar: (a: Aviso) => void }) {
  const [salvando, setSalvando] = useState(false);
  async function usar(s: Sugestao) {
    setSalvando(true);
    const { data, error } = await sb.rpc("editar_dados", { ...vazioRpc(c.id), [CAMPO_RPC[s.campo]]: s.valor });
    setSalvando(false);
    if (error) return avisar({ texto: erroLigar(error) });
    avisar({ texto: `${ROTULO[s.campo]} de ${primeiro(c.nome)} atualizado.`, acaoId: (data as { acao_id: number | null })?.acao_id });
    await depois();
  }
  return (
    <>
      {lista.map((s) => (
        <div key={s.campo} className="liga">
          <span>{s.texto}. Usar? <span className="sub">({s.motivo})</span></span>
          <button type="button" disabled={salvando} onClick={() => usar(s)}>Usar</button>
        </div>
      ))}
    </>
  );
}

// Editar WhatsApp, e-mail, empresa, cargo e nome (com sobrenome). Vale para qualquer contato, não só "Faltam dados".
export function ModalEditarDados({ c, sb, sugestoes = [], fechar, depois, avisar }: {
  c: ContatoLig; sb: SupabaseClient; sugestoes?: Sugestao[]; fechar: () => void; depois: () => unknown; avisar: (a: Aviso) => void;
}) {
  const inicial = { nome: c.nome, telefone: c.telefone, email: c.email || "", empresa: c.empresa, cargo: c.cargo || "" };
  const [f, setF] = useState(inicial);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const tel = validarTelefone(f.telefone);
  const telMudou = f.telefone.trim() !== c.telefone.trim();

  async function salvar() {
    if (telMudou && tel.estado === "incompleto") return setErro(`Telefone incompleto (${tel.motivo}). Use DDD e 10 ou 11 números.`);
    const args = vazioRpc(c.id);
    (Object.keys(f) as (keyof typeof f)[]).forEach((k) => {
      if (f[k].trim() !== inicial[k].trim()) args[CAMPO_RPC[k] as keyof typeof args] = k === "telefone" && tel.estado === "ok" ? tel.formatado : f[k].trim();
    });
    setSalvando(true);
    const { data, error } = await sb.rpc("editar_dados", args);
    setSalvando(false);
    if (error) return setErro(erroLigar(error));
    const r = data as { acao_id: number | null; mudou: string[] };
    avisar({ texto: r.mudou.length ? `Dados de ${primeiro(f.nome)} salvos.` : "Nada mudou.", acaoId: r.acao_id });
    fechar();
    await depois();
  }

  const campo = (k: keyof typeof f, rotulo: string, tipo = "text") => {
    const s = sugestoes.find((x) => x.campo === k);
    return (
      <label className="f">{rotulo}
        <input type={tipo} value={f[k]} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setErro(""); }} />
        {k === "telefone" && f.telefone.trim() && tel.estado === "incompleto" && <span className="tel-incompleto">Telefone incompleto: {tel.motivo}</span>}
        {s && f[k] !== s.valor && (
          <span className="sub">{s.texto}. <button type="button" className="linkbtn" onClick={() => setF({ ...f, [k]: s.valor })}>Usar</button></span>
        )}
      </label>
    );
  };
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="editTitle" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in">
        <h2 id="editTitle">Editar dados de {c.nome}</h2>
        <p className="sub">Campo vazio fica como está. O que mudar vai para o histórico e dá para desfazer.</p>
        {campo("nome", "Nome completo (com sobrenome)")}
        {campo("telefone", "WhatsApp (com DDD)", "tel")}
        {campo("email", "E-mail", "email")}
        {campo("empresa", "Empresa")}
        {campo("cargo", "Cargo")}
        {erro && <p className="err" role="alert">{erro}</p>}
        <div className="novo-actions">
          <button type="button" className="primary" disabled={salvando} onClick={salvar}>Salvar</button>
          <button type="button" onClick={fechar}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}

// ---------- duplicados ----------

export function LinhaDuplicado({ dups, porId, podeAgir, juntar, ignorar }: {
  dups: Duplicado[]; porId: Map<string, ContatoLig>; podeAgir: boolean; juntar: (outro: ContatoLig) => void; ignorar: (outro: ContatoLig) => void;
}) {
  return (
    <>
      {dups.map((d) => {
        const o = porId.get(d.outro);
        if (!o) return null;
        return (
          <div key={d.outro} className="liga dup">
            <span>Possível duplicado de <b>{comEmpresa(o)}</b> ({d.motivo})</span>
            {podeAgir && (
              <>
                <button type="button" onClick={() => juntar(o)}>Juntar</button>
                <button type="button" className="linkbtn" onClick={() => ignorar(o)}>Não é duplicado</button>
              </>
            )}
          </div>
        );
      })}
    </>
  );
}

// Mostra antes o que fica e o que é herdado; o cadastro que sai é arquivado (nada é apagado).
export function ModalJuntar({ a, b, anfitrioes, sb, fechar, depois, avisar }: {
  a: ContatoLig; b: ContatoLig; anfitrioes: Set<string>; sb: SupabaseClient; fechar: () => void; depois: () => unknown; avisar: (a: Aviso) => void;
}) {
  const [ordem, setOrdem] = useState(() => quemFica(paraDuplicado(a), paraDuplicado(b), anfitrioes));
  const [fica, sai] = ordem;
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const podeTrocar = !anfitrioes.has(fica.id);
  const lado = (c: ContatoDuplicado, titulo: string) => (
    <div>
      <b>{titulo}</b>
      {comEmpresa(c)}<br />
      <span className="sub">{c.telefone || "Sem telefone"} · {c.status}{c.ponto_contato ? ` · ${c.ponto_contato}` : ""}{anfitrioes.has(c.id) ? " · anfitrião" : ""}</span>
    </div>
  );
  async function juntar() {
    setSalvando(true);
    const { data, error } = await sb.rpc("juntar_contatos", { p_fica: fica.id, p_sai: sai.id });
    setSalvando(false);
    if (error) return setErro(erroLigar(error));
    avisar({ texto: `Cadastros juntados em ${primeiro(fica.nome)}. ${sai.nome} foi arquivado.`, acaoId: (data as { acao_id: number }).acao_id });
    fechar();
    await depois();
  }
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="juntarTitle" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in">
        <h2 id="juntarTitle">Juntar cadastros</h2>
        <div className="juntar-lado">
          {lado(fica, "Fica")}
          {lado(sai, "Será arquivado")}
        </div>
        {podeTrocar && <button type="button" className="linkbtn" onClick={() => setOrdem([sai, fica])}>Trocar: ficar com {primeiro(sai.nome)}</button>}
        <p className="sub">{primeiro(fica.nome)} fica com: {previaJuntar(fica, sai).join(", ")}. Nada é apagado e dá para desfazer.</p>
        {erro && <p className="err" role="alert">{erro}</p>}
        <div className="novo-actions">
          <button type="button" className="primary" disabled={salvando} onClick={juntar}>Juntar</button>
          <button type="button" onClick={fechar}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}

// ---------- do time ----------

export async function marcarTime(sb: SupabaseClient, c: ContatoLig, valor: boolean, avisar: (a: Aviso) => void, depois: () => unknown) {
  const { data, error } = await sb.rpc("marcar_do_time", { p_id: c.id, p_valor: valor });
  if (error) return avisar({ texto: erroLigar(error) });
  avisar({ texto: valor ? `${primeiro(c.nome)} marcado como do time. Sai das listas de convite e de parceria.` : `${primeiro(c.nome)} não é mais do time.`, acaoId: (data as { acao_id: number | null })?.acao_id });
  await depois();
}

export function LinhaTime({ c, motivo, sb, depois, avisar }: { c: ContatoLig; motivo?: string; sb: SupabaseClient; depois: () => unknown; avisar: (a: Aviso) => void }) {
  if (c.do_time) return (
    <div className="liga time">
      <span>Do time Weevo/Grupo SB (fora das listas de convite e de parceria)</span>
      <button type="button" className="linkbtn" onClick={() => marcarTime(sb, c, false, avisar, depois)}>Não é do time</button>
    </div>
  );
  if (!motivo) return null;
  return (
    <div className="liga time">
      <span>Parece ser do time ({motivo}).</span>
      <button type="button" onClick={() => marcarTime(sb, c, true, avisar, depois)}>Marcar como do time</button>
    </div>
  );
}
