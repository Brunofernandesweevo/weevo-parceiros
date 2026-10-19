import { NextResponse, type NextRequest } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { ligarUsosAoAnfitriao } from "@/lib/usos-cupom-servidor";

// Botão "Cadastrar [Nome] como anfitrião" / "Confirmar dono" (Anfitriões não identificados, Convites e Funil).
// Body: { codigo, contato_id, motivo ("Por que é parceiro"), viu ("Já viu o workshop") }.
// A função do banco confere se é Admin ou Operação, cadastra (ou confirma) o anfitrião e liga o código; depois, quem
// usou o código vira convidado dele. Clicar duas vezes não cria nada a mais.
export async function POST(request: NextRequest) {
  const supabase = await criarClienteServidor();
  const b = (await request.json().catch(() => null)) as { codigo?: string; contato_id?: string; motivo?: string; viu?: boolean } | null;
  if (!b?.codigo || !b.contato_id) return NextResponse.json({ ok: false, erro: "sem_codigo" }, { status: 400 });
  const { data, error } = await supabase.rpc("confirmar_dono_codigo", { p_codigo: b.codigo, p_contato: b.contato_id, p_motivo: b.motivo || "", p_viu: !!b.viu });
  if (error) return NextResponse.json({ ok: false, erro: error.message }, { status: /so_operacao|permission/i.test(error.message) ? 401 : 400 });
  const r = data as { acao_id: number | null; anfitriao_id: string; criou: boolean; ja_ligado: boolean };
  const { convidados, erros } = await ligarUsosAoAnfitriao(criarClienteAdmin(), b.codigo);
  return NextResponse.json({ ok: true, ...r, convidados, erros });
}
