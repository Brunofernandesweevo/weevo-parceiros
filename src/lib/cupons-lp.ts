import type { SupabaseClient } from "@supabase/supabase-js";

// Conversa com a página de cupons do weevoedu.com (lp-weevo: app/api/cupom/admin), que cria e desativa
// os códigos no Stripe. Só roda no servidor. Precisa de CUPONS_ADMIN_SENHA.
const url = () => process.env.CUPONS_API_URL || "https://weevoedu.com/api/cupom/admin";
export const lpConfigurada = () => !!process.env.CUPONS_ADMIN_SENHA;

type Resp = { ok: boolean; jaExistia?: boolean; stripeId?: string; erro?: string; senhaInvalida?: boolean };

async function chamar(corpo: Record<string, unknown>) {
  const r = await fetch(url(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: process.env.CUPONS_ADMIN_SENHA, ...corpo }),
    signal: AbortSignal.timeout(20000),
  });
  return { status: r.status, d: (await r.json().catch(() => ({}))) as { cupom?: { promotionCodeId?: string }; error?: string; ok?: boolean } };
}

export async function criarNaLP(codigo: string, parceiro: string, desconto: number, maxUsos = 1): Promise<Resp> {
  try {
    const { status, d } = await chamar({ acao: "criar", codigo, parceiro, tipo: "percent", valor: desconto, maxUsos });
    if (status === 401) return { ok: false, senhaInvalida: true, erro: "senha recusada" };
    if (d?.cupom) return { ok: true, stripeId: d.cupom.promotionCodeId };
    if (/já existe/i.test(String(d?.error || ""))) return { ok: true, jaExistia: true };
    return { ok: false, erro: String(d?.error || `erro ${status}`) };
  } catch (e) {
    return { ok: false, erro: String((e as Error)?.message || e) };
  }
}

export async function desativarNaLP(stripeId: string): Promise<Resp> {
  try {
    const { status, d } = await chamar({ acao: "alternar", promotionCodeId: stripeId, ativo: false });
    if (status === 401) return { ok: false, senhaInvalida: true, erro: "senha recusada" };
    return d?.ok ? { ok: true } : { ok: false, erro: String(d?.error || `erro ${status}`) };
  } catch (e) {
    return { ok: false, erro: String((e as Error)?.message || e) };
  }
}

// Cria na landing page os códigos ainda pendentes e desativa os expirados.
// Recebe um cliente com a chave secreta (as mudanças entram no histórico como "sistema").
export async function sincronizarCodigos(admin: SupabaseClient) {
  const res = { ok: true, criados: 0, ja_existiam: 0, desativados: 0, falhas: 0, motivo: "" };
  if (!lpConfigurada()) return { ...res, ok: false, motivo: "nao_configurado" };

  const { data: pend } = await admin.from("codigos").select("codigo, desconto, anfitriao_id, situacao")
    .is("stripe_criado_em", null).in("situacao", ["livre", "enviado", "usado"]).order("codigo");
  const ids = [...new Set((pend || []).map((c) => c.anfitriao_id))];
  const { data: contatos } = ids.length ? await admin.from("contatos").select("id, nome, empresa").in("id", ids) : { data: [] };
  const nome = new Map((contatos || []).map((c) => [c.id, c.empresa ? `${c.nome} (${c.empresa})` : c.nome]));

  for (const c of pend || []) {
    const r = await criarNaLP(c.codigo, nome.get(c.anfitriao_id) || c.anfitriao_id, c.desconto);
    if (r.senhaInvalida) return { ...res, ok: false, motivo: "senha_invalida" };
    if (r.ok) {
      r.jaExistia ? res.ja_existiam++ : res.criados++;
      await admin.from("codigos").update({ stripe_criado_em: new Date().toISOString(), stripe_id: r.stripeId ?? null, stripe_erro: null }).eq("codigo", c.codigo);
    } else {
      res.falhas++;
      await admin.from("codigos").update({ stripe_erro: r.erro?.slice(0, 200) ?? "erro" }).eq("codigo", c.codigo);
    }
  }

  const { data: expirados } = await admin.from("codigos").select("codigo, stripe_id")
    .eq("situacao", "expirado").not("stripe_id", "is", null).is("stripe_desativado_em", null);
  for (const c of expirados || []) {
    const r = await desativarNaLP(c.stripe_id as string);
    if (r.ok) {
      res.desativados++;
      await admin.from("codigos").update({ stripe_desativado_em: new Date().toISOString() }).eq("codigo", c.codigo);
    }
  }
  return res;
}
