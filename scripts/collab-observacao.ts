// Passa para os campos Cupom e Landing page o que o time escreveu na Observação dos cards do Workshop em Collab.
// Só preenche campo vazio e não mexe na Observação.
// Uso (precisa de NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local):
//   npx tsx --env-file=.env.local scripts/collab-observacao.ts            só mostra a lista (não grava nada)
//   npx tsx --env-file=.env.local scripts/collab-observacao.ts --gravar   grava o que a lista marcou com "vai preencher"
import { createClient } from "@supabase/supabase-js";
import { propostas, type Linha } from "../src/lib/collab-observacao";

const gravar = process.argv.includes("--gravar");
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

async function main() {
  const { data, error } = await sb.from("collab_parceiros").select("id, nome, empresa, observacao, cupom, lp_url").order("nome");
  if (error) throw error;
  const lista = propostas(data as Linha[]);
  const rotulo = { cupom: "Cupom", lp_url: "Landing page" };
  console.log(`${data.length} cards lidos. ${lista.length} achados na Observação:\n`);
  for (const p of lista) console.log(`- ${p.nome} | ${rotulo[p.campo]}: ${p.achado.join(" / ")} | hoje: ${p.atual || "(vazio)"} | ${p.motivo}`);
  const vai = lista.filter((p) => p.vai);
  console.log(`\nVai preencher ${vai.length} campos.`);
  if (!gravar) { console.log("Nada foi gravado. Para gravar, rode de novo com --gravar."); return; }
  for (const p of vai) {
    // Confere de novo que o campo segue vazio na hora de gravar (alguém pode ter preenchido no meio).
    const { data: r, error: e } = await sb.from("collab_parceiros").update({ [p.campo]: p.vai }).eq("id", p.id).eq(p.campo, "").select("id");
    console.log(`${e ? "ERRO " + e.message : r?.length ? "gravado" : "pulado (já preenchido)"}: ${p.nome} | ${rotulo[p.campo]} = ${p.vai}`);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
