import { NextResponse, type NextRequest } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { importarParticipantes } from "@/lib/workshop-servidor";

// Rotina pós-workshop (tarefa agendada no Cowork, no Chrome do Bruno já logado no CRM): manda quem esteve em cada turma.
// Body: { pessoas: [{ nome, whatsapp, email, empresa, cargo, turma, presenca, dia_presenca, whatsapp_questionario, situacao }],
//         acessos: [{ dia, nome, whatsapp, email }] }. Só Admin e Operação.
// acessos = todos os dias da aba "Acessos ao workshop" (viram presenças). Cria quem teve presença confirmada e não está
// no CRM, avança etapas sem nunca voltar e completa dados que faltam. Repetir não duplica.
export async function POST(request: NextRequest) {
  const supabase = await criarClienteServidor();
  const { data: veTudo } = await supabase.rpc("ve_tudo");
  if (!veTudo) return NextResponse.json({ ok: false, motivo: "nao_autorizado" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { pessoas?: unknown; acessos?: unknown } | null;
  if (!body || !Array.isArray(body.pessoas)) return NextResponse.json({ ok: false, motivo: "sem_pessoas" }, { status: 400 });
  const acessos = Array.isArray(body.acessos) ? body.acessos : [];
  if (body.pessoas.length > 3000 || acessos.length > 10000) return NextResponse.json({ ok: false, motivo: "lista_grande" }, { status: 413 });
  try {
    return NextResponse.json(await importarParticipantes(criarClienteAdmin(), body.pessoas, acessos));
  } catch (e) {
    return NextResponse.json({ ok: false, motivo: "falha_ao_gravar", erro: String((e as Error)?.message || e) }, { status: 500 });
  }
}
