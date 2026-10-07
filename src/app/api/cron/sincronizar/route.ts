import { NextResponse, type NextRequest } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { sincronizarCodigos } from "@/lib/cupons-lp";
import { sincronizarUsos } from "@/lib/leads-weevoedu";
import { tokenValido } from "@/lib/integracao";

// Sincronização a cada 5 minutos, chamada pelo agendador do Supabase (migração 0011), com o mesmo CRON_SECRET da rotina diária.
// Cadastra na landing page os códigos que ficaram pendentes e busca no weevoedu.com quem usou cupom nos últimos 3 dias.
// A rotina diária (/api/cron/diario) continua gerando os códigos do mês e revisando os últimos 60 dias.
export async function GET(req: NextRequest) {
  if (!tokenValido(req, process.env.CRON_SECRET)) return NextResponse.json({ ok: false }, { status: 401 });
  const admin = criarClienteAdmin();
  const lp = await sincronizarCodigos(admin);
  const usos = await sincronizarUsos(admin, 3);
  return NextResponse.json({ ok: true, lp, usos });
}
