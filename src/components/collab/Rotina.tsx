"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { alertas, comAlertaDoFunil, hojeISO, rotuloD, type EtapaId, type Parceiro } from "@/lib/collab";
import { ROTINA, agendaDoDia, chaveDoCard, chaveDoItem, horaCurta, nomeDaColuna, numeroDaColuna, ordenarHoje, temOQueConferir } from "@/lib/collab-prazos";
import { enviosDoDia, textoDoEnvio } from "@/lib/collab-envios";
import ImagemEnvio from "./ImagemEnvio";

type Marca = { feito: boolean; por: string; em: string };

// Aba Rotina: checklist do que conferir hoje em cada etapa do Funil. As marcações ficam em collab_ajustes, iguais para
// o time todo. Marcar aqui não mexe no card, menos nos envios dos grupos: esses marcam o passo do próprio card. Contagens e alertas são os mesmos do Funil
// (porEtapa vem de agruparPorEtapa e os alertas da função alertas, as mesmas que o Funil usa).
export default function Rotina({ sb, email, avisar, salvar, parceiros, porEtapa, abrir }: {
  sb: SupabaseClient;
  email: string;
  avisar: (t: string) => void;
  salvar: (id: string, patch: Partial<Parceiro>) => Promise<boolean>;
  parceiros: Parceiro[];
  porEtapa: Map<EtapaId, Parceiro[]>;
  abrir: (id: string) => void;
}) {
  const hoje = hojeISO();
  const comAlerta = ordenarHoje(comAlertaDoFunil(parceiros));
  const agenda = agendaDoDia(parceiros, hoje);
  const envios = enviosDoDia(parceiros, hoje);
  const [enviando, setEnviando] = useState("");
  const marcarEnvio = async (p: Parceiro, id: string, v: boolean) => {
    const c = { ...(p.checklist || {}) };
    if (v) c[id] = new Date().toISOString(); else delete c[id];
    setEnviando(p.id);
    await salvar(p.id, { checklist: c });
    setEnviando("");
  };

  const doDia = ROTINA.filter((l) => temOQueConferir(l, (porEtapa.get(l.etapa) || []).length)).flatMap((l) => l.itens.map((i) => chaveDoItem(l, i.id, hoje)));
  const chaves = [...agenda.map((c) => c.chave), ...comAlerta.map((p) => chaveDoCard(p.id, hoje)), ...doDia];
  const lista = chaves.join(",");
  const pedido = useMemo(() => lista.split(","), [lista]);

  const [marcas, setMarcas] = useState<Record<string, Marca>>({});
  const [pronto, setPronto] = useState(false); // só libera as caixinhas depois de ler o que já foi marcado
  const [salvando, setSalvando] = useState<string[]>([]);
  const [erro, setErro] = useState("");

  const ler = useCallback(async () => {
    const { data, error } = await sb.from("collab_ajustes").select("chave, valor").in("chave", pedido);
    if (error) { setErro(error.message); return; }
    setErro("");
    setMarcas(Object.fromEntries(((data || []) as { chave: string; valor: Marca }[]).map((l) => [l.chave, l.valor])));
    setPronto(true);
  }, [sb, pedido]);
  // Lê ao abrir e quando a pessoa volta para a janela, para pegar o que outra pessoa do time marcou.
  useEffect(() => {
    ler();
    window.addEventListener("focus", ler);
    return () => window.removeEventListener("focus", ler);
  }, [ler]);

  const marcar = async (chave: string, feito: boolean) => {
    const valor: Marca = { feito, por: email, em: new Date().toISOString() };
    const antes = marcas[chave];
    setSalvando((l) => [...l, chave]);
    setMarcas((m) => ({ ...m, [chave]: valor }));
    const mudar = () => sb.from("collab_ajustes").update({ valor }).eq("chave", chave).select();
    let r = await mudar();
    if (!r.error && !r.data?.length) {
      r = await sb.from("collab_ajustes").insert({ chave, valor }).select();
      if (r.error?.code === "23505") r = await mudar(); // outra pessoa marcou no mesmo instante
    }
    if (r.error) {
      setMarcas((m) => {
        const volta = { ...m };
        if (antes) volta[chave] = antes; else delete volta[chave];
        return volta;
      });
      avisar("Não salvou: " + r.error.message);
    }
    setSalvando((l) => l.filter((c) => c !== chave));
  };
  const feito = (chave: string) => !!marcas[chave]?.feito;
  const feitos = chaves.filter(feito).length + envios.filter((x) => x.feito).length;
  const total = chaves.length + envios.length;
  const quemMarcou = (chave: string) => {
    const m = marcas[chave];
    return m?.feito ? `Marcado por ${m.por} em ${new Date(m.em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}` : undefined;
  };
  const caixa = (chave: string, rotulo?: string) => (
    <input type="checkbox" checked={feito(chave)} disabled={!pronto || salvando.includes(chave)} aria-label={rotulo} title={quemMarcou(chave)}
      onChange={(e) => marcar(chave, e.target.checked)} />
  );

  const linkCard = (p: Parceiro, mostrarColuna = false) => (
    <button type="button" className="wv-rot-card" onClick={() => abrir(p.id)} title="Abrir o card">
      <b>{p.nome}</b>
      {p.empresa && <span className="wv-mut"> · {p.empresa}</span>}
      {mostrarColuna && <span className="wv-tag">{numeroDaColuna(p.etapa)} {nomeDaColuna(p.etapa)}</span>}
      {p.data_collab && <span className="wv-tag t">{rotuloD(p.data_collab)}</span>}
      <span className="wv-rot-al">{alertas(p).map((a) => a.texto).join(" · ")}</span>
    </button>
  );

  return (
    <>
      <div className="wv-cabeca">
        <div>
          <h1>Rotina de <em>hoje</em></h1>
          <p>Marque o que já foi conferido. O checklist recomeça todo dia; nas colunas 09 e Pediu para depois, toda segunda.</p>
        </div>
        <div className="wv-rot-prog" role="status">
          <span>{pronto ? <><b>{feitos}</b> de {total} feitos</> : erro ? "Marcações indisponíveis" : "Carregando…"}</span>
          <span className="wv-barra" aria-hidden><i style={{ width: `${total ? (feitos / total) * 100 : 0}%` }} /></span>
        </div>
      </div>
      {erro && <div className="wv-al risco" role="alert"><span aria-hidden>⚠</span><span>Não consegui ler as marcações: {erro}</span></div>}

      <section className="wv-bloco">
        <h3>Hora marcada</h3>
        {agenda.length === 0 ? <p className="wv-mut">Nenhuma reunião nem workshop hoje. A data e a hora da reunião são preenchidas nos dados do card.</p> : (
          <ul className="wv-rot-hoje wv-rot-agenda">{agenda.map((c) => (
            <li key={c.chave} className={feito(c.chave) ? "feito" : ""}>
              <div className="wv-rot-item">
                {caixa(c.chave, `Feito: ${c.tipo === "reuniao" ? "reunião" : "workshop"} com ${c.p.nome}`)}
                <span className="wv-rot-hora">{c.minutos === null ? "Sem hora" : horaCurta(c.minutos)}</span>
                <button type="button" className="wv-rot-card" onClick={() => abrir(c.p.id)} title="Abrir o card">
                  <b>{c.tipo === "reuniao" ? "Reunião" : "Workshop"} com {c.p.nome}</b>
                  {c.p.empresa && <span className="wv-mut"> · {c.p.empresa}</span>}
                </button>
              </div>
            </li>
          ))}</ul>
        )}
      </section>

      {envios.length > 0 && (
        <section className="wv-bloco">
          <h3>Enviar nos grupos hoje</h3>
          <ul className="wv-rot-hoje wv-rot-agenda">{envios.map(({ e, p, feito: ok, dias }) => (
            <li key={e.id + p.id} className={ok ? "feito" : ""}>
              <div className="wv-rot-item">
                <input type="checkbox" checked={ok} disabled={enviando === p.id} aria-label={`Enviado: ${e.imagem}, ${p.nome}`} onChange={(ev) => marcarEnvio(p, e.id, ev.target.checked)} />
                <span className="wv-rot-hora">{dias ? `D-${dias}` : "D0"}</span>
                <button type="button" className="wv-rot-card" onClick={() => abrir(p.id)} title="Abrir o card">
                  <b>Imagem &quot;{e.imagem}&quot; no {e.grupo}</b>
                  <span className="wv-mut"> · {p.nome}{p.empresa && `, ${p.empresa}`}</span>
                </button>
                <button type="button" className="wv-b s" onClick={async () => {
                  try { await navigator.clipboard.writeText(textoDoEnvio(e, p)); avisar("Mensagem copiada"); } catch { avisar("Não consegui copiar"); }
                }}>Copiar mensagem</button>
              </div>
              <ImagemEnvio sb={sb} p={p} e={e} avisar={avisar} />
            </li>
          ))}</ul>
        </section>
      )}

      <section className="wv-bloco">
        <p className="wv-rot-quem">
          <b>Quem executa:</b> Márcio. <b>Frequência:</b> diária nas colunas 01 a 05 e 08; por data nas colunas 06 e 07;
          toda segunda, visão geral e a coluna Pediu para depois.
        </p>
        <div>
          <b>Gatilhos de alerta do POP</b>
          <ul className="wv-rot-gatilhos">
            <li>Parceiro aprovado sem 1ª mensagem há 2 dias úteis</li>
            <li>Acordo sem data há 7 dias</li>
            <li>Data fechada sem sala reservada</li>
            <li>Kit não entregue em 2 dias úteis após o acordo</li>
            <li>Inscritos sem grupo ou sem divulgação</li>
            <li>D-7 abaixo do mínimo</li>
            <li>D+1 sem relatório</li>
          </ul>
        </div>
      </section>

      <section className="wv-bloco">
        <h3>Hoje <span className="wv-rot-total">{comAlerta.length} {comAlerta.length === 1 ? "card com alerta" : "cards com alerta"}</span></h3>
        {comAlerta.length === 0 ? <p className="wv-mut">Nenhum card com alerta hoje.</p> : (
          <>
            <p className="wv-mut">Na ordem de prioridade: Kit e convites, Workshop, Pós-workshop, Confirmar presença e depois da coluna 04 até a 01.</p>
            <ol className="wv-rot-hoje">{comAlerta.map((p) => {
              const c = chaveDoCard(p.id, hoje);
              return <li key={p.id} className={feito(c) ? "feito" : ""}><div className="wv-rot-item">{caixa(c, `Conferido: ${p.nome}`)}{linkCard(p, true)}</div></li>;
            })}</ol>
          </>
        )}
      </section>

      <div className="wv-tab-wrap">
        <table className="wv-tab wv-rot-tab">
          <thead>
            <tr><th>Etapa</th><th>Cards</th><th>Com alerta</th><th>O que conferir</th><th>Alerta</th><th>Frequência</th><th>Cards em alerta</th></tr>
          </thead>
          <tbody>
            {ROTINA.map((l) => {
              const cards = porEtapa.get(l.etapa) || [];
              const emAlerta = cards.filter((p) => alertas(p).length > 0);
              return (
                <tr key={l.etapa}>
                  <td><span className="wv-rot-num">{numeroDaColuna(l.etapa)}</span> <b>{nomeDaColuna(l.etapa)}</b></td>
                  <td className="wv-rot-n">{cards.length}</td>
                  <td className={`wv-rot-n${emAlerta.length ? " alerta" : ""}`}>{emAlerta.length}</td>
                  <td>{!temOQueConferir(l, cards.length) ? <span className="wv-mut">Sem cards nesta etapa</span> : (
                    <ul className="wv-rot-check">{l.itens.map((i) => {
                      const c = chaveDoItem(l, i.id, hoje);
                      return <li key={i.id} className={feito(c) ? "feito" : ""}><label className="wv-rot-item">{caixa(c)}<span>{i.texto}</span></label></li>;
                    })}</ul>
                  )}</td>
                  <td>{l.alerta}</td>
                  <td>{l.revisao}</td>
                  <td>{emAlerta.length === 0 ? <span className="wv-mut">Nenhum</span> : (
                    <ul className="wv-rot-lista">{emAlerta.map((p) => <li key={p.id}>{linkCard(p)}</li>)}</ul>
                  )}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
