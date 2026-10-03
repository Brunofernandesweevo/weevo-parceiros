import { NextResponse, type NextRequest } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { tokenValido } from "@/lib/integracao";

// Lista os convidados para o agente de auditoria conferir contra o CRM Weevo Conversas.
// Authorization: Bearer AUDITORIA_TOKEN
// ?etapa=Presente (opcional; padrão: quem já foi ao workshop e pode ter comprado)
export async function GET(req: NextRequest) {
  if (!tokenValido(req, process.env.AUDITORIA_TOKEN)) return NextResponse.json({ ok: false }, { status: 401 });
  const etapa = req.nextUrl.searchParams.get("etapa");
  const admin = criarClienteAdmin();
  let q = admin.from("convidados").select("id, nome, whatsapp, email, empresa, codigo, etapa, comprou_em, valor_imersao, anfitriao_id, edicao_id");
  q = etapa ? q.eq("etapa", etapa) : q.in("etapa", ["Presente", "Não comprou", "Comprou a imersão"]);
  const { data, error } = await q.order("criado_em");
  if (error) return NextResponse.json({ ok: false, erro: error.message }, { status: 500 });
  const lista = data || [];
  const ids = [...new Set(lista.map((c) => c.anfitriao_id))];
  const eds = [...new Set(lista.map((c) => c.edicao_id).filter(Boolean))];
  const [{ data: cts }, { data: edicoes }] = await Promise.all([
    ids.length ? admin.from("contatos").select("id, nome, empresa").in("id", ids) : Promise.resolve({ data: [] as { id: string; nome: string; empresa: string }[] }),
    eds.length ? admin.from("edicoes").select("id, data").in("id", eds) : Promise.resolve({ data: [] as { id: number; data: string }[] }),
  ]);
  const nome = new Map((cts || []).map((c) => [c.id, c.empresa ? `${c.nome} (${c.empresa})` : c.nome]));
  const dataEd = new Map((edicoes || []).map((e) => [e.id, e.data]));
  return NextResponse.json({
    ok: true,
    convidados: lista.map(({ anfitriao_id, edicao_id, ...c }) => ({
      ...c, anfitriao: nome.get(anfitriao_id) || anfitriao_id, edicao: edicao_id ? dataEd.get(edicao_id) ?? null : null,
    })),
  });
}
