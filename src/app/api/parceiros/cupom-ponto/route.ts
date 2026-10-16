import { NextResponse, type NextRequest } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";

// Marca (ou desmarca) cupons do ponto de contato como criados no weevoedu.com, quando alguém do time
// cria à mão na página weevoedu.com/cupom (enquanto a criação automática não estiver ligada). Admin e Operação.
// Corpo: { codigos: string[], criado: boolean, tipo?: "ponto" | "anfitriao" } (anfitriao = cupom único do anfitrião, migração 0020)
export async function POST(req: NextRequest) {
  const supabase = await criarClienteServidor();
  const { data: operacao } = await supabase.rpc("eh_operacao");
  if (!operacao) return NextResponse.json({ ok: false, motivo: "nao_autorizado" }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { codigos?: unknown; criado?: unknown; tipo?: unknown };
  const codigos = Array.isArray(b.codigos) ? b.codigos.filter((c): c is string => typeof c === "string" && /^[A-Za-z0-9_-]{3,40}$/.test(c)).slice(0, 50) : [];
  if (!codigos.length) return NextResponse.json({ ok: false, motivo: "sem_codigo" }, { status: 400 });
  const { error } = await criarClienteAdmin().from(b.tipo === "anfitriao" ? "cupons_anfitriao" : "cupons_ponto")
    .update({ stripe_criado_em: b.criado === false ? null : new Date().toISOString(), stripe_erro: null })
    .in("codigo", codigos);
  if (error) return NextResponse.json({ ok: false, motivo: "erro" }, { status: 500 });
  return NextResponse.json({ ok: true, marcados: codigos.length });
}
