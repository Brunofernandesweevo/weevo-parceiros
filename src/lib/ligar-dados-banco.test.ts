// Testa a migração 0024 (ligar dados) num Postgres em memória com todas as migrações (ver banco-teste.ts).
import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { criarContato, novoBanco, statusDe } from "./banco-teste";

let db: PGlite;
const rpc = async <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => (await db.query<{ r: T }>(`select ${sql} as r`, args)).rows[0].r;
const linha = async <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0];
const linhas = async <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows;

beforeEach(async () => {
  db = await novoBanco();
  // Usuário de teste vira Operação com acesso a tudo (o ADMIN de banco-teste já é admin).
  await db.query("insert into public.responsaveis (nome) values ('Igor Freire'), ('Rai Firmo'), ('Walter Danilo') on conflict do nothing");
}, 120_000);

describe("dono do código com 1 clique (confirmar_dono_codigo)", () => {
  it("cadastra Caio como anfitrião, liga o código e não duplica no segundo clique", async () => {
    await criarContato(db, "caio", "Caio Santos", "Foi ao workshop", { telefone: "(84) 99999-1234", tipo: "Parceiro" });
    const motivo = "Repassou o código CONVIDADO_CAIO_TAG: 3 convidados vieram ao workshop.";
    const r1 = await rpc<{ acao_id: number; anfitriao_id: string; criou: boolean }>("public.confirmar_dono_codigo($1, $2, $3, $4)", ["CONVIDADO_CAIO_TAG", "caio", motivo, true]);
    expect(r1).toMatchObject({ anfitriao_id: "caio", criou: true });

    const a = await linha<{ programa: string; situacao: string; motivo_parceria: string; icp_viu_workshop: boolean; quantidade: number }>(
      "select * from public.anfitrioes where contato_id = 'caio'");
    expect(a).toMatchObject({ programa: "parceiro", situacao: "ativo", motivo_parceria: motivo, icp_viu_workshop: true, quantidade: 5 });
    expect(await linha("select situacao, anfitriao_id from public.codigos_externos where codigo = 'convidado_caio_tag'"))
      .toEqual({ situacao: "anfitriao", anfitriao_id: "caio" });
    expect(await statusDe(db, "caio")).toBe("Anfitrião ativo");

    const r2 = await rpc<{ ja_ligado: boolean; criou: boolean }>("public.confirmar_dono_codigo($1, $2, $3, $4)", ["convidado_caio_tag", "caio", motivo, true]);
    expect(r2).toMatchObject({ ja_ligado: true, criou: false });
    expect(await linhas("select 1 from public.anfitrioes")).toHaveLength(1);
    expect(await linhas("select 1 from public.codigos where anfitriao_id = 'caio'")).toHaveLength(5);
  });

  it("Desfazer tira o anfitrião criado, os cupons, os convidados do código e volta a etapa", async () => {
    await criarContato(db, "caio", "Caio Santos", "Foi ao workshop", { tipo: "Parceiro" });
    const r = await rpc<{ acao_id: number }>("public.confirmar_dono_codigo($1, $2, $3, $4)", ["CONVIDADO_CAIO_TAG", "caio", "", false]);
    // O servidor cria os convidados de quem usou o código.
    await db.query("insert into public.convidados (anfitriao_id, nome, cupom_usado, etapa) values ('caio', 'Isabelle Nascimento', 'CONVIDADO_CAIO_TAG', 'Inscrito')");

    await rpc("public.desfazer_acao($1)", [r.acao_id]);
    expect(await linhas("select 1 from public.anfitrioes")).toHaveLength(0);
    expect(await linhas("select 1 from public.codigos")).toHaveLength(0);
    expect(await linhas("select 1 from public.convidados")).toHaveLength(0);
    expect(await linhas("select 1 from public.codigos_externos")).toHaveLength(0);
    expect(await statusDe(db, "caio")).toBe("Foi ao workshop");
    // Desfazer de novo não faz nada.
    expect(await rpc<{ ja_desfeita: boolean }>("public.desfazer_acao($1)", [r.acao_id])).toMatchObject({ ja_desfeita: true });
  });

  it("anfitrião que já existe: só confirma o dono, e o Desfazer não apaga o anfitrião", async () => {
    await criarContato(db, "mat", "Matheus Soares", "Já indicou pessoas", { tipo: "Parceiro" });
    expect(await linhas("select 1 from public.anfitrioes where contato_id = 'mat'")).toHaveLength(1);
    const r = await rpc<{ acao_id: number; criou: boolean }>("public.confirmar_dono_codigo($1, $2, $3, $4)", ["CONVIDADO_MATHEUS_SOARES", "mat", "", false]);
    expect(r.criou).toBe(false);
    await rpc("public.desfazer_acao($1)", [r.acao_id]);
    expect(await linhas("select 1 from public.anfitrioes where contato_id = 'mat'")).toHaveLength(1);
    expect(await linhas("select 1 from public.codigos_externos")).toHaveLength(0);
  });

  it("Cliente vira 'Cliente que indica'; saída do funil e do time são recusados", async () => {
    await criarContato(db, "cli", "Ana Lima", "Foi ao workshop", { tipo: "Cliente" });
    await rpc("public.confirmar_dono_codigo($1, $2, $3, $4)", ["CONVIDADA_ANA_LIMA", "cli", "", false]);
    expect((await linha<{ programa: string }>("select programa from public.anfitrioes where contato_id = 'cli'")).programa).toBe("cliente");

    await criarContato(db, "fal", "Pedro Faltou", "Faltou ao workshop");
    await expect(rpc("public.confirmar_dono_codigo($1, $2, $3, $4)", ["CONVIDADO_PEDRO", "fal", "", false])).rejects.toThrow(/contato_em_saida/);
    expect(await statusDe(db, "fal")).toBe("Faltou ao workshop");

    await criarContato(db, "igor", "Igor Freire", "A contatar");
    await rpc("public.marcar_do_time($1, $2)", ["igor", true]);
    await expect(rpc("public.confirmar_dono_codigo($1, $2, $3, $4)", ["CONVIDADO_IGOR", "igor", "", false])).rejects.toThrow(/contato_do_time/);
  });
});

describe("código ligado a ponto de contato (ligar_codigo_ponto_mover)", () => {
  it("passa só quem está sem ponto ou com o Walter Danilo; Desfazer devolve", async () => {
    await criarContato(db, "a", "Ana", "Foi ao workshop");
    await criarContato(db, "b", "Bia", "Foi ao workshop");
    await criarContato(db, "c", "Caio", "Foi ao workshop");
    await db.query("update public.contatos set ponto_contato = case id when 'a' then 'Sem ponto de contato' when 'b' then 'Walter Danilo' else 'Rai Firmo' end");
    const r = await rpc<{ acao_id: number; movidos: string[] }>("public.ligar_codigo_ponto_mover($1, $2, $3)", ["CONVIDADO_IGOR", "Igor Freire", ["a", "b", "c"]]);
    expect(r.movidos.sort()).toEqual(["a", "b"]);
    expect(await linhas("select id, ponto_contato from public.contatos order by id")).toEqual([
      { id: "a", ponto_contato: "Igor Freire" }, { id: "b", ponto_contato: "Igor Freire" }, { id: "c", ponto_contato: "Rai Firmo" }]);

    await rpc("public.desfazer_acao($1)", [r.acao_id]);
    expect(await linhas("select id, ponto_contato from public.contatos order by id")).toEqual([
      { id: "a", ponto_contato: "Sem ponto de contato" }, { id: "b", ponto_contato: "Walter Danilo" }, { id: "c", ponto_contato: "Rai Firmo" }]);
    expect(await linhas("select 1 from public.codigos_externos")).toHaveLength(0);
  });
});

describe("editar dados", () => {
  it("valida o telefone, grava o que mudou no histórico e desfaz", async () => {
    await criarContato(db, "chico", "Chico", "Foi ao workshop");
    await expect(rpc("public.editar_dados($1, $2, $3, $4, $5, $6)", ["chico", "", "(55) 84991-3457", "", "", ""])).rejects.toThrow(/telefone_invalido/);
    const r = await rpc<{ acao_id: number; mudou: string[] }>("public.editar_dados($1, $2, $3, $4, $5, $6)",
      ["chico", "Francisco Queiroz Neto", "(84) 98836-9032", "Chico@Ecomp.com", "Grupo Ecomp", ""]);
    expect(r.mudou).toEqual(["nome", "telefone", "email", "empresa"]);
    expect(await linhas("select de, para from public.eventos where contato_id = 'chico' and tipo = 'dados' order by id")).toEqual([
      { de: "Nome: Chico", para: "Francisco Queiroz Neto" }, { de: "WhatsApp: sem telefone", para: "(84) 98836-9032" },
      { de: "E-mail: sem e-mail", para: "chico@ecomp.com" }, { de: "Empresa: sem empresa", para: "Grupo Ecomp" }]);

    await rpc("public.desfazer_acao($1)", [r.acao_id]);
    expect(await linha("select nome, telefone, email, empresa from public.contatos where id = 'chico'"))
      .toEqual({ nome: "Chico", telefone: "", email: "", empresa: "" });
  });
});

describe("juntar cadastros duplicados", () => {
  it("quem fica herda dados, histórico e etapa; o outro é arquivado; Desfazer separa de novo", async () => {
    await criarContato(db, "c2", "Francisco Queiroz Neto", "Se inscreveu no workshop", { telefone: "(84) 98836-9032" });
    await criarContato(db, "c1", "Chico", "Foi ao workshop", { tipo: "Cliente" });
    await db.query("update public.contatos set empresa = 'E Comp', email = 'chico@ecomp.com', cupom = 'Convidado_Chico', ponto_contato = 'Sem ponto de contato' where id = 'c1'");
    await db.query("update public.contatos set ponto_contato = 'Igor Freire' where id = 'c2'");
    await db.query("select public._evento('c1', 'copia_convite', null, null)");

    const r = await rpc<{ acao_id: number }>("public.juntar_contatos($1, $2)", ["c2", "c1"]);
    const fica = await linha<Record<string, unknown>>("select nome, telefone, email, empresa, cupom, status, ponto_contato from public.contatos where id = 'c2'");
    expect(fica).toEqual({ nome: "Francisco Queiroz Neto", telefone: "(84) 98836-9032", email: "chico@ecomp.com", empresa: "E Comp",
      cupom: "Convidado_Chico", status: "Foi ao workshop", ponto_contato: "Igor Freire" });
    expect(await linha("select removido_em is not null as arquivado, juntado_a, cupom from public.contatos where id = 'c1'"))
      .toEqual({ arquivado: true, juntado_a: "c2", cupom: null });
    expect(await linhas("select 1 from public.eventos where contato_id = 'c2' and tipo = 'copia_convite'")).toHaveLength(1);
    // Juntar de novo: o outro já está arquivado.
    await expect(rpc("public.juntar_contatos($1, $2)", ["c2", "c1"])).rejects.toThrow(/contato_nao_encontrado/);

    await rpc("public.desfazer_acao($1)", [r.acao_id]);
    expect(await linha("select nome, email, cupom, status from public.contatos where id = 'c2'"))
      .toEqual({ nome: "Francisco Queiroz Neto", email: "", cupom: null, status: "Se inscreveu no workshop" });
    expect(await linha("select removido_em, juntado_a, cupom from public.contatos where id = 'c1'"))
      .toEqual({ removido_em: null, juntado_a: null, cupom: "Convidado_Chico" });
    expect(await linhas("select 1 from public.eventos where contato_id = 'c1' and tipo = 'copia_convite'")).toHaveLength(1);
  });

  it("nunca leva para frente quem está em saída; anfitrião não pode ser o arquivado", async () => {
    await criarContato(db, "f", "Ana Lima", "Não tem interesse");
    await criarContato(db, "s", "Ana Lima", "Foi ao workshop");
    await rpc("public.juntar_contatos($1, $2)", ["f", "s"]);
    expect(await statusDe(db, "f")).toBe("Não tem interesse");

    await criarContato(db, "anf", "Bia Souza", "Já indicou pessoas");
    await criarContato(db, "dup", "Bia Souza", "Foi ao workshop");
    await expect(rpc("public.juntar_contatos($1, $2)", ["dup", "anf"])).rejects.toThrow(/sai_e_anfitriao/);
  });

  it("'Não é duplicado' guarda o par uma vez só", async () => {
    await criarContato(db, "x", "Albert", "Foi ao workshop");
    await criarContato(db, "y", "Albert Vale", "Foi ao workshop");
    await db.query("select public.ignorar_duplicado('y', 'x')");
    await db.query("select public.ignorar_duplicado('x', 'y')");
    expect(await linhas("select a, b from public.duplicados_ignorados")).toEqual([{ a: "x", b: "y" }]);
  });
});

describe("permissões", () => {
  it("quem não é Operação não junta nem marca do time", async () => {
    await criarContato(db, "x", "Albert", "Foi ao workshop");
    await criarContato(db, "y", "Albert Vale", "Foi ao workshop");
    await db.query("insert into public.usuarios_autorizados (email, nome, responsavel) values ('igor@teste.com', 'Igor', 'Igor Freire')");
    await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: "00000000-0000-0000-0000-000000000002", email: "igor@teste.com", role: "authenticated" })]);
    await expect(rpc("public.juntar_contatos($1, $2)", ["x", "y"])).rejects.toThrow();
    await expect(rpc("public.marcar_do_time($1, $2)", ["x", true])).rejects.toThrow();
  });
});
