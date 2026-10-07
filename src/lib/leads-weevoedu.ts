import type { SupabaseClient } from "@supabase/supabase-js";
import { registrarLeads } from "./usos-cupom-servidor";

// Busca automática de quem usou cupom no weevoedu.com (os mesmos dados do CSV do admin/dash).
// GET https://weevoedu.com/api/integracoes/leads?desde=<ISO>, com Authorization: Bearer LEADS_API_TOKEN.
// Contrato para o Vinicius em docs/integracao-leads-weevoedu.md:
// 200 { leads: [...] } · 401 senha errada · 503 integração sem senha do lado da LP.
// Roda a cada 5 minutos (3 dias), na rotina diária e no botão "Atualizar convites usados" (60 dias). Repetir não duplica.
const url = () => process.env.LEADS_API_URL || "https://weevoedu.com/api/integracoes/leads";
export const leadsConfigurado = () => !!process.env.LEADS_API_TOKEN;

export type RespLeads = { ok: boolean; usos?: number; convidados?: number; contatos?: number; motivo?: "nao_configurado" | "senha_invalida" | "lp_sem_senha"; erro?: string };

// Recebe um cliente com a chave secreta. Olha os últimos 60 dias para pegar também quem mudou de situação (ex.: pagou depois).
export async function sincronizarUsos(admin: SupabaseClient, dias = 60): Promise<RespLeads> {
  if (!leadsConfigurado()) return { ok: false, motivo: "nao_configurado" };
  const desde = new Date(Date.now() - dias * 864e5).toISOString();
  let leads: Record<string, unknown>[];
  try {
    const r = await fetch(`${url()}?desde=${encodeURIComponent(desde)}`, {
      headers: { Authorization: `Bearer ${process.env.LEADS_API_TOKEN}` },
      signal: AbortSignal.timeout(30000),
      cache: "no-store",
    });
    const d = (await r.json().catch(() => ({}))) as { leads?: unknown; error?: { code?: string; message?: string } };
    if (r.status === 401) return { ok: false, motivo: "senha_invalida", erro: "senha recusada" };
    if (d.error?.code === "INTEGRATION_UNAVAILABLE") return { ok: false, motivo: "lp_sem_senha", erro: "a landing page ainda não tem a senha configurada" };
    if (!r.ok || !Array.isArray(d.leads)) return { ok: false, erro: d.error?.message || `erro ${r.status}` };
    leads = d.leads as Record<string, unknown>[];
  } catch (e) {
    return { ok: false, erro: String((e as Error)?.message || e) };
  }

  return registrarLeads(admin, leads, "landing_page", "automático (weevoedu)");
}
