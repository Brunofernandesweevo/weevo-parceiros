import { NextResponse, type NextRequest } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { sincronizarCodigos } from "@/lib/cupons-lp";
import { sincronizarUsos } from "@/lib/leads-weevoedu";
import { tokenValido } from "@/lib/integracao";

// Rotina diária (Vercel Cron, ver vercel.json): garante os códigos do mês de todo parceiro ativo
// (no 1º dia do mês os novos aparecem e os livres do mês anterior expiram) e envia para a landing page.
// Também busca no weevoedu.com quem usou cada cupom (convites usados por parceiro).
export async function GET(req: NextRequest) {
  if (!tokenValido(req, process.env.CRON_SECRET)) return NextResponse.json({ ok: false }, { status: 401 });
  const admin = criarClienteAdmin();
  const { data: parceiros, error } = await admin.rpc("gerar_codigos_do_mes");
  if (error) return NextResponse.json({ ok: false, erro: error.message }, { status: 500 });
  const lp = await sincronizarCodigos(admin);
  const usos = await sincronizarUsos(admin);
  return NextResponse.json({ ok: true, parceiros, lp, usos });
}
