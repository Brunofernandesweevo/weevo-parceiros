"use client";

import { useState } from "react";
import { PERFIS, phoneDigits } from "@/lib/regras";
import { copyText } from "@/lib/navegador";
import { hojeSP } from "@/lib/parceiros";
import {
  GANCHO_PADRAO, ICP_CRITERIOS, MENSAGENS, ROTULO_ENVIO, dadosFaltando, icpPontosContato, montarMensagem, proximaMensagem,
  type CampoIcp, type ChaveMensagem,
} from "@/lib/workshop";
import { erroAmigavel, type ContatoMin, type Ctx } from "./Crm";

const dataCurta = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

// Mensagem de parceria personalizada: roteiro do áudio (longo ou curto), texto que vai junto e os 2 lembretes.
// O texto pode ser ajustado antes de copiar; "Editar texto padrão" muda o modelo para todo mundo (Admin e Operação).
export function ModalParceria({ c, d, sb, toast, recarregar, fechar }: Pick<Ctx, "d" | "sb" | "toast" | "recarregar"> & { c: ContatoMin; fechar: () => void }) {
  const envios = d.envios.get(c.id) || {};
  const prox = proximaMensagem(envios, hojeSP());
  const inicial: ChaveMensagem = prox?.tipo === "parceria_lembrete1" ? "lembrete1" : prox?.tipo === "parceria_lembrete2" ? "lembrete2" : "audio_longo";
  const [aba, setAba] = useState<ChaveMensagem>(inicial);
  const [editados, setEditados] = useState<Partial<Record<ChaveMensagem, string>>>({});
  const [modelo, setModelo] = useState<string | null>(null); // editando o texto padrão
  const [salvando, setSalvando] = useState(false);
  const m = MENSAGENS.find((x) => x.chave === aba)!;
  const texto = editados[aba] ?? montarMensagem(d.mensagens[aba], c);
  const ehAudio = aba.startsWith("audio");
  const ph = phoneDigits(c.telefone);
  const semGancho = !c.icp?.gancho;

  async function marcarEnviado() {
    if (!m.envio) return;
    setSalvando(true);
    const { error } = await sb.rpc("registrar_parceria", { p_id: c.id, p_tipo: m.envio });
    setSalvando(false);
    if (error) return toast(erroAmigavel(error));
    toast(`${ROTULO_ENVIO[m.envio]} marcado como enviado para ${c.nome.split(" ")[0]}.`);
    await recarregar();
  }

  async function salvarModelo() {
    if (modelo == null) return;
    setSalvando(true);
    const { error } = await sb.rpc("salvar_mensagem_parceria", { p_chave: aba, p_texto: modelo });
    setSalvando(false);
    if (error) return toast(erroAmigavel(error));
    toast("Texto padrão salvo. Vale para todos os próximos.");
    setModelo(null);
    setEditados((e) => { const n = { ...e }; delete n[aba]; return n; });
    await recarregar();
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="parcTitle" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in largo">
        <h2 id="parcTitle">Mensagem de parceria para {c.nome}</h2>
        <p className="sub">
          {[c.empresa, c.cargo].filter(Boolean).join(" · ")}{ph ? ` · ${c.telefone}` : ""}
          {" · "}
          {(["parceria_audio", "parceria_lembrete1", "parceria_lembrete2"] as const)
            .map((t) => envios[t] ? `${ROTULO_ENVIO[t]} enviado em ${dataCurta(envios[t]!)}` : null).filter(Boolean).join(" · ") || "nada enviado ainda"}
          {prox && prox.tipo !== "parceria_audio" && (prox.dias > 0 ? ` · ${ROTULO_ENVIO[prox.tipo]} em ${prox.dias} ${prox.dias === 1 ? "dia" : "dias"}` : ` · ${ROTULO_ENVIO[prox.tipo]}: hoje`)}
        </p>
        {semGancho && (
          <div className="alert">A pesquisa ainda não escreveu por que {c.nome.split(" ")[0]} tem perfil. Usei a frase padrão; ajuste no texto abaixo ou espere a próxima rodada da rotina.</div>
        )}
        <div className="abas" role="tablist" aria-label="Mensagens">
          {MENSAGENS.map((x) => (
            <button key={x.chave} type="button" role="tab" aria-selected={aba === x.chave} className={aba === x.chave ? "ativa" : ""}
              onClick={() => { setAba(x.chave); setModelo(null); }}>
              {x.rotulo}
            </button>
          ))}
        </div>
        <p className="sub">{m.dica}{ehAudio ? " Leia em voz alta e grave o áudio no WhatsApp." : ""}</p>
        {modelo == null ? (
          <textarea rows={ehAudio ? 14 : 5} value={texto} aria-label={m.rotulo} onChange={(e) => setEditados({ ...editados, [aba]: e.target.value })} />
        ) : (
          <>
            <p className="sub">Texto padrão (vale para todos). Use {"{primeiro_nome}"}, {"{gancho}"} (por que a pessoa tem perfil) e {"{momento}"} (o que ela disse no workshop). O que estiver entre [[ ]] some quando não houver momento.</p>
            <textarea rows={14} value={modelo} aria-label="Texto padrão" onChange={(e) => setModelo(e.target.value)} />
          </>
        )}
        <div className="novo-actions">
          {modelo == null ? (
            <>
              <button type="button" className="primary"
                onClick={async () => toast((await copyText(texto)) ? (ehAudio ? "Roteiro copiado." : "Texto copiado. Cole no WhatsApp.") : "Não deu para copiar. Tente de novo.")}>
                {ehAudio ? "Copiar roteiro" : "Copiar texto"}
              </button>
              {!ehAudio && (
                <a className="btn" href={`https://wa.me/${ph}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener">Abrir WhatsApp com o texto</a>
              )}
              {m.envio && (
                <button type="button" disabled={salvando} onClick={marcarEnviado}>
                  {envios[m.envio] ? `Enviado em ${dataCurta(envios[m.envio]!)}. Marcar de novo` : `Marcar ${ROTULO_ENVIO[m.envio]} como enviado`}
                </button>
              )}
              <button type="button" className="linkbtn" onClick={() => setModelo(d.mensagens[aba])}>Editar texto padrão</button>
            </>
          ) : (
            <>
              <button type="button" className="primary" disabled={salvando} onClick={salvarModelo}>Salvar texto padrão</button>
              <button type="button" onClick={() => setModelo(null)}>Cancelar</button>
            </>
          )}
          <button type="button" onClick={fechar}>Fechar</button>
        </div>
        {(c.icp?.gancho || c.icp?.momento) && (
          <p className="sub">Da pesquisa: {c.icp?.gancho || GANCHO_PADRAO}{c.icp?.momento ? ` No workshop: ${c.icp.momento}.` : ""}</p>
        )}
      </div>
    </div>
  );
}

// ICP sugerido pela pesquisa da rotina pós-workshop: o Bruno confere, corrige e confirma.
// Com perfil de parceiro (marcado como Parceiro ou 3+ critérios), segue direto para a mensagem de parceria.
export function ModalIcp({ c, sb, toast, recarregar, fechar, abrirMensagem }: Pick<Ctx, "sb" | "toast" | "recarregar"> & { c: ContatoMin; fechar: () => void; abrirMensagem: () => void }) {
  const icp = c.icp || {};
  const [marcados, setMarcados] = useState<Record<CampoIcp, boolean>>(
    Object.fromEntries(ICP_CRITERIOS.map((i) => [i.campo, i.campo === "icp_viu_workshop" ? icp[i.campo] !== false : icp[i.campo] === true])) as Record<CampoIcp, boolean>,
  );
  const [tipo, setTipo] = useState(c.tipo || icp.perfil || "");
  const [nota, setNota] = useState(icp.nota || "");
  const [salvando, setSalvando] = useState(false);
  const total = Object.values(marcados).filter(Boolean).length;

  async function confirmar() {
    setSalvando(true);
    const { error } = await sb.rpc("confirmar_icp", { p_id: c.id, p_icp: { ...marcados, nota }, p_tipo: tipo });
    setSalvando(false);
    if (error) return toast(erroAmigavel(error));
    await recarregar();
    if (tipo === "Parceiro" || total >= 3) {
      toast(`ICP de ${c.nome.split(" ")[0]} confirmado (${total}/5). Aqui está a mensagem de parceria.`);
      return abrirMensagem();
    }
    toast(`ICP de ${c.nome.split(" ")[0]} confirmado (${total}/5).`);
    fechar();
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="icpTitle" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in">
        <h2 id="icpTitle">ICP de {c.nome}</h2>
        <p className="sub">
          {[c.empresa, c.cargo].filter(Boolean).join(" · ") || "Empresa não informada"}
          {c.email ? ` · ${c.email}` : ""}
          {phoneDigits(c.telefone) ? ` · ${c.telefone}` : ""}
        </p>
        {c.icp_confirmado_em ? (
          <p className="sub">Confirmado em {new Date(c.icp_confirmado_em).toLocaleDateString("pt-BR")}. Pode corrigir e confirmar de novo.</p>
        ) : c.icp ? (
          <p className="sub"><b>Sugestão da pesquisa ({icpPontosContato(icp)}/5).</b> Confira e confirme.</p>
        ) : (
          <p className="sub">Ainda sem pesquisa. Marque o que você souber.</p>
        )}
        {icp.resumo && <div className="preview">{icp.resumo}</div>}
        {!!icp.fontes?.length && (
          <p className="sub">Fontes: {icp.fontes.map((f, k) => <a key={f} href={f} target="_blank" rel="noopener noreferrer">{k > 0 ? ", " : ""}{new URL(f).hostname}</a>)}</p>
        )}
        <fieldset className="icp">
          <legend>ICP do parceiro ({total}/5)</legend>
          {ICP_CRITERIOS.map((i) => (
            <label key={i.campo} style={{ alignItems: "flex-start" }}>
              <input type="checkbox" checked={marcados[i.campo]} onChange={(e) => setMarcados({ ...marcados, [i.campo]: e.target.checked })} />
              <span>
                {i.rotulo}
                {!c.icp_confirmado_em && icp[i.campo] == null && c.icp && <span className="chip" style={{ marginLeft: 6 }}>não achei</span>}
                {icp.motivos?.[i.campo] && <><br /><span className="sub">{icp.motivos[i.campo]}</span></>}
              </span>
            </label>
          ))}
        </fieldset>
        <label className="f">Perfil
          <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {PERFIS.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}{icp.perfil === p.valor && p.valor ? " (sugerido)" : ""}</option>)}
          </select>
        </label>
        <label className="f">Observação (opcional)
          <textarea rows={2} value={nota} onChange={(e) => setNota(e.target.value)} />
        </label>
        <div className="novo-actions">
          <button type="button" className="primary" disabled={salvando} onClick={confirmar}>Confirmar ICP</button>
          <button type="button" onClick={fechar}>Fechar</button>
        </div>
      </div>
    </div>
  );
}

// Completa os dados de quem entrou pelo workshop sem nome completo, WhatsApp ou empresa.
export function ModalDados({ c, sb, toast, recarregar, fechar }: Pick<Ctx, "sb" | "toast" | "recarregar"> & { c: ContatoMin; fechar: () => void }) {
  const [f, setF] = useState({ nome: c.nome, telefone: c.telefone, email: c.email, empresa: c.empresa, cargo: c.cargo });
  const [salvando, setSalvando] = useState(false);
  const falta = dadosFaltando(f);

  async function salvar() {
    setSalvando(true);
    const { error } = await sb.rpc("completar_dados", { p_id: c.id, p_nome: f.nome, p_telefone: f.telefone, p_email: f.email, p_empresa: f.empresa, p_cargo: f.cargo });
    setSalvando(false);
    if (error) return toast(erroAmigavel(error));
    toast(falta.length ? `Salvo. Ainda falta: ${falta.join(", ")}.` : `Dados de ${f.nome.split(" ")[0]} completos.`);
    await recarregar();
    fechar();
  }

  const campo = (k: keyof typeof f, rotulo: string, tipo = "text") => (
    <label className="f">{rotulo}
      <input type={tipo} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="dadosTitle" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in">
        <h2 id="dadosTitle">Completar dados</h2>
        <p className="sub">{falta.length ? `Falta: ${falta.join(", ")}.` : "Tudo preenchido."} Confira no weevoedu.com ou pergunte a quem convidou.</p>
        {campo("nome", "Nome completo")}
        {campo("telefone", "WhatsApp", "tel")}
        {campo("email", "E-mail", "email")}
        {campo("empresa", "Empresa")}
        {campo("cargo", "Cargo")}
        <div className="novo-actions">
          <button type="button" className="primary" disabled={salvando} onClick={salvar}>Salvar</button>
          <button type="button" onClick={fechar}>Fechar</button>
        </div>
      </div>
    </div>
  );
}

// Exclui o possível parceiro do CRM (exclusão suave: some das listas, o histórico fica). Admin e Operação.
export function ModalExcluir({ c, sb, toast, recarregar, fechar }: Pick<Ctx, "sb" | "toast" | "recarregar"> & { c: ContatoMin; fechar: () => void }) {
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);

  async function excluir() {
    setSalvando(true);
    const { error } = await sb.rpc("excluir_contato", { p_id: c.id, p_motivo: motivo });
    setSalvando(false);
    if (error) return toast(erroAmigavel(error));
    toast(`${c.nome.split(" ")[0]} foi excluído do CRM.`);
    fechar();
    await recarregar();
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="excTitle" onClick={(e) => e.target === e.currentTarget && fechar()}>
      <div className="modal-in">
        <h2 id="excTitle">Excluir {c.nome}?</h2>
        <p className="sub">
          {[c.empresa, c.cargo].filter(Boolean).join(" · ")}{c.ponto_contato ? ` · carteira de ${c.ponto_contato}` : ""}
        </p>
        <p>A pessoa sai do Funil, da página de Convites e das listas, e a rotina pós-workshop não a cadastra de novo. O histórico fica guardado, então dá para desfazer se precisar.</p>
        <label className="f">Motivo (opcional)
          <textarea rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: cadastro duplicado, pediu para não ser contatado" />
        </label>
        <div className="novo-actions">
          <button type="button" className="perigo" disabled={salvando} onClick={excluir}>Excluir</button>
          <button type="button" autoFocus onClick={fechar}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
