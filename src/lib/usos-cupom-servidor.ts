import type { SupabaseClient } from "@supabase/supabase-js";
import { ehDono } from "./integracao";
import { ehCodigo, inscricaoDoLead, usosDosLeads, type UsoCupom } from "./usos-cupom";

// Gravações feitas pelo servidor com a chave secreta (importação do CSV e aviso da landing page).

const ORDEM = ["A contatar", "Primeira mensagem enviada", "Aceitou o convite", "Faltou ao workshop", "Se inscreveu no workshop"];
export const escaparLike = (s: string) => s.replace(/[\\%_]/g, (m) => "\\" + m);

// Cupom pessoal da etapa 1 (Convidado_Nome_Sobrenome) usado na landing page: o contato vai para "Se inscreveu no workshop".
// Devolve o id do contato, ou null se o código não é de nenhum contato.
export async function avancarContatoPorCupom(admin: SupabaseClient, codigo: string, origem = "automático (landing page)") {
  const { data: contato } = await admin.from("contatos").select("id, status").ilike("cupom", escaparLike(codigo)).is("removido_em", null).maybeSingle();
  if (!contato) return null;
  const i = ORDEM.indexOf(contato.status);
  if (i >= 0 && i < ORDEM.indexOf("Se inscreveu no workshop")) {
    await admin.from("contatos").update({ status: "Se inscreveu no workshop", status_atualizado_em: new Date().toISOString() }).eq("id", contato.id);
    await admin.from("eventos").insert({ contato_id: contato.id, tipo: "status", de: contato.status, para: "Se inscreveu no workshop", usuario_email: origem });
  }
  // Se foi usado, o cupom existe na landing page.
  await admin.from("contatos").update({ cupom_criado_em: new Date().toISOString() }).eq("id", contato.id).is("cupom_criado_em", null);
  return contato.id as string;
}

export type DadosInscricao = { nome: string; whatsapp: string; email: string; empresa: string; cargo: string; funcionarios: string; data_evento: string };

// Código de anfitrião (Convidados_Empresa_NN) usado na landing page: cria ou avança o convidado para "Inscrito"
// (o banco marca o código como usado). Devolve null se o código não é de anfitrião.
export async function registrarConvidadoPorCodigo(admin: SupabaseClient, codigo: string, b: DadosInscricao) {
  const { data: cod } = await admin.from("codigos").select("codigo, anfitriao_id").ilike("codigo", escaparLike(codigo)).maybeSingle();
  if (!cod) return null;
  let edicaoId: number | null = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(b.data_evento)) {
    const { data: ed } = await admin.from("edicoes").select("id").eq("data", b.data_evento).maybeSingle();
    if (ed) edicaoId = ed.id;
    else {
      const { data: cfg } = await admin.from("config_programa").select("capacidade_padrao").eq("id", 1).maybeSingle();
      const { data: nova } = await admin.from("edicoes").insert({ data: b.data_evento, capacidade: cfg?.capacidade_padrao ?? 40 }).select("id").single();
      edicaoId = nova?.id ?? null;
    }
  }
  const dados = { nome: b.nome, whatsapp: b.whatsapp, email: b.email.toLowerCase(), empresa: b.empresa, cargo: b.cargo, funcionarios: b.funcionarios };
  const { data: atual } = await admin.from("convidados").select("*").eq("codigo", cod.codigo).maybeSingle();
  if (atual) {
    const campos: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(dados)) if (v && !atual[k]) campos[k] = v;
    if (atual.dono == null && ehDono(dados.cargo) != null) campos.dono = ehDono(dados.cargo);
    if (!atual.edicao_id && edicaoId) campos.edicao_id = edicaoId;
    if (atual.etapa === "Convite enviado") campos.etapa = "Inscrito";
    if (Object.keys(campos).length) await admin.from("convidados").update(campos).eq("id", atual.id);
    return { ok: true as const, acao: "convidado_atualizado", convidado_id: atual.id as string };
  }
  const { data: novo, error } = await admin.from("convidados").insert({
    anfitriao_id: cod.anfitriao_id, codigo: cod.codigo, edicao_id: edicaoId, ...dados, nome: dados.nome || "Sem nome",
    dono: ehDono(dados.cargo), etapa: "Inscrito",
  }).select("id").single();
  if (error) return { ok: false as const, erro: error.message };
  return { ok: true as const, acao: "convidado_criado", convidado_id: novo.id as string };
}

// Leads do weevoedu.com (busca automática ou CSV): grava quem usou cada código, cria ou avança o convidado
// do anfitrião e o contato da etapa 1. Repetir não duplica.
export async function registrarLeads(admin: SupabaseClient, leads: Record<string, unknown>[], origem: "importacao" | "landing_page", quem: string) {
  const usos = usosDosLeads(leads);
  const g = await registrarUsos(admin, usos, origem);
  if (!g.ok) return { ok: false as const, erro: g.erro };
  let convidados = 0, contatos = 0;
  const vistos = new Set<string>();
  for (const l of leads) {
    const ins = inscricaoDoLead(l);
    if (!ehCodigo(ins.codigo) || vistos.has(ins.codigo.toLowerCase())) continue;
    vistos.add(ins.codigo.toLowerCase());
    const conv = await registrarConvidadoPorCodigo(admin, ins.codigo, ins);
    if (conv?.ok) convidados++;
    else if (!conv && await avancarContatoPorCupom(admin, ins.codigo, quem)) contatos++;
  }
  return { ok: true as const, usos: usos.length, convidados, contatos };
}

// Grava (ou atualiza) os usos. Repetir não duplica: a chave é código + pessoa.
export async function registrarUsos(admin: SupabaseClient, usos: UsoCupom[], origem: "importacao" | "landing_page") {
  if (!usos.length) return { ok: true as const, gravados: 0 };
  const agora = new Date().toISOString();
  const { error } = await admin.from("usos_cupom")
    .upsert(usos.map((u) => ({ ...u, origem, atualizado_em: agora })), { onConflict: "chave" });
  return error ? { ok: false as const, erro: error.message } : { ok: true as const, gravados: usos.length };
}
