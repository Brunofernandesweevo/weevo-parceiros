// Carga inicial do banco (item 9 do PRD).
// Uso: npm run seed            (primeira carga)
//      npm run seed -- --forcar (recarrega mesmo com o time já usando; sobrescreve status e ponto!)
// Precisa de .env.local com NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e ADMIN_EMAIL.
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { DEFAULT_TPL1, DEFAULT_TPL2, RESPONSAVEIS_INICIAIS } from "../src/lib/regras";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
if (!url || !chave) throw new Error("Faltam NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local");

const sb = createClient(url, chave, { auth: { persistSession: false } });
const forcar = process.argv.includes("--forcar");

type Linha = Record<string, unknown>;
const vazio = (v: unknown) => v === "" || v === undefined ? null : v;

async function ok<T>(p: PromiseLike<{ data: T; error: unknown }>, oque: string): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(`${oque}: ${JSON.stringify(error)}`);
  return data;
}

async function todos(tabela: string, colunas: string, filtro?: (q: any) => any) {
  const out: Linha[] = [];
  for (let de = 0; ; de += 1000) {
    let q = sb.from(tabela).select(colunas).range(de, de + 999);
    if (filtro) q = filtro(q);
    const lote = (await ok(q, `ler ${tabela}`)) as unknown as Linha[];
    out.push(...lote);
    if (lote.length < 1000) return out;
  }
}

async function main() {
  // 0. trava: se o time já registrou algo, não sobrescreve sem --forcar
  const { count, error } = await sb.from("eventos").select("id", { count: "exact", head: true }).neq("usuario_email", "importacao");
  if (error) throw new Error(`verificar uso: ${JSON.stringify(error)}`);
  if ((count || 0) > 0 && !forcar) {
    throw new Error(`O time já registrou ${count} alterações no sistema. Rodar a carga agora apagaria esse trabalho. Use --forcar só se tiver certeza.`);
  }

  // 1. responsáveis e usuário administrador
  await ok(sb.from("responsaveis").upsert(RESPONSAVEIS_INICIAIS.map((nome) => ({ nome })), { onConflict: "nome", ignoreDuplicates: true }), "responsaveis");
  if (admin) {
    await ok(sb.from("usuarios_autorizados").upsert({ email: admin, nome: "Raí Firmo", admin: true }, { onConflict: "email" }), "admin");
  }

  // 2. contatos
  const dados: Linha[] = JSON.parse(readFileSync("seed/contatos.json", "utf8"));
  const linhas = dados.map((c) => ({
    id: c.id,
    nome: c.nome,
    empresa: c.empresa ?? "",
    telefone: c.telefone ?? "",
    segmento: c.segmento ?? "",
    tipo: c.tipo ?? "",
    nota: vazio(c.nota),
    ponto_contato_original: c.ponto_contato_original ?? "",
    ponto_contato: c.ponto_contato ?? "",
    veio_workshop: !!c.veio_workshop,
    status: c.status || "A contatar",
    status_atualizado_em: vazio(c.status_atualizado_em),
    cupom: vazio(c.cupom),
    origem: c.origem || "planilha",
  }));
  for (let i = 0; i < linhas.length; i += 500) {
    await ok(sb.from("contatos").upsert(linhas.slice(i, i + 500), { onConflict: "id" }), "contatos");
  }
  console.log(`Contatos gravados: ${linhas.length}`);

  // 3. histórico da importação (só cria o que ainda não existe)
  const jaTem = new Set((await todos("eventos", "contato_id", (q) => q.eq("usuario_email", "importacao"))).map((e) => e.contato_id));
  const eventos = linhas
    .filter((c) => c.status_atualizado_em && !jaTem.has(c.id))
    .map((c) => ({ contato_id: c.id, tipo: "status", de: "A contatar", para: c.status, em: c.status_atualizado_em, usuario_email: "importacao" }));
  if (eventos.length) await ok(sb.from("eventos").insert(eventos), "eventos");
  console.log(`Eventos de importação criados: ${eventos.length}`);

  // 4. imagem e mensagem padrão (não sobrescreve a mensagem se o time já editou)
  const png = readFileSync("public/convite-07-10.png");
  await ok(sb.storage.from("convites").upload("convite-07-10.png", png, { contentType: "image/png", upsert: true }), "imagem");
  await ok(
    sb.from("config_mensagem").upsert(
      {
        id: 1, tpl1: DEFAULT_TPL1, tpl2: DEFAULT_TPL2, data_evento: "07/10 (quarta-feira), às 16h",
        local: "Weevo, R. Lafayete Lamartine, 1945, Candelária, Natal/RN", link: "weevoedu.com", imagem_path: "convite-07-10.png",
      },
      { onConflict: "id", ignoreDuplicates: !forcar },
    ),
    "config_mensagem",
  );

  // 5. conferência (item 9.5)
  const banco = await todos("contatos", "tipo, veio_workshop, cupom, status");
  const conta = (f: (c: Linha) => boolean) => banco.filter(f).length;
  const st: Record<string, number> = {};
  banco.forEach((c) => (st[c.status as string] = (st[c.status as string] || 0) + 1));
  const cupons = banco.map((c) => c.cupom).filter(Boolean);
  const esperado: [string, number, number][] = [
    ["contatos", banco.length, 1051],
    ["tipo Parceiro", conta((c) => c.tipo === "Parceiro"), 196],
    ["veio ao workshop", conta((c) => c.veio_workshop === true), 167],
    ["sem cupom", conta((c) => !c.cupom), 8],
    ["cupons repetidos", cupons.length - new Set(cupons).size, 0],
    ["A contatar", st["A contatar"] || 0, 1019],
    ["Sem potencial de parceria", st["Sem potencial de parceria"] || 0, 24],
    ["Mensagem enviada", st["Mensagem enviada"] || 0, 3],
    ["Respondeu", st["Respondeu"] || 0, 3],
    ["Topou", st["Topou"] || 0, 1],
    ["Reunião marcada", st["Reunião marcada"] || 0, 1],
  ];
  let falhou = false;
  console.log("\nConferência da carga:");
  for (const [nome, achado, esp] of esperado) {
    const bate = achado === esp;
    if (!bate) falhou = true;
    console.log(`  ${bate ? "OK  " : "ERRO"} ${nome}: ${achado} (esperado ${esp})`);
  }
  if (falhou) {
    console.error("\nOs números não bateram com o PRD.");
    process.exit(1);
  }
  console.log("\nCarga concluída e conferida.");
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
