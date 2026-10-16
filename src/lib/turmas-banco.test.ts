// Testa a migração 0021 (turmas e presenças) num Postgres em memória com todas as migrações (ver banco-teste.ts).
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { novoBanco } from "./banco-teste";

let db: PGlite;
beforeEach(async () => { db = await novoBanco(); }, 120_000);

describe("turmas e presenças (migração 0021)", () => {
  it("pré-cadastra 21/10 às 17h e 24/10 às 9h, presenciais e abertas", async () => {
    const { rows } = await db.query<{ data: string; horario: string; modalidade: string; status: string; capacidade: number | null }>(
      "select data::text, horario, modalidade, status, capacidade from public.edicoes order by data");
    expect(rows).toEqual([
      { data: "2026-10-21", horario: "17h", modalidade: "presencial", status: "aberta", capacidade: null },
      { data: "2026-10-24", horario: "9h", modalidade: "presencial", status: "aberta", capacidade: null },
    ]);
  });

  it("o texto do horário acompanha o início", async () => {
    await db.query("insert into public.edicoes (data, inicio) values ('2026-10-28', '17:30')");
    await db.query("update public.edicoes set inicio = '16:00' where data = '2026-10-21'");
    const { rows } = await db.query<{ horario: string }>("select horario from public.edicoes where data in ('2026-10-21', '2026-10-28') order by data");
    expect(rows.map((r) => r.horario)).toEqual(["16h", "17h30"]);
  });

  it("status e modalidade só aceitam os valores combinados; presença não repete", async () => {
    await expect(db.query("update public.edicoes set status = 'adiada'")).rejects.toThrow();
    await expect(db.query("update public.edicoes set modalidade = 'híbrida'")).rejects.toThrow();
    await db.query("insert into public.presencas (chave, data, nome, fonte) values ('2026-10-07|manual|maria', '2026-10-07', 'Maria', 'manual')");
    await expect(db.query("insert into public.presencas (chave, data, fonte) values ('2026-10-07|manual|maria', '2026-10-07', 'manual')")).rejects.toThrow();
    await expect(db.query("insert into public.presencas (chave, data, fonte) values ('x', '2026-10-07', 'questionario')")).rejects.toThrow();
  });
});
