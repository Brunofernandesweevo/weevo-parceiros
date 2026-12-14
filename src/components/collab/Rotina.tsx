"use client";

import { alertas, comAlertaDoFunil, hojeISO, rotuloD, type EtapaId, type Parceiro } from "@/lib/collab";
import { ROTINA, nomeDaColuna, numeroDaColuna, ordenarHoje } from "@/lib/collab-prazos";

// Aba Rotina: o que conferir hoje em cada etapa do Funil. Sem dado novo: contagens e alertas são os mesmos do Funil
// (porEtapa vem de agruparPorEtapa e os alertas da função alertas, as mesmas que o Funil usa).
export default function Rotina({ parceiros, porEtapa, abrir }: {
  parceiros: Parceiro[];
  porEtapa: Map<EtapaId, Parceiro[]>;
  abrir: (id: string) => void;
}) {
  const hoje = hojeISO();
  const comAlerta = ordenarHoje(comAlertaDoFunil(parceiros), hoje);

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
          <p>O que conferir em cada etapa do Funil. Os números e os alertas são os mesmos do Funil.</p>
        </div>
      </div>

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
            <p className="wv-mut">Primeiro quem já passou do D0 ou está a até 3 dias dele; depois o resto, da coluna 09 até a 01.</p>
            <ol className="wv-rot-hoje">{comAlerta.map((p) => <li key={p.id}>{linkCard(p, true)}</li>)}</ol>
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
                  <td>{l.conferir}</td>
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
