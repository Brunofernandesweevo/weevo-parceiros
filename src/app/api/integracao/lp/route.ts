import { NextResponse, type NextRequest } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { ehDono, tokenValido } from "@/lib/integracao";

// Chamado pela landing page (lp-weevo) quando uma inscrição é confirmada com um código.
// Authorization: Bearer LP_WEBHOOK_TOKEN
// Corpo: { evento, codigo, nome, whatsapp, email, empresa, cargo, funcionarios, data_evento (AAAA-MM-DD) }
//  - Código de anfitrião (Convidados_... ou Amigos_...): cria ou avança o convidado para "Inscrito".
//  - Cupom pessoal da etapa 1 (Convidado_Nome_Sobrenome): o contato vai para "Se inscreveu no workshop".
const ORDEM = ["A contatar", "Primeira mensagem enviada", "Aceitou o convite", "Faltou ao workshop", "Se inscreveu no workshop"];
const escaparLike = (s: string) => s.replace(/[\\%_]/g, (m) => "\\" + m);

export async function POST(req: NextRequest) {
  if (!tokenValido(req, process.env.LP_WEBHOOK_TOKEN)) return NextResponse.json({ ok: false }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, string | undefined>;
  const codigo = String(b.codigo || "").trim();
  if (!codigo) return NextResponse.json({ ok: true, acao: "ignorado", motivo: "sem_codigo" });
  const admin = criarClienteAdmin();
  const txt = (k: string) => String(b[k] || "").trim();

  // 1) Código de anfitrião
  const { data: cod } = await admin.from("codigos").select("codigo, anfitriao_id").ilike("codigo", escaparLike(codigo)).maybeSingle();
  if (cod) {
    let edicaoId: number | null = null;
    const data = txt("data_evento");
    if (/^\d{4}-\d{2}-\d{2}$/.test(data)) {
      const { data: ed } = await admin.from("edicoes").select("id").eq("data", data).maybeSingle();
      if (ed) edicaoId = ed.id;
      else {
        const { data: cfg } = await admin.from("config_programa").select("capacidade_padrao").eq("id", 1).maybeSingle();
        const { data: nova } = await admin.from("edicoes").insert({ data, capacidade: cfg?.capacidade_padrao ?? 40 }).select("id").single();
        edicaoId = nova?.id ?? null;
      }
    }
    const dados = {
      nome: txt("nome"), whatsapp: txt("whatsapp"), email: txt("email").toLowerCase(),
      empresa: txt("empresa"), cargo: txt("cargo"), funcionarios: txt("funcionarios"),
    };
    const { data: atual } = await admin.from("convidados").select("*").eq("codigo", cod.codigo).maybeSingle();
    if (atual) {
      const campos: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(dados)) if (v && !atual[k]) campos[k] = v;
      if (atual.dono == null && ehDono(dados.cargo) != null) campos.dono = ehDono(dados.cargo);
      if (!atual.edicao_id && edicaoId) campos.edicao_id = edicaoId;
      if (atual.etapa === "Convite enviado") campos.etapa = "Inscrito";
      if (Object.keys(campos).length) await admin.from("convidados").update(campos).eq("id", atual.id);
      return NextResponse.json({ ok: true, acao: "convidado_atualizado", convidado_id: atual.id });
    }
    const { data: novo, error } = await admin.from("convidados").insert({
      anfitriao_id: cod.anfitriao_id, codigo: cod.codigo, edicao_id: edicaoId, ...dados, nome: dados.nome || "Sem nome",
      dono: ehDono(dados.cargo), etapa: "Inscrito",
    }).select("id").single();
    if (error) return NextResponse.json({ ok: false, erro: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, acao: "convidado_criado", convidado_id: novo.id });
  }

  // 2) Cupom pessoal da etapa 1
  const { data: contato } = await admin.from("contatos").select("id, status").ilike("cupom", escaparLike(codigo)).is("removido_em", null).maybeSingle();
  if (contato) {
    const i = ORDEM.indexOf(contato.status);
    if (i >= 0 && i < ORDEM.indexOf("Se inscreveu no workshop")) {
      await admin.from("contatos").update({ status: "Se inscreveu no workshop", status_atualizado_em: new Date().toISOString() }).eq("id", contato.id);
      await admin.from("eventos").insert({ contato_id: contato.id, tipo: "status", de: contato.status, para: "Se inscreveu no workshop", usuario_email: "automático (landing page)" });
    }
    await admin.from("contatos").update({ cupom_criado_em: new Date().toISOString() }).eq("id", contato.id).is("cupom_criado_em", null);
    return NextResponse.json({ ok: true, acao: "contato", contato_id: contato.id });
  }
  return NextResponse.json({ ok: true, acao: "ignorado", motivo: "codigo_desconhecido" });
}
