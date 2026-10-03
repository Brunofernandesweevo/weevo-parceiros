import { NextResponse } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { sincronizarCodigos } from "@/lib/cupons-lp";

// Botão "Enviar códigos para a landing page" (Admin e Operação).
export async function POST() {
  const supabase = await criarClienteServidor();
  const { data: operacao } = await supabase.rpc("eh_operacao");
  if (!operacao) return NextResponse.json({ ok: false, motivo: "nao_autorizado" }, { status: 401 });
  return NextResponse.json(await sincronizarCodigos(criarClienteAdmin()));
}
