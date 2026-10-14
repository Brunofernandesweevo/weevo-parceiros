import { NextResponse, type NextRequest } from "next/server";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { escaparLike, registrarConvidadoExterno } from "@/lib/usos-cupom-servidor";
import { dataDaTurma } from "@/lib/usos-cupom";
import { dataDaTurmaWorkshop } from "@/lib/workshop";
import { hojeSP } from "@/lib/parceiros";

// Aba Parceiros > Anfitriões não identificados. Body: { codigo, anfitriao_id (null = "não é anfitrião"), motivo }.
// Grava a decisão pela função do banco (que confere se é Admin ou Operação) e, se ligou a um anfitrião,
// transforma em convidados dele todo mundo que já usou o código. Repetir não duplica.
export async function POST(request: NextRequest) {
  const supabase = await criarClienteServidor();
  const b = (await request.json().catch(() => null)) as { codigo?: string; anfitriao_id?: string | null; motivo?: string } | null;
  if (!b?.codigo) return NextResponse.json({ ok: false, motivo: "sem_codigo" }, { status: 400 });
  const { error } = await supabase.rpc("resolver_codigo_externo", { p_codigo: b.codigo, p_anfitriao: b.anfitriao_id || null, p_motivo: b.motivo || "" });
  if (error) return NextResponse.json({ ok: false, erro: error.message }, { status: /so_operacao|permission/i.test(error.message) ? 401 : 400 });
  if (!b.anfitriao_id) return NextResponse.json({ ok: true, convidados: 0 });

  const admin = criarClienteAdmin();
  const { data: usos } = await admin.from("usos_cupom").select("codigo, nome, email, whatsapp, empresa, turma, usado_em").ilike("codigo", escaparLike(b.codigo.trim()));
  let convidados = 0;
  const erros: string[] = [];
  for (const u of usos || []) {
    const [empresa = "", cargo = ""] = (u.empresa || "").split(/\s+·\s+/);
    const data_evento = dataDaTurma(u.turma || "", u.turma || "", u.usado_em) || dataDaTurmaWorkshop(u.turma || "", hojeSP()) || "";
    const r = await registrarConvidadoExterno(admin, b.codigo, { nome: u.nome, whatsapp: u.whatsapp, email: u.email, empresa, cargo, funcionarios: "", data_evento });
    if (r?.ok) convidados++;
    else if (r && !r.ok) erros.push(`${u.nome}: ${r.erro}`);
  }
  return NextResponse.json({ ok: erros.length === 0, convidados, erros });
}
