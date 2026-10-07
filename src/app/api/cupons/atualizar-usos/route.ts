import { NextResponse } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { sincronizarUsos } from "@/lib/leads-weevoedu";

// Busca agora no weevoedu.com quem usou cada cupom (a rotina diária faz o mesmo às 7h). Só Admin e Operação.
export async function POST() {
  const supabase = await criarClienteServidor();
  const { data: veTudo } = await supabase.rpc("ve_tudo");
  if (!veTudo) return NextResponse.json({ ok: false, motivo: "nao_autorizado" }, { status: 401 });
  const r = await sincronizarUsos(criarClienteAdmin());
  return NextResponse.json(r, { status: r.ok || r.motivo ? 200 : 502 });
}
