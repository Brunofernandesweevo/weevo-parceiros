"use client";

import { useState } from "react";
import type { Ctx } from "./Crm";
import Anfitrioes from "./Anfitrioes";
import PontosContato from "./PontosContato";

// Aba Parceiros: duas seções. Pontos de contato (o time, que convida a própria carteira) e
// anfitriões (parceiros cadastrados, que dão códigos aos clientes deles).
export default function Parceiros(ctx: Ctx) {
  const [secao, setSecao] = useState<"pontos" | "anfitrioes">("pontos");
  return (
    <>
      <div className="secoes" role="group" aria-label="Seção da aba Parceiros">
        <button type="button" className={secao === "pontos" ? "ativa" : ""} aria-pressed={secao === "pontos"} onClick={() => setSecao("pontos")}>
          Pontos de contato
        </button>
        <button type="button" className={secao === "anfitrioes" ? "ativa" : ""} aria-pressed={secao === "anfitrioes"} onClick={() => setSecao("anfitrioes")}>
          Anfitriões ({ctx.d.anfitrioes.length})
        </button>
      </div>
      {secao === "pontos" ? <PontosContato {...ctx} /> : <Anfitrioes {...ctx} />}
    </>
  );
}
