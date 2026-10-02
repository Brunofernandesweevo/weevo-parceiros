import { NextResponse, type NextRequest } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";

// Cria o código promocional da indicação no Stripe, pela mesma rota que a página weevoedu.com/cupom usa
// (lp-weevo: app/api/cupom/admin). Cupom de 100% e uso único, como o Raí cria à mão.
// Configuração (só no servidor): CUPONS_ADMIN_SENHA (a senha dos painéis internos do weevoedu.com)
// e, opcional, CUPONS_API_URL. Sem a senha, responde "nao_configurado" e o time segue pelo caminho manual.
const URL_PADRAO = "https://weevoedu.com/api/cupom/admin";

export async function POST(request: NextRequest) {
  const supabase = await criarClienteServidor();
  const { data: autorizado } = await supabase.rpc("eh_autorizado");
  if (!autorizado) return NextResponse.json({ ok: false, motivo: "nao_autorizado" }, { status: 401 });

  const { contato_id } = await request.json().catch(() => ({}));
  if (!contato_id) return NextResponse.json({ ok: false, motivo: "sem_contato" }, { status: 400 });

  const senha = process.env.CUPONS_ADMIN_SENHA;
  if (!senha) return NextResponse.json({ ok: false, motivo: "nao_configurado" });

  const admin = criarClienteAdmin();
  const { data: c } = await admin.from("contatos").select("id, nome, cupom, cupom_criado_em").eq("id", contato_id).maybeSingle();
  if (!c?.cupom) return NextResponse.json({ ok: false, motivo: "sem_cupom" }, { status: 400 });
  if (c.cupom_criado_em) return NextResponse.json({ ok: true, codigo: c.cupom, ja_criado: true });

  try {
    const r = await fetch(process.env.CUPONS_API_URL || URL_PADRAO, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: senha, acao: "criar", codigo: c.cupom, parceiro: c.nome, tipo: "percent", valor: 100, maxUsos: 1 }),
      signal: AbortSignal.timeout(20000),
    });
    const resp = await r.json().catch(() => ({}));
    // "Já existe um cupom ativo com esse código": alguém já criou à mão, então está resolvido.
    const jaExiste = /já existe/i.test(String(resp?.error || ""));
    if (!(r.ok && resp?.cupom) && !jaExiste) {
      console.error("cupom", r.status, resp?.error);
      return NextResponse.json({ ok: false, motivo: r.status === 401 ? "senha_invalida" : "falha_no_outro_sistema" }, { status: 502 });
    }
    await admin.from("contatos").update({ cupom_criado_em: new Date().toISOString() }).eq("id", c.id);
    await admin.from("eventos").insert({
      contato_id: c.id, tipo: "cupom_criado", de: "Não", para: "Sim",
      usuario_email: jaExiste ? "automático (já existia no Stripe)" : "automático (Stripe)",
    });
    return NextResponse.json({ ok: true, codigo: c.cupom, ja_existia: jaExiste });
  } catch (e) {
    console.error("cupom", e);
    return NextResponse.json({ ok: false, motivo: "falha_no_outro_sistema" }, { status: 502 });
  }
}
