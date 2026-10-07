import { NextResponse, type NextRequest } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { leadsDoCSV } from "@/lib/usos-cupom";
import { registrarLeads } from "@/lib/usos-cupom-servidor";

// Importa o CSV de leads do admin/dash do weevoedu.com (coluna "cupom") e registra quem usou cada código.
// Reserva da busca automática (src/lib/leads-weevoedu.ts). Só Admin e Operação. Pode importar o mesmo arquivo de novo: não duplica.
export async function POST(request: NextRequest) {
  const supabase = await criarClienteServidor();
  const { data: veTudo } = await supabase.rpc("ve_tudo");
  if (!veTudo) return NextResponse.json({ ok: false, motivo: "nao_autorizado" }, { status: 401 });

  const texto = await request.text().catch(() => "");
  if (texto.length > 5_000_000) return NextResponse.json({ ok: false, motivo: "arquivo_grande" }, { status: 413 });
  const { leads, erro } = leadsDoCSV(texto);
  if (erro) return NextResponse.json({ ok: false, motivo: erro }, { status: 400 });

  const r = await registrarLeads(criarClienteAdmin(), leads, "importacao", "automático (importação de leads)");
  if (!r.ok) return NextResponse.json({ ok: false, motivo: "falha_ao_gravar", erro: r.erro }, { status: 500 });
  return NextResponse.json(r);
}
