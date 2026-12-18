import { describe, expect, it } from "vitest";
import { acharNaObservacao, propostas } from "./collab-observacao";

describe("cupom e landing page escritos na Observação", () => {
  it("acha o cupom e a página do jeito que o time escreve", () => {
    expect(acharNaObservacao("Fechou. cupom CONVIDADO_NTW ativo, página https://www.weevoedu.com/ntw/ no ar")).toMatchObject({ cupom: "CONVIDADO_NTW", lp: "weevoedu.com/ntw" });
    expect(acharNaObservacao("Cupom: convidado_braga")).toMatchObject({ cupom: "CONVIDADO_BRAGA", lp: null });
    expect(acharNaObservacao("mandar o link weevoedu.com/cupom e o weevoedu.com/questionario")).toMatchObject({ cupom: null, lp: null, lps: [] });
    expect(acharNaObservacao("cupom ainda não criado")).toMatchObject({ cupom: null, cupons: [] });
    expect(acharNaObservacao("")).toMatchObject({ cupom: null, lp: null });
  });
  it("com dois valores diferentes não escolhe sozinho", () => {
    expect(acharNaObservacao("cupom CONVIDADO_A, depois trocou para cupom CONVIDADO_B")).toMatchObject({ cupom: null, cupons: ["CONVIDADO_A", "CONVIDADO_B"] });
  });
  it("só preenche campo vazio e explica o resto", () => {
    const base = { empresa: "", lp_url: "" };
    const r = propostas([
      { ...base, id: "1", nome: "Vazio", observacao: "cupom CONVIDADO_X weevoedu.com/x", cupom: "" },
      { ...base, id: "2", nome: "Igual", observacao: "cupom CONVIDADO_Y", cupom: "convidado_y" },
      { ...base, id: "3", nome: "Outro", observacao: "cupom CONVIDADO_Z", cupom: "CONVIDADO_W" },
      { ...base, id: "4", nome: "Nada", observacao: "ligar sexta", cupom: "" },
    ]);
    expect(r.map((p) => [p.nome, p.campo, p.vai, p.motivo])).toEqual([
      ["Vazio", "cupom", "CONVIDADO_X", "campo vazio: vai preencher"],
      ["Vazio", "lp_url", "weevoedu.com/x", "campo vazio: vai preencher"],
      ["Igual", "cupom", null, "já está no campo"],
      ["Outro", "cupom", null, "o campo já tem outro valor: não sobrescreve"],
    ]);
  });
});
