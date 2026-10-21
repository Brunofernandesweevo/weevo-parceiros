import { NextResponse, type NextRequest } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { tokenValido } from "@/lib/integracao";
import { chaveUso, ehCodigo } from "@/lib/usos-cupom";
import { avancarContatoPorCupom, registrarContatoPorCupomPonto, registrarConvidadoExterno, registrarConvidadoPorCodigo, registrarUsos } from "@/lib/usos-cupom-servidor";

// Chamado pela landing page (lp-weevo) quando uma inscrição é confirmada com um código.
// Authorization: Bearer LP_WEBHOOK_TOKEN
// Corpo: { evento, codigo, nome, whatsapp, email, empresa, cargo, funcionarios, data_evento (AAAA-MM-DD), valor_pago? }
//  - Todo código usado fica registrado em usos_cupom (quem usou), mesmo os criados fora do sistema.
//  - Código de anfitrião (Convidados_Empresa_NN): cria ou avança o convidado para "Inscrito".
//  - Cupom de ponto de contato (Convidados_Nome_Sobrenome_NN): liga ao contato que usou (ou cria na carteira do ponto).
//  - Cupom pessoal da etapa 1 (Convidado_Nome_Sobrenome): o contato vai para "Se inscreveu no workshop".

export async function POST(req: NextRequest) {
  if (!tokenValido(req, process.env.LP_WEBHOOK_TOKEN)) return NextResponse.json({ ok: false }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Record<string, string | undefined>;
  const codigo = String(b.codigo || "").trim();
  if (!codigo) return NextResponse.json({ ok: true, acao: "ignorado", motivo: "sem_codigo" });
  const admin = criarClienteAdmin();
  const txt = (k: string) => String(b[k] || "").trim();

  // Guarda quem usou o código (qualquer código, inclusive os criados fora do sistema).
  if (ehCodigo(codigo)) {
    const valor = Number(String(b.valor_pago ?? "").replace(",", "."));
    await registrarUsos(admin, [{
      chave: chaveUso(codigo, txt("email"), txt("whatsapp")), codigo, nome: txt("nome"), email: txt("email").toLowerCase(), whatsapp: txt("whatsapp"),
      empresa: txt("empresa"), situacao: txt("situacao") || "Inscrito", valor_pago: txt("valor_pago") && !isNaN(valor) ? valor : null,
      turma: txt("data_evento"), usado_em: new Date().toISOString(),
    }], "landing_page");
  }

  const dados = {
    nome: txt("nome"), whatsapp: txt("whatsapp"), email: txt("email"), empresa: txt("empresa"), cargo: txt("cargo"),
    funcionarios: txt("funcionarios"), data_evento: txt("data_evento"),
  };

  // 0) Cupom de vários usos do anfitrião (inclusive o do card "Interessado em parceria", que ativa o dono) ou código de
  //    fora ligado a um anfitrião: quem usou vira convidado dele.
  const ext = await registrarConvidadoExterno(admin, codigo, dados);
  if (ext && !ext.ok) return NextResponse.json({ ok: false, erro: ext.erro }, { status: 500 });
  if (ext) return NextResponse.json(ext);

  // 1) Código de anfitrião
  const conv = await registrarConvidadoPorCodigo(admin, codigo, dados);
  if (conv && !conv.ok) return NextResponse.json({ ok: false, erro: conv.erro }, { status: 500 });
  if (conv) return NextResponse.json(conv);

  // 2) Cupom de ponto de contato
  const ponto = await registrarContatoPorCupomPonto(admin, codigo, dados);
  if (ponto && !ponto.ok) return NextResponse.json({ ok: false, erro: ponto.erro }, { status: 500 });
  if (ponto) return NextResponse.json(ponto);

  // 3) Cupom pessoal da etapa 1
  const contatoId = await avancarContatoPorCupom(admin, codigo);
  if (contatoId) return NextResponse.json({ ok: true, acao: "contato", contato_id: contatoId });
  return NextResponse.json({ ok: true, acao: "ignorado", motivo: "codigo_desconhecido" });
}
