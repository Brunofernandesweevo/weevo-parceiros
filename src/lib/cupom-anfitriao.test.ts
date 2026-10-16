// Testa a migração 0020 (cupom único do anfitrião) num Postgres em memória com todas as migrações (ver banco-teste.ts).
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { criarContato, mudarStatus, novoBanco } from "./banco-teste";
import { origemDoCodigo } from "./usos-cupom";

let db: PGlite;
const criar = (anf: string, codigo: string | null = null, desconto = 100, max: number | null = null) =>
  db.query<{ codigo: string; desconto: number; max_usos: number | null }>("select * from public.criar_cupom_anfitriao($1, $2, $3, $4)", [anf, codigo, desconto, max]);

beforeEach(async () => {
  db = await novoBanco();
  await criarContato(db, "nelson", "Nelson Pedroza Magalhães Alves Viana", "Foi ao workshop");
  await mudarStatus(db, "nelson", "Já indicou pessoas");
}, 120_000);

describe("cupom único do anfitrião (migração 0020)", () => {
  it("sem código escolhido: Convidados_ + primeiro nome e primeiro sobrenome, sem limite de usos", async () => {
    const { rows: [c] } = await criar("nelson");
    expect(c).toMatchObject({ codigo: "Convidados_Nelson_Pedroza", desconto: 100, max_usos: null });
  });

  it("pedir de novo devolve o mesmo cupom (não cria outro)", async () => {
    await criar("nelson", "Convidados_Nelson");
    const { rows: [c] } = await criar("nelson", "Outro_Codigo");
    expect(c.codigo).toBe("Convidados_Nelson");
    const { rows } = await db.query("select 1 from public.cupons_anfitriao");
    expect(rows).toHaveLength(1);
  });

  it("não repete código de outro cupom do sistema", async () => {
    await db.query("insert into public.contatos (id, nome, cupom) values ('x', 'X', 'Convidados_Nelson_Pedroza')");
    await expect(criar("nelson", "convidados_nelson_pedroza")).rejects.toThrow(/codigo_em_uso/);
    const { rows: [c] } = await criar("nelson");
    expect(c.codigo).toBe("Convidados_Nelson_Pedroza_2");
  });

  it("só para anfitrião cadastrado, com desconto e limite válidos", async () => {
    await expect(criar("nao-existe")).rejects.toThrow(/anfitriao_nao_encontrado/);
    await expect(criar("nelson", null, 0)).rejects.toThrow(/desconto_invalido/);
    await expect(criar("nelson", "Tem Espaco")).rejects.toThrow(/codigo_invalido/);
  });

  it("o cupom conta como do anfitrião (não aparece em Anfitriões não identificados)", () => {
    const origem = origemDoCodigo([], [], [], (id) => (id === "nelson" ? "Nelson Pedroza" : id), [],
      [{ codigo: "Convidados_Nelson_Pedroza", anfitriao_id: "nelson", desconto: 100, max_usos: null, stripe_criado_em: null, stripe_erro: null, criado_em: "" }]);
    expect(origem("CONVIDADOS_NELSON_PEDROZA")).toMatchObject({ tipo: "pacote", quem: "Nelson Pedroza" });
  });
});
