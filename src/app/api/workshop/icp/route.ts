import { NextResponse, type NextRequest } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { pendentesGancho, pendentesIcp, salvarSugestoes } from "@/lib/workshop-servidor";

// ICP sugerido pela pesquisa da rotina pós-workshop. Só Admin e Operação.
// GET ?limite=30: quem esteve no workshop e ainda não tem sugestão (mais recentes primeiro).
// GET ?faltando=gancho: quem tem ICP com perfil de parceiro e ainda não tem o gancho da mensagem de parceria.
// POST { sugestoes: [{ id, icp_relacao, icp_carteira, icp_ganha_ia, icp_nao_vende_ia, motivos: {...}, perfil, resumo, fontes, gancho, momento }] }.
// Item só com { id, gancho, momento } completa a mensagem de quem já tem ICP.
async function autorizado() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.rpc("ve_tudo");
  return !!data;
}

export async function GET(request: NextRequest) {
  if (!(await autorizado())) return NextResponse.json({ ok: false, motivo: "nao_autorizado" }, { status: 401 });
  const limite = Math.min(Math.max(Number(request.nextUrl.searchParams.get("limite")) || 30, 1), 200);
  try {
    const gancho = request.nextUrl.searchParams.get("faltando") === "gancho";
    return NextResponse.json({ ok: true, pendentes: await (gancho ? pendentesGancho : pendentesIcp)(criarClienteAdmin(), limite) });
  } catch (e) {
    return NextResponse.json({ ok: false, erro: String((e as Error)?.message || e) }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!(await autorizado())) return NextResponse.json({ ok: false, motivo: "nao_autorizado" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { sugestoes?: unknown } | null;
  if (!body || !Array.isArray(body.sugestoes) || body.sugestoes.length > 200) return NextResponse.json({ ok: false, motivo: "sem_sugestoes" }, { status: 400 });
  return NextResponse.json(await salvarSugestoes(criarClienteAdmin(), body.sugestoes as Record<string, unknown>[]));
}
