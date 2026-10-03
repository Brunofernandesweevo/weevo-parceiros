import { NextResponse, type NextRequest } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { so8, tokenValido } from "@/lib/integracao";

// Registra a venda da imersão de um convidado (usado pelo agente de auditoria que confere o CRM Weevo Conversas).
// Authorization: Bearer AUDITORIA_TOKEN
// Corpo: { codigo?, whatsapp?, email?, valor?, data? (AAAA-MM-DD) }. Procura nessa ordem: código, WhatsApp, e-mail.
// A comissão do parceiro é criada sozinha pelo banco quando a regra se aplica.
export async function POST(req: NextRequest) {
  if (!tokenValido(req, process.env.AUDITORIA_TOKEN)) return NextResponse.json({ ok: false }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, string | number | undefined>;
  const admin = criarClienteAdmin();
  const { data: todos } = await admin.from("convidados").select("id, codigo, whatsapp, email, etapa, criado_em").order("criado_em", { ascending: false });
  const lista = todos || [];
  const codigo = String(b.codigo || "").trim().toLowerCase();
  const tel = so8(String(b.whatsapp || ""));
  const email = String(b.email || "").trim().toLowerCase();
  const c =
    (codigo && lista.find((x) => (x.codigo || "").toLowerCase() === codigo)) ||
    (tel.length === 8 && lista.find((x) => so8(x.whatsapp) === tel)) ||
    (email && lista.find((x) => (x.email || "").toLowerCase() === email)) ||
    null;
  if (!c) return NextResponse.json({ ok: false, motivo: "nao_encontrado" }, { status: 404 });

  const data = /^\d{4}-\d{2}-\d{2}$/.test(String(b.data || "")) ? String(b.data) : new Date().toISOString().slice(0, 10);
  const valor = b.valor != null && !Number.isNaN(Number(b.valor)) ? Number(b.valor) : null;
  if (c.etapa !== "Comprou a imersão") {
    const { error } = await admin.from("convidados")
      .update({ etapa: "Comprou a imersão", comprou_em: data, ...(valor != null ? { valor_imersao: valor } : {}) }).eq("id", c.id);
    if (error) return NextResponse.json({ ok: false, erro: error.message }, { status: 500 });
  }
  const { data: com } = await admin.from("comissoes").select("valor, status").eq("convidado_id", c.id).maybeSingle();
  return NextResponse.json({ ok: true, convidado_id: c.id, ja_estava: c.etapa === "Comprou a imersão", comissao: com || null });
}
