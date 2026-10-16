// Testa a migração 0018 (indicados do anfitrião) num Postgres em memória com todas as migrações (ver banco-teste.ts).
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { criarContato, mudarStatus, novoBanco, statusDe } from "./banco-teste";

let db: PGlite;
type Conv = { id: string; anfitriao_id: string; contato_id: string | null; nome: string; etapa: string; codigo: string | null };
const convidados = async (anf: string) =>
  (await db.query<Conv>("select * from public.convidados where anfitriao_id = $1 order by nome", [anf])).rows;
const ligar = (anf: string, ids: string[]) => db.query<{ n: number }>("select public.ligar_indicados($1, $2) as n", [anf, ids]);

beforeEach(async () => {
  db = await novoBanco();
  // Ricardo (parceiro do Raí) chega a "Já indicou pessoas"; Ana e Beto estão na base.
  await criarContato(db, "ricardo", "Ricardo Sousa", "Foi ao workshop", { telefone: "(84) 99418-4707" });
  await mudarStatus(db, "ricardo", "Já indicou pessoas");
  await criarContato(db, "ana", "Ana Lima", "Foi ao workshop", { telefone: "(84) 98888-1111", tipo: "Cliente" });
  await criarContato(db, "beto", "Beto Cruz", "Aceitou o convite", { telefone: "(84) 97777-2222", tipo: "Cliente" });
}, 120_000);

describe("indicados do anfitrião (migração 0018)", () => {
  it("indicados escolhidos na base viram convidados do parceiro, com a etapa que já têm", async () => {
    const r = await ligar("ricardo", ["ana", "beto"]);
    expect(r.rows[0].n).toBe(2);
    const cs = await convidados("ricardo");
    expect(cs.map((c) => [c.contato_id, c.etapa])).toEqual([["ana", "Presente"], ["beto", "Convite enviado"]]);
  });

  it("o ponto de contato ('Indicado por') do indicado não muda", async () => {
    await ligar("ricardo", ["ana"]);
    const { rows } = await db.query<{ ponto_contato: string }>("select ponto_contato from public.contatos where id = 'ana'");
    expect(rows[0].ponto_contato).toBe("Rai Firmo");
  });

  it("ligar de novo não duplica", async () => {
    await ligar("ricardo", ["ana"]);
    const r = await ligar("ricardo", ["ana"]);
    expect(r.rows[0].n).toBe(0);
    expect(await convidados("ricardo")).toHaveLength(1);
  });

  it("quando o indicado vai ao workshop, conta como presente para o parceiro", async () => {
    await ligar("ricardo", ["beto"]);
    await mudarStatus(db, "beto", "Se inscreveu no workshop");
    expect((await convidados("ricardo"))[0].etapa).toBe("Inscrito");
    await mudarStatus(db, "beto", "Foi ao workshop");
    expect((await convidados("ricardo"))[0].etapa).toBe("Presente");
  });

  it("cadastro rápido cria o contato na carteira do mesmo ponto de contato e liga ao parceiro", async () => {
    const { rows } = await db.query<{ id: string }>("select public.indicar_novo('ricardo', 'Carla Nunes', '(84) 96666-3333') as id");
    const { rows: [c] } = await db.query<{ nome: string; ponto_contato: string; origem: string; status: string }>(
      "select nome, ponto_contato, origem, status from public.contatos where id = $1", [rows[0].id]);
    expect(c).toMatchObject({ nome: "Carla Nunes", ponto_contato: "Rai Firmo", origem: "indicacao", status: "A contatar" });
    expect((await convidados("ricardo")).map((v) => v.contato_id)).toEqual([rows[0].id]);
  });

  it("cadastro rápido com WhatsApp que já está na base usa o contato existente", async () => {
    const { rows } = await db.query<{ id: string }>("select public.indicar_novo('ricardo', 'Ana', '+55 84 9 8888-1111') as id");
    expect(rows[0].id).toBe("ana");
    const { rows: n } = await db.query<{ n: number }>("select count(*)::int as n from public.contatos where nome ilike 'ana%'");
    expect(n[0].n).toBe(1);
  });

  it("quem usa o cupom do parceiro vira convidado dele e é ligado ao contato pelo WhatsApp", async () => {
    await db.query(`insert into public.convidados (anfitriao_id, codigo, nome, whatsapp, etapa)
      values ('ricardo', 'Convidados_RicardoSousa_01', 'Beto', '84977772222', 'Inscrito')`);
    const [c] = await convidados("ricardo");
    expect(c).toMatchObject({ contato_id: "beto", codigo: "Convidados_RicardoSousa_01" });
  });

  it("tirar um indicado marcado por engano não apaga e dá para ligar de novo", async () => {
    await ligar("ricardo", ["ana"]);
    const [c] = await convidados("ricardo");
    await db.query("select public.tirar_indicado($1)", [c.id]);
    expect((await convidados("ricardo"))[0].etapa).toBe("Desistiu");
    expect((await ligar("ricardo", ["ana"])).rows[0].n).toBe(1);
    expect((await convidados("ricardo"))[0].etapa).toBe("Presente");
  });

  it("ligar indicados a quem ainda não é anfitrião cria o anfitrião e não volta a etapa de ninguém", async () => {
    await criarContato(db, "dani", "Dani Melo", "Indicado comprou a imersão");
    await ligar("dani", ["ana"]);
    const { rows } = await db.query("select 1 from public.anfitrioes where contato_id = 'dani'");
    expect(rows).toHaveLength(1);
    expect(await statusDe(db, "dani")).toBe("Indicado comprou a imersão");
    expect(await statusDe(db, "ricardo")).toBe("Já indicou pessoas");
  });

  it("o parceiro não pode ser indicado dele mesmo", async () => {
    expect((await ligar("ricardo", ["ricardo"])).rows[0].n).toBe(0);
  });
});
