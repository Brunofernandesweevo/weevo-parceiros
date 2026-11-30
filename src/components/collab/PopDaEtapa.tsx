import { POP_DA_ETAPA, type EtapaId } from "@/lib/collab";
import { POP_ETAPAS, POP_VERSAO } from "@/lib/pop-collab";

// Trecho do POP-COL-001 da etapa do card: como fazer, prazo, pronto quando e os links clicáveis.
// "Abrir o POP inteiro" leva à página do POP já na linha da etapa.
export default function PopDaEtapa({ etapa }: { etapa: EtapaId }) {
  const numeros = POP_DA_ETAPA[etapa] || [];
  return (
    <section className="wv-bloco wv-pop-etapa">
      <h3><span className="num">POP</span>O que o POP manda fazer</h3>
      {numeros.map((n) => {
        const e = POP_ETAPAS[n];
        if (!e) return null;
        return (
          <div key={n} className="wv-pop-linha">
            <div className="tit">
              <b>Etapa {n} · {e.nome}</b>
              <a className="wv-b s" href={`/collab/pop#etapa-${n}`} target="_blank" rel="noopener">Abrir no POP ↗</a>
            </div>
            <div className="wv-meta">
              <div><span>Dono</span>{e.dono}</div>
              <div><span>Prazo</span>{e.prazo}</div>
              <div><span>Pronto quando</span>{e.pronto}</div>
            </div>
            <div className="como" dangerouslySetInnerHTML={{ __html: e.comoFazer }} />
          </div>
        );
      })}
      <div className="wv-linha">
        <a className="wv-b s" href="/collab/pop" target="_blank" rel="noopener">Abrir o POP inteiro ↗</a>
        <span className="wv-mut">POP-COL-001 · {POP_VERSAO}</span>
      </div>
    </section>
  );
}
