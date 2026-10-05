// Cria no weevoedu.com (Stripe) os cupons que ainda não foram marcados como criados, em ordem de prioridade.
// Usa a rota de integração da landing page (só cria): 100% de desconto, 1 uso, parceiro = nome do contato.
// Se o Godoy já criou o código à mão, a landing page responde "já existe" e o roteiro só marca como criado.
//
// Uso (precisa de CUPONS_API_TOKEN, NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local):
//   npm run cupons                      só mostra o que faria (não cria nada)
//   npm run cupons -- --urgentes --executar   cria só quem já recebeu o cupom (etapa "Demonstrou interesse" em diante)
//   npm run cupons -- --executar        cria todos os pendentes
import { createClient } from "@supabase/supabase-js";
import { ETAPAS_INTERESSE } from "../src/lib/regras";
import { criarNaLP, lpConfigurada } from "../src/lib/cupons-lp";
import { rotuloNaLP } from "../src/lib/parceiros";

const executar = process.argv.includes("--executar");
const soUrgentes = process.argv.includes("--urgentes");
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

type C = { id: string; nome: string; cupom: string; status: string };
const prioridade = (st: string) =>
  ETAPAS_INTERESSE.includes(st) ? 1 : st === "Primeira mensagem enviada" ? 2 : st === "A contatar" ? 3 : 4;

async function pendentes() {
  const lista: C[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb.from("contatos").select("id, nome, cupom, status")
      .not("cupom", "is", null).is("removido_em", null).is("cupom_criado_em", null).order("id").range(de, de + 999);
    if (error) throw error;
    lista.push(...(data as C[]));
    if (data.length < 1000) break;
  }
  return lista
    .filter((c) => !soUrgentes || prioridade(c.status) === 1)
    .sort((a, b) => prioridade(a.status) - prioridade(b.status) || a.nome.localeCompare(b.nome, "pt"));
}

async function criar(c: C): Promise<"criado" | "ja_existia" | string> {
  const r = await criarNaLP({ codigo: c.cupom, parceiro: rotuloNaLP("convite_parceiro", c.nome), desconto: 100 });
  if (r.motivo === "senha_invalida") throw new Error("A landing page recusou a senha (CUPONS_API_TOKEN). Nada mais foi tentado.");
  if (r.motivo === "lp_sem_senha") throw new Error("A landing page ainda não tem a senha de integração configurada (COUPON_CREATE_API_TOKEN no Railway).");
  if (r.ok) return r.jaExistia ? "ja_existia" : "criado";
  return r.erro || "erro";
}

async function main() {
  const lista = await pendentes();
  const cont = [1, 2, 3, 4].map((p) => lista.filter((c) => prioridade(c.status) === p).length);
  console.log(`Pendentes: ${lista.length} (urgentes ${cont[0]}, alta ${cont[1]}, normal ${cont[2]}, baixa ${cont[3]})`);
  if (!executar) {
    console.log("Simulação: nada foi criado. Rode com --executar para criar.");
    lista.slice(0, 10).forEach((c) => console.log(`  ${c.cupom}  (${c.nome}, ${c.status})`));
    return;
  }
  if (!lpConfigurada()) throw new Error("Falta CUPONS_API_TOKEN no .env.local.");

  let ok = 0, existia = 0;
  const falhas: string[] = [];
  for (const [i, c] of lista.entries()) {
    const res = await criar(c);
    if (res === "criado" || res === "ja_existia") {
      res === "criado" ? ok++ : existia++;
      await sb.from("contatos").update({ cupom_criado_em: new Date().toISOString() }).eq("id", c.id);
      await sb.from("eventos").insert({
        contato_id: c.id, tipo: "cupom_criado", de: "Não", para: "Sim",
        usuario_email: res === "criado" ? "automático (Stripe, em lote)" : "automático (já existia no Stripe)",
      });
    } else falhas.push(`${c.cupom} (${c.nome}): ${res}`);
    if ((i + 1) % 25 === 0 || i === lista.length - 1) console.log(`${i + 1}/${lista.length} · criados ${ok} · já existiam ${existia} · falhas ${falhas.length}`);
  }
  if (falhas.length) console.log("\nFalhas:\n" + falhas.join("\n"));
  console.log(`\nFim: ${ok} criados, ${existia} já existiam, ${falhas.length} falhas.`);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
