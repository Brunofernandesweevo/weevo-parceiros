import { NextResponse, type NextRequest } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { ligarUsosAoAnfitriao } from "@/lib/usos-cupom-servidor";

// Botão "Criar cupom" do card "Interessado em parceria" no Funil (migração 0025).
// Body: { contato_id, codigo, desconto, max_usos }. A função do banco confere se é Admin ou Operação e cria o cupom no
// nome do contato (ou devolve o que já existe). Se o código já tinha sido usado no weevoedu.com (estava em
// "Anfitriões não identificados"), quem usou vira indicado do dono na hora e ele passa a parceiro ativo.
export async function POST(request: NextRequest) {
  const supabase = await criarClienteServidor();
  const b = (await request.json().catch(() => null)) as { contato_id?: string; codigo?: string; desconto?: number; max_usos?: number | null } | null;
  if (!b?.contato_id) return NextResponse.json({ ok: false, erro: "contato_nao_encontrado" }, { status: 400 });
  const { data, error } = await supabase.rpc("criar_cupom_interessado", {
    p_contato: b.contato_id, p_codigo: b.codigo || null, p_desconto: b.desconto ?? 100, p_max_usos: b.max_usos ?? null,
  });
  if (error) return NextResponse.json({ ok: false, erro: error.message }, { status: /so_operacao|permission/i.test(error.message) ? 401 : 400 });
  const cupom = data as { codigo: string };
  const { convidados, erros } = await ligarUsosAoAnfitriao(criarClienteAdmin(), cupom.codigo);
  return NextResponse.json({ ok: true, cupom, convidados, erros });
}
