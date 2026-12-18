import { describe, expect, it } from "vitest";
import { ETAPAS, POP_DA_ETAPA } from "./collab";
import { POP_ETAPAS, POP_HTML, POP_VERSAO } from "./pop-collab";

describe("POP-COL-001 dentro do CRM", () => {
  it("tem as etapas do POP (1 a 8, 5-A e 5-B), com prazo, dono e pronto quando", () => {
    expect(Object.keys(POP_ETAPAS).sort()).toEqual(["1", "2", "3", "4", "5", "5-A", "5-B", "6", "7", "8"]);
    for (const e of Object.values(POP_ETAPAS)) {
      expect(e.nome && e.dono && e.prazo && e.pronto).toBeTruthy();
    }
    expect(POP_VERSAO).toContain("v1.11");
  });

  it("toda coluna do CRM aponta para etapas que existem no POP", () => {
    for (const e of ETAPAS) for (const n of POP_DA_ETAPA[e.id]) expect(POP_ETAPAS[n]).toBeDefined();
    expect(POP_DA_ETAPA.kit).toEqual([5, "5-A", "5-B"]);
  });

  it("não sobrou condição da v1.10 no POP nem nas etapas do card", () => {
    const tudo = POP_HTML + JSON.stringify(POP_ETAPAS) + JSON.stringify(ETAPAS);
    for (const velho of ["Bruno", "20% de desconto", "15 a 25", "Menos de 15", "menos de 15", "workshop padrão", "post de divulgação", "link a incluir</em></p></td><td><p>Parceiro aceitou"]) expect(tudo).not.toContain(velho);
    for (const novo of ["20% de crédito", "20 a 25", "Nada se divulga antes do acordo assinado", "é paga em D+60"]) expect(tudo).toContain(novo);
  });

  it("os links do POP abrem em outra aba e as etapas têm âncora", () => {
    const links = [...POP_HTML.matchAll(/<a href="(https?:[^"]+)"([^>]*)>/g)];
    expect(links.length).toBe(9);
    for (const l of links) expect(l[2]).toContain('target="_blank"');
    for (const n of Object.keys(POP_ETAPAS)) expect(POP_HTML).toContain(`id="etapa-${n}"`);
    expect(POP_ETAPAS[5].comoFazer).toContain("https://weevoedu.com/cupom");
    expect(POP_ETAPAS[2].comoFazer).toContain("gid=108");
  });
});
