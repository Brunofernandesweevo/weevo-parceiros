import { NextResponse, type NextRequest } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarNaLP, lpConfigurada } from "@/lib/cupons-lp";
import { rotuloNaLP } from "@/lib/parceiros";

// Cria na landing page uma Cortesia Weevo que a própria pessoa (ou Admin/Operação) cadastrou.
export async function POST(request: NextRequest) {
  const supabase = await criarClienteServidor();
  const { data: autorizado } = await supabase.rpc("eh_autorizado");
  if (!autorizado) return NextResponse.json({ ok: false, motivo: "nao_autorizado" }, { status: 401 });
  const { codigo } = await request.json().catch(() => ({}));
  // A leitura pelo cliente do usuário respeita a carteira: só acha se ele pode ver.
  const { data: c } = await supabase.from("cupons_avulsos").select("codigo, nome, empresa, tipo_desconto, valor, max_usos, expira_em, stripe_criado_em").eq("codigo", String(codigo || "")).maybeSingle();
  if (!c) return NextResponse.json({ ok: false, motivo: "nao_encontrado" }, { status: 404 });
  if (c.stripe_criado_em) return NextResponse.json({ ok: true, ja_criado: true });
  if (!lpConfigurada()) return NextResponse.json({ ok: false, motivo: "nao_configurado" });

  const r = await criarNaLP({
    codigo: c.codigo, parceiro: rotuloNaLP("cortesia", c.empresa ? `${c.nome} (${c.empresa})` : c.nome), desconto: Number(c.valor),
    tipo: c.tipo_desconto, maxUsos: c.max_usos, expiraEm: c.expira_em ? new Date(c.expira_em).toISOString().replace(".000Z", "+00:00") : null,
  });
  const admin = criarClienteAdmin();
  if (!r.ok) {
    await admin.from("cupons_avulsos").update({ stripe_erro: r.erro?.slice(0, 200) ?? "erro" }).eq("codigo", c.codigo);
    return NextResponse.json({ ok: false, motivo: r.motivo || "falha_no_outro_sistema" }, { status: 502 });
  }
  await admin.from("cupons_avulsos").update({ stripe_criado_em: new Date().toISOString(), stripe_id: r.stripeId ?? null, stripe_erro: null }).eq("codigo", c.codigo);
  return NextResponse.json({ ok: true, ja_existia: !!r.jaExistia });
}
