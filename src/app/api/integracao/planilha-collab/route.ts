import { NextResponse, type NextRequest } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { tokenValido } from "@/lib/integracao";
import { receberPlanilha, type EnvioPlanilha } from "@/lib/collab-planilha";

// Chamado pelo script da planilha "Controle de Parceiros Weevo" (docs/collab-planilha-script.gs).
// Authorization: Bearer COLLAB_PLANILHA_TOKEN
// Corpo: { linhas: [...Registro de abordagens], mensagens: [...Mensagens padrão], perfis: [...Base de perfis] }
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  if (!tokenValido(req, process.env.COLLAB_PLANILHA_TOKEN)) return NextResponse.json({ ok: false, erro: "token" }, { status: 401 });
  const envio = (await req.json().catch(() => null)) as EnvioPlanilha | null;
  if (!envio) return NextResponse.json({ ok: false, erro: "corpo" }, { status: 400 });
  try {
    const res = await receberPlanilha(criarClienteAdmin(), envio);
    return NextResponse.json({ ok: res.erros.length === 0, ...res });
  } catch (e) {
    return NextResponse.json({ ok: false, erro: (e as Error).message }, { status: 500 });
  }
}
