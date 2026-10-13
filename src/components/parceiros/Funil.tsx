"use client";

import { useMemo, useState } from "react";
import { ETAPAS_VEIO, PERFIS, SAIDAS, SEMP, SEM_PERFIL, SEM_PONTO, STATUSES, bateBusca, cleanEmpresa, fmtWhen, msgAgradecimento, rotuloPerfil, type Contato } from "@/lib/regras";
import { baixarCSV } from "@/lib/navegador";
import { erroAmigavel, type ContatoMin, type Ctx } from "./Crm";
import ModalAgradecer from "../ModalAgradecer";
import { Ficha, NovoParceiro } from "./Anfitrioes";

// Kanban do funil da etapa 1: só quem já recebeu pelo menos a primeira mensagem.
const COLUNAS = STATUSES.filter((s) => s !== "A contatar");
const ENCERRADAS = SAIDAS;
const curto = (s: string) => (s === SEMP ? "Sem perfil" : s);

export default function Funil(ctx: Ctx) {
  const { d, sb, toast, recarregar } = ctx;
  const [busca, setBusca] = useState("");
  const [ponto, setPonto] = useState("");
  const [perfil, setPerfil] = useState("");
  const [nota, setNota] = useState(0);
  const [verEncerradas, setVerEncerradas] = useState(true);
  const [mudou, setMudou] = useState<Record<string, string>>({}); // mudanças otimistas até recarregar
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [agradecer, setAgradecer] = useState<ContatoMin | null>(null);
  const [cadastro, setCadastro] = useState<string | null>(null);
  const [ficha, setFicha] = useState<string | null>(null);
  const anfFicha = ficha ? d.anfitrioes.find((a) => a.contato_id === ficha) : undefined;

  const statusDe = (c: ContatoMin) => mudou[c.id] ?? c.status;

  const base = useMemo(() => d.contatos.filter((c) => !c.removido_em && statusDe(c) !== "A contatar"), [d.contatos, mudou]); // eslint-disable-line react-hooks/exhaustive-deps
  const pontos = useMemo(() => [...new Set(base.map((c) => c.ponto_contato || SEM_PONTO))].sort((a, b) => a.localeCompare(b, "pt")), [base]);

  const filtrados = useMemo(() => base.filter((c) => {
    if (ponto && (c.ponto_contato || SEM_PONTO) !== ponto) return false;
    if (perfil && (c.tipo || "") !== (perfil === SEM_PERFIL ? "" : perfil)) return false;
    if (nota && (c.nota || 0) < nota) return false;
    if (busca.trim() && !bateBusca(c as unknown as Contato, busca)) return false;
    return true;
  }), [base, ponto, perfil, nota, busca]);

  const colunas = COLUNAS.filter((s) => verEncerradas || !ENCERRADAS.includes(s));
  const porColuna = (st: string) =>
    filtrados.filter((c) => statusDe(c) === st)
      .sort((a, b) => (b.status_atualizado_em || "").localeCompare(a.status_atualizado_em || "") || a.nome.localeCompare(b.nome, "pt"));

  async function mover(id: string, st: string) {
    const c = d.porId.get(id);
    if (!c || statusDe(c) === st) return;
    // "Anfitrião ativo" é o parceiro cadastrado e ativo: abre o cadastro (ou a ficha, para ativar).
    // A etapa muda sozinha quando o parceiro fica Ativo.
    if (st === "Anfitrião ativo" && !d.anfitrioes.some((a) => a.contato_id === id && a.situacao === "ativo")) {
      if (d.anfitrioes.some((a) => a.contato_id === id)) {
        setFicha(id);
        return toast(`Para ir a "Anfitrião ativo", deixe ${c.nome.split(" ")[0]} como Ativo na ficha e salve.`);
      }
      return setCadastro(id);
    }
    setMudou((m) => ({ ...m, [id]: st }));
    const { error } = await sb.rpc("mudar_status", { p_id: id, p_status: st });
    if (error) {
      setMudou((m) => { const n = { ...m }; delete n[id]; return n; });
      return toast(erroAmigavel(error));
    }
    toast(`${c.nome.split(" ")[0]} agora em "${curto(st)}"`);
    await recarregar();
    setMudou((m) => { const n = { ...m }; delete n[id]; return n; });
  }

  function exportar() {
    baixarCSV(`funil-${new Date().toISOString().slice(0, 10)}.csv`, ["Etapa", "Nome", "Empresa", "Ponto de contato", "Perfil", "Nota", "Telefone", "Cupom", "Atualizado"],
      colunas.flatMap((st) => porColuna(st).map((c) => [st, c.nome, cleanEmpresa(c.empresa), c.ponto_contato || SEM_PONTO, rotuloPerfil(c.tipo), c.nota ?? "", c.telefone, c.cupom || "", fmtWhen(c.status_atualizado_em)])));
  }

  return (
    <>
      <div className="crm-barra">
        <input type="search" placeholder="Buscar nome, empresa, cupom ou telefone" aria-label="Buscar no funil" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select aria-label="Ponto de contato" value={ponto} onChange={(e) => setPonto(e.target.value)}>
          <option value="">Todos os pontos de contato</option>
          {pontos.map((p) => <option key={p} value={p}>{p} ({base.filter((c) => (c.ponto_contato || SEM_PONTO) === p).length})</option>)}
        </select>
        <select aria-label="Perfil" value={perfil} onChange={(e) => setPerfil(e.target.value)}>
          <option value="">Todos os perfis</option>
          {PERFIS.map((p) => <option key={p.valor} value={p.valor || SEM_PERFIL}>{p.rotulo}</option>)}
        </select>
        <select aria-label="Nota mínima" value={nota} onChange={(e) => setNota(Number(e.target.value))}>
          <option value={0}>Qualquer nota</option>
          <option value={3}>Nota 3 ou mais</option>
          <option value={4}>Nota 4 ou mais</option>
          <option value={5}>Só nota 5</option>
        </select>
      </div>
      <div className="crm-barra">
        <label className="mini" style={{ fontSize: 14, color: "var(--fg)" }}>
          <input type="checkbox" style={{ width: "auto" }} checked={verEncerradas} onChange={(e) => setVerEncerradas(e.target.checked)} /> Mostrar saídas (faltou, sem interesse e sem perfil)
        </label>
        <button type="button" onClick={exportar}>Baixar CSV</button>
        <span className="sub">{filtrados.length} de {base.length} contatos já abordados. Arraste o card para mudar a etapa.</span>
      </div>

      <div className="kanban" role="list" aria-label="Funil por etapa">
        {colunas.map((st) => {
          const cards = porColuna(st);
          return (
            <section
              key={st}
              role="listitem"
              aria-label={`${curto(st)}: ${cards.length}`}
              className={`kb-col ${ENCERRADAS.includes(st) ? "encerrada" : ""} ${sobre === st ? "sobre" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setSobre(st); }}
              onDragLeave={() => setSobre((s) => (s === st ? null : s))}
              onDrop={(e) => { e.preventDefault(); setSobre(null); const id = e.dataTransfer.getData("text/plain") || arrastando; if (id) mover(id, st); }}
            >
              <header className="kb-cab"><span>{curto(st)}</span><b>{cards.length}</b></header>
              <div className="kb-cards">
                {cards.length === 0 && <p className="sub kb-vazio">Ninguém aqui</p>}
                {cards.slice(0, 200).map((c) => (
                  <article
                    key={c.id}
                    className={`kb-card ${arrastando === c.id ? "arrastando" : ""}`}
                    draggable
                    onDragStart={(e) => { e.dataTransfer.setData("text/plain", c.id); e.dataTransfer.effectAllowed = "move"; setArrastando(c.id); }}
                    onDragEnd={() => setArrastando(null)}
                  >
                    <div className="kb-nome">{c.nome}</div>
                    {cleanEmpresa(c.empresa) && <div className="kb-emp">{cleanEmpresa(c.empresa)}</div>}
                    <div className="kb-chips">
                      {c.tipo && <span className={`chip ${c.tipo === "Parceiro" ? "parc" : "cli"}`}>{rotuloPerfil(c.tipo)}</span>}
                      {c.nota != null && <span className={`chip n${c.nota}`}>Nota {c.nota}</span>}
                      {c.veio_workshop && <span className="chip veio">Já veio</span>}
                    </div>
                    <div className="kb-meta">{c.ponto_contato || SEM_PONTO}{c.status_atualizado_em ? ` · ${fmtWhen(c.status_atualizado_em)}` : ""}</div>
                    <select aria-label={`Etapa de ${c.nome}`} value={statusDe(c)} onChange={(e) => mover(c.id, e.target.value)}>
                      {STATUSES.map((s) => <option key={s} value={s}>{curto(s)}</option>)}
                    </select>
                    {ETAPAS_VEIO.includes(statusDe(c)) && c.ponto_contato && (
                      <button type="button" style={{ marginTop: 6, width: "100%", justifyContent: "center" }} onClick={() => setAgradecer(c)}
                        title={`Agradecer ${c.ponto_contato} por ter convidado ${c.nome}`}>
                        Agradecer quem convidou
                      </button>
                    )}
                  </article>
                ))}
                {cards.length > 200 && <p className="sub kb-vazio">e mais {cards.length - 200}. Use os filtros.</p>}
              </div>
            </section>
          );
        })}
      </div>

      {cadastro && (
        <NovoParceiro {...ctx} inicial={cadastro} fechar={() => setCadastro(null)}
          abrir={(id) => { setCadastro(null); setFicha(id); toast("Parceiro cadastrado. Para ir a \"Anfitrião ativo\", complete o ICP, marque Ativo e salve."); }} />
      )}
      {anfFicha && <Ficha {...ctx} a={anfFicha} fechar={() => setFicha(null)} />}
      {agradecer && (
        <ModalAgradecer para={agradecer.ponto_contato} telefone="" texto={msgAgradecimento(agradecer, d.contatos)} toast={toast} fechar={() => setAgradecer(null)} />
      )}
    </>
  );
}
