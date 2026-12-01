import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { CHAVE_CALENDARIO, estadoValido, htmlComPonte, ponteCalendario } from "./calendario-sync";

// Roda a ponte num "navegador" de mentira: localStorage, fetch e eventos.
function rodar(estado: unknown, salvar: boolean, guardadoAntes?: string) {
  vi.useFakeTimers();
  class Storage {
    dados = new Map<string, string>();
    getItem(k: string) { return this.dados.has(k) ? this.dados.get(k)! : null; }
    setItem(k: string, v: string) { this.dados.set(k, String(v)); }
  }
  const localStorage = new Storage();
  if (guardadoAntes) localStorage.setItem(CHAVE_CALENDARIO, guardadoAntes);
  const enviados: string[] = [];
  const fetch = vi.fn((_url: string, op: { body: string }) => { enviados.push(op.body); return Promise.resolve({ ok: true, status: 200 }); });
  const ctx = { Storage, localStorage, fetch, window: { addEventListener: () => {} }, document: { body: null }, setTimeout, clearTimeout };
  const codigo = ponteCalendario(estado, salvar).replace(/^<script>/, "").replace(/<\/script>$/, "");
  vm.runInNewContext(codigo, ctx);
  return { localStorage, enviados, fetch };
}

const estado = { mig: 5, ws: [{ id: "contador", nome: "Workshop para Contadores" }] };

describe("calendário salvo no sistema", () => {
  it("põe o calendário do sistema no navegador antes de abrir e não reenvia à toa", () => {
    const { localStorage, enviados } = rodar(estado, true, JSON.stringify({ ws: [{ id: "velho", nome: "Velho" }] }));
    expect(JSON.parse(localStorage.getItem(CHAVE_CALENDARIO)!)).toEqual(estado);
    vi.advanceTimersByTime(2000);
    expect(enviados).toEqual([]);
    vi.useRealTimers();
  });

  it("manda para o sistema cada vez que o calendário salva (agrupando cliques seguidos)", () => {
    const { localStorage, enviados } = rodar(estado, true);
    localStorage.setItem(CHAVE_CALENDARIO, JSON.stringify({ ...estado, sel: "a" }));
    localStorage.setItem(CHAVE_CALENDARIO, JSON.stringify({ ...estado, sel: "b" }));
    localStorage.setItem("outra-chave", "x");
    vi.advanceTimersByTime(1000);
    expect(enviados.map((e) => JSON.parse(e).sel)).toEqual(["b"]);
    vi.useRealTimers();
  });

  it("sistema vazio: sobe o calendário que já estava neste navegador", () => {
    const antigo = JSON.stringify({ mig: 5, ws: [{ id: "advogado", nome: "Workshop para Advogados" }] });
    const { enviados } = rodar(null, true, antigo);
    vi.advanceTimersByTime(1000);
    expect(enviados).toEqual([antigo]);
    vi.useRealTimers();
  });

  it("no teste local (sem login) não grava nada no sistema", () => {
    const { localStorage, enviados } = rodar(null, false, JSON.stringify(estado));
    localStorage.setItem(CHAVE_CALENDARIO, JSON.stringify(estado));
    vi.advanceTimersByTime(2000);
    expect(enviados).toEqual([]);
    vi.useRealTimers();
  });

  it("texto do calendário não consegue fechar o <script> da ponte", () => {
    const html = htmlComPonte("<html><head></head><body></body></html>", { ws: [{ id: "x", nome: "</script><script>alert(1)</script>" }] }, true);
    expect(html.match(/<\/script>/g)?.length).toBe(1);
    expect(html.indexOf("<script>")).toBeLessThan(html.indexOf("</head>"));
  });

  it("só aceita o formato do calendário", () => {
    expect(estadoValido(estado)).toBe(true);
    expect(estadoValido({ ws: [] })).toBe(false);
    expect(estadoValido({ ws: [{ id: 1 }] })).toBe(false);
    expect(estadoValido("x")).toBe(false);
  });
});
