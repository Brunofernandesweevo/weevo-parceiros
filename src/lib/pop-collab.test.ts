import { describe, expect, it } from "vitest";
import { ETAPAS, POP_DA_ETAPA } from "./collab";
import { POP_ETAPAS, POP_HTML, POP_VERSAO } from "./pop-collab";

describe("POP-COL-001 dentro do CRM", () => {
  it("tem as 8 etapas do POP, com prazo, dono e pronto quando", () => {
    expect(Object.keys(POP_ETAPAS).map(Number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const e of Object.values(POP_ETAPAS)) {
      expect(e.nome && e.dono && e.prazo && e.pronto).toBeTruthy();
    }
    expect(POP_VERSAO).toContain("v1.10");
  });

  it("toda coluna do CRM aponta para etapas que existem no POP", () => {
    for (const e of ETAPAS) for (const n of POP_DA_ETAPA[e.id]) expect(POP_ETAPAS[n]).toBeDefined();
    expect(POP_DA_ETAPA.kit).toEqual([5]);
  });

  it("os links do POP abrem em outra aba e as etapas têm âncora", () => {
    const links = [...POP_HTML.matchAll(/<a href="(https?:[^"]+)"([^>]*)>/g)];
    expect(links.length).toBe(8);
    for (const l of links) expect(l[2]).toContain('target="_blank"');
    for (let n = 1; n <= 8; n++) expect(POP_HTML).toContain(`id="etapa-${n}"`);
    expect(POP_ETAPAS[5].comoFazer).toContain("https://weevoedu.com/cupom");
    expect(POP_ETAPAS[2].comoFazer).toContain("gid=108");
  });
});
