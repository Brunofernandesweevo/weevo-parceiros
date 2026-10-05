import { NextResponse, type NextRequest } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarNaLP, lpConfigurada } from "@/lib/cupons-lp";
import { rotuloNaLP } from "@/lib/parceiros";

// Cria no Stripe o cupom pessoal de uma indicação (etapa 1), pela rota de integração da landing page.
// Cupom de 100% e uso único, como o Raí cria à mão. Sem CUPONS_API_TOKEN responde "nao_configurado"
// e o time segue pelo caminho manual (mensagem ao Raí no WhatsApp).
export async function POST(request: NextRequest) {
  const supabase = await criarClienteServidor();
  const { data: autorizado } = await supabase.rpc("eh_autorizado");
  if (!autorizado) return NextResponse.json({ ok: false, motivo: "nao_autorizado" }, { status: 401 });

  const { contato_id } = await request.json().catch(() => ({}));
  if (!contato_id) return NextResponse.json({ ok: false, motivo: "sem_contato" }, { status: 400 });
  if (!lpConfigurada()) return NextResponse.json({ ok: false, motivo: "nao_configurado" });

  const admin = criarClienteAdmin();
  const { data: c } = await admin.from("contatos").select("id, nome, empresa, cupom, cupom_criado_em").eq("id", contato_id).maybeSingle();
  if (!c?.cupom) return NextResponse.json({ ok: false, motivo: "sem_cupom" }, { status: 400 });
  if (c.cupom_criado_em) return NextResponse.json({ ok: true, codigo: c.cupom, ja_criado: true });

  const r = await criarNaLP({ codigo: c.cupom, parceiro: rotuloNaLP("convite_parceiro", c.empresa ? `${c.nome} (${c.empresa})` : c.nome), desconto: 100 });
  if (!r.ok) {
    console.error("cupom", r.erro);
    return NextResponse.json({ ok: false, motivo: r.motivo || "falha_no_outro_sistema" }, { status: 502 });
  }
  await admin.from("contatos").update({ cupom_criado_em: new Date().toISOString() }).eq("id", c.id);
  await admin.from("eventos").insert({
    contato_id: c.id, tipo: "cupom_criado", de: "Não", para: "Sim",
    usuario_email: r.jaExistia ? "automático (já existia no Stripe)" : "automático (Stripe)",
  });
  return NextResponse.json({ ok: true, codigo: c.cupom, ja_existia: !!r.jaExistia });
}
