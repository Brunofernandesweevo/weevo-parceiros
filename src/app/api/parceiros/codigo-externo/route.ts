import { NextResponse, type NextRequest } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { ligarUsosAoAnfitriao } from "@/lib/usos-cupom-servidor";

// Aba Parceiros > Anfitriões não identificados. Body: { codigo, anfitriao_id (null = "não é anfitrião"), motivo }.
// Grava a decisão pela função do banco (que confere se é Admin ou Operação) e, se ligou a um anfitrião,
// transforma em convidados dele todo mundo que já usou o código. Repetir não duplica.
export async function POST(request: NextRequest) {
  const supabase = await criarClienteServidor();
  const b = (await request.json().catch(() => null)) as { codigo?: string; anfitriao_id?: string | null; motivo?: string } | null;
  if (!b?.codigo) return NextResponse.json({ ok: false, motivo: "sem_codigo" }, { status: 400 });
  const { error } = await supabase.rpc("resolver_codigo_externo", { p_codigo: b.codigo, p_anfitriao: b.anfitriao_id || null, p_motivo: b.motivo || "" });
  if (error) return NextResponse.json({ ok: false, erro: error.message }, { status: /so_operacao|permission/i.test(error.message) ? 401 : 400 });
  if (!b.anfitriao_id) return NextResponse.json({ ok: true, convidados: 0 });

  const { convidados, erros } = await ligarUsosAoAnfitriao(criarClienteAdmin(), b.codigo);
  return NextResponse.json({ ok: erros.length === 0, convidados, erros });
}
