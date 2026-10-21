import type { SupabaseClient } from "@supabase/supabase-js";
import { rotuloNaLP } from "./parceiros";

// Cria cupons na landing page (lp-weevo) pela rota de integração só de criação, feita pelo Vinicius:
// POST https://weevoedu.com/api/integracoes/cupons, com Authorization: Bearer COUPON_CREATE_API_TOKEN
// (aqui chamada CUPONS_API_TOKEN). Contrato em lp-weevo/docs/integracao-cupons-e-calendario.md:
// 201 criado · 409 já existe (não recicla códigos) · 401 senha errada · 503 integração sem senha do lado da LP.
// A rota não desativa códigos: os do mês já nascem com validade até o último dia do mês.
const url = () => process.env.CUPONS_API_URL || "https://weevoedu.com/api/integracoes/cupons";
export const lpConfigurada = () => !!process.env.CUPONS_API_TOKEN;

export type RespLP = { ok: boolean; jaExistia?: boolean; stripeId?: string; erro?: string; motivo?: "senha_invalida" | "lp_sem_senha" };

// Último segundo do mês no horário de Brasília (ex.: 2026-10-01 -> 2026-10-31T23:59:59-03:00).
export function fimDoMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${a}-${String(m).padStart(2, "0")}-${String(ultimo).padStart(2, "0")}T23:59:59-03:00`;
}

export async function criarNaLP(c: {
  codigo: string; parceiro: string; desconto: number; tipo?: "percent" | "valor"; maxUsos?: number | null; expiraEm?: string | null;
}): Promise<RespLP> {
  try {
    const r = await fetch(url(), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.CUPONS_API_TOKEN}` },
      body: JSON.stringify({
        codigo: c.codigo, parceiro: c.parceiro.slice(0, 500), tipo: c.tipo ?? "percent", valor: c.desconto,
        maxUsos: c.maxUsos === undefined ? 1 : c.maxUsos, expiraEm: c.expiraEm ?? null,
      }),
      signal: AbortSignal.timeout(20000),
    });
    const d = (await r.json().catch(() => ({}))) as { cupom?: { promotionCodeId?: string }; error?: { code?: string; message?: string } };
    if (r.status === 201 && d.cupom) return { ok: true, stripeId: d.cupom.promotionCodeId };
    if (r.status === 409) return { ok: true, jaExistia: true };
    if (r.status === 401) return { ok: false, motivo: "senha_invalida", erro: "senha recusada" };
    if (d.error?.code === "INTEGRATION_UNAVAILABLE") return { ok: false, motivo: "lp_sem_senha", erro: "a landing page ainda não tem a senha configurada" };
    return { ok: false, erro: d.error?.message || `erro ${r.status}` };
  } catch (e) {
    return { ok: false, erro: String((e as Error)?.message || e) };
  }
}

// Cria na landing page os pacotes dos anfitriões, os cupons dos pontos de contato e as cortesias Weevo ainda pendentes.
// Recebe um cliente com a chave secreta (as mudanças entram no histórico como "sistema").
export async function sincronizarCodigos(admin: SupabaseClient) {
  const res = { ok: true, criados: 0, ja_existiam: 0, falhas: 0, motivo: "" };
  if (!lpConfigurada()) return { ...res, ok: false, motivo: "nao_configurado" };

  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const { data: pend } = await admin.from("codigos").select("codigo, desconto, anfitriao_id, situacao, mes, max_usos")
    .is("stripe_criado_em", null).in("situacao", ["livre", "enviado", "usado"]).order("codigo");
  const ids = [...new Set((pend || []).map((c) => c.anfitriao_id))];
  const { data: contatos } = ids.length ? await admin.from("contatos").select("id, nome, empresa").in("id", ids) : { data: [] };
  const nome = new Map((contatos || []).map((c) => [c.id, c.empresa ? `${c.nome} (${c.empresa})` : c.nome]));

  for (const c of pend || []) {
    // Código de mês que já acabou não vale mais a pena criar.
    if (c.mes && fimDoMes(c.mes).slice(0, 10) < hoje) continue;
    const r = await criarNaLP({
      codigo: c.codigo, parceiro: rotuloNaLP("pacote", nome.get(c.anfitriao_id) || c.anfitriao_id), desconto: c.desconto,
      maxUsos: c.max_usos ?? 1, expiraEm: c.mes ? fimDoMes(c.mes) : null,
    });
    if (r.motivo) return { ...res, ok: false, motivo: r.motivo };
    if (r.ok) {
      r.jaExistia ? res.ja_existiam++ : res.criados++;
      await admin.from("codigos").update({ stripe_criado_em: new Date().toISOString(), stripe_id: r.stripeId ?? null, stripe_erro: null }).eq("codigo", c.codigo);
    } else {
      res.falhas++;
      await admin.from("codigos").update({ stripe_erro: r.erro?.slice(0, 200) ?? "erro" }).eq("codigo", c.codigo);
    }
  }

  const { data: doPonto } = await admin.from("cupons_ponto").select("codigo, ponto_contato, desconto, max_usos")
    .is("stripe_criado_em", null).order("codigo");
  for (const c of doPonto || []) {
    const r = await criarNaLP({ codigo: c.codigo, parceiro: rotuloNaLP("ponto", c.ponto_contato), desconto: c.desconto, maxUsos: c.max_usos ?? null, expiraEm: null });
    if (r.motivo) return { ...res, ok: false, motivo: r.motivo };
    if (r.ok) {
      r.jaExistia ? res.ja_existiam++ : res.criados++;
      await admin.from("cupons_ponto").update({ stripe_criado_em: new Date().toISOString(), stripe_id: r.stripeId ?? null, stripe_erro: null }).eq("codigo", c.codigo);
    } else {
      res.falhas++;
      await admin.from("cupons_ponto").update({ stripe_erro: r.erro?.slice(0, 200) ?? "erro" }).eq("codigo", c.codigo);
    }
  }

  // Cupom único dos anfitriões (migração 0020): sem validade, limite de usos opcional.
  // O do card "Interessado em parceria" (migração 0025) vai para o site no nome do contato, antes de ele ter cadastro.
  const { data: doAnf } = await admin.from("cupons_anfitriao").select("*").is("stripe_criado_em", null).order("codigo");
  const donoDe = (c: { anfitriao_id: string | null; contato_id?: string | null }) => c.anfitriao_id || c.contato_id || "";
  const idsAnf = [...new Set((doAnf || []).map(donoDe))];
  const { data: nomesAnf } = idsAnf.length ? await admin.from("contatos").select("id, nome, empresa").in("id", idsAnf) : { data: [] };
  const nomeAnf = new Map((nomesAnf || []).map((c) => [c.id, c.empresa ? `${c.nome} (${c.empresa})` : c.nome]));
  for (const c of doAnf || []) {
    const r = await criarNaLP({ codigo: c.codigo, parceiro: rotuloNaLP("pacote", nomeAnf.get(donoDe(c)) || donoDe(c)), desconto: c.desconto, maxUsos: c.max_usos ?? null, expiraEm: null });
    if (r.motivo) return { ...res, ok: false, motivo: r.motivo };
    if (r.ok) {
      r.jaExistia ? res.ja_existiam++ : res.criados++;
      await admin.from("cupons_anfitriao").update({ stripe_criado_em: new Date().toISOString(), stripe_id: r.stripeId ?? null, stripe_erro: null }).eq("codigo", c.codigo);
    } else {
      res.falhas++;
      await admin.from("cupons_anfitriao").update({ stripe_erro: r.erro?.slice(0, 200) ?? "erro" }).eq("codigo", c.codigo);
    }
  }

  const { data: avulsos } = await admin.from("cupons_avulsos").select("codigo, nome, empresa, tipo_desconto, valor, max_usos, expira_em")
    .is("stripe_criado_em", null).order("criado_em");
  for (const c of avulsos || []) {
    if (c.expira_em && Date.parse(c.expira_em) < Date.now()) continue;
    const r = await criarNaLP({
      codigo: c.codigo, parceiro: rotuloNaLP("cortesia", c.empresa ? `${c.nome} (${c.empresa})` : c.nome),
      desconto: Number(c.valor), tipo: c.tipo_desconto, maxUsos: c.max_usos, expiraEm: c.expira_em ? new Date(c.expira_em).toISOString().replace(".000Z", "+00:00") : null,
    });
    if (r.motivo) return { ...res, ok: false, motivo: r.motivo };
    if (r.ok) {
      r.jaExistia ? res.ja_existiam++ : res.criados++;
      await admin.from("cupons_avulsos").update({ stripe_criado_em: new Date().toISOString(), stripe_id: r.stripeId ?? null, stripe_erro: null }).eq("codigo", c.codigo);
    } else {
      res.falhas++;
      await admin.from("cupons_avulsos").update({ stripe_erro: r.erro?.slice(0, 200) ?? "erro" }).eq("codigo", c.codigo);
    }
  }
  return res;
}
