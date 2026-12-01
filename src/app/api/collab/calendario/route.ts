import { NextResponse } from "next/server";
import { LIMITE_BYTES, estadoValido } from "@/lib/calendario-sync";
import { criarClienteServidor } from "@/lib/supabase/server";

// Grava o Calendário de Workshops no sistema (collab_ajustes, chave "calendario"), com o login de quem editou.
// As regras do banco (RLS) só deixam Admin e Operação gravar. Chamado pela ponte em src/lib/calendario-sync.ts.
export async function PUT(req: Request) {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.email) return NextResponse.json({ ok: false, erro: "login" }, { status: 401 });
  const texto = await req.text();
  if (texto.length > LIMITE_BYTES) return NextResponse.json({ ok: false, erro: "grande demais" }, { status: 413 });
  let valor: unknown;
  try { valor = JSON.parse(texto); } catch { return NextResponse.json({ ok: false, erro: "json" }, { status: 400 }); }
  if (!estadoValido(valor)) return NextResponse.json({ ok: false, erro: "formato" }, { status: 400 });
  const { error } = await supabase.from("collab_ajustes").upsert({ chave: "calendario", valor }, { onConflict: "chave" });
  if (error) return NextResponse.json({ ok: false, erro: error.message }, { status: /row-level|permission/i.test(error.message) ? 403 : 500 });
  return NextResponse.json({ ok: true });
}
