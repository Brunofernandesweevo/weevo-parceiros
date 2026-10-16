"use client";

import { useState } from "react";
import { anfitrioesDaLista } from "@/lib/parceiros";
import type { Ctx } from "./Crm";
import Anfitrioes from "./Anfitrioes";
import PontosContato from "./PontosContato";
import NaoIdentificados from "./NaoIdentificados";

// Aba Parceiros: três seções. Pontos de contato (o time, que convida a própria carteira), anfitriões (parceiros
// cadastrados, que dão códigos aos clientes deles) e anfitriões não identificados (cupons de fora do sistema).
export default function Parceiros(ctx: Ctx) {
  const [secao, setSecao] = useState<"pontos" | "anfitrioes" | "nao_identificados">("pontos");
  return (
    <>
      <div className="secoes" role="group" aria-label="Seção da aba Parceiros">
        <button type="button" className={secao === "pontos" ? "ativa" : ""} aria-pressed={secao === "pontos"} onClick={() => setSecao("pontos")}>
          Pontos de contato
        </button>
        <button type="button" className={secao === "anfitrioes" ? "ativa" : ""} aria-pressed={secao === "anfitrioes"} onClick={() => setSecao("anfitrioes")}>
          Anfitriões ({anfitrioesDaLista(ctx.d.anfitrioes, ctx.d.porId).length})
        </button>
        <button type="button" className={secao === "nao_identificados" ? "ativa" : ""} aria-pressed={secao === "nao_identificados"} onClick={() => setSecao("nao_identificados")}>
          Anfitriões não identificados
        </button>
      </div>
      {secao === "pontos" ? <PontosContato {...ctx} /> : secao === "anfitrioes" ? <Anfitrioes {...ctx} /> : <NaoIdentificados {...ctx} />}
    </>
  );
}
