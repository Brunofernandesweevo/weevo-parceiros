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

// Cupom de ponto de contato (Convidados_Nome_Sobrenome, um só por pessoa do time, usado por várias pessoas) usado
// na landing page: acha quem usou na base (telefone ou e-mail; se não estiver, entra na carteira do ponto de contato)
// e leva o contato a "Se inscreveu no workshop". Quem usou fica em usos_cupom. Devolve null se o código não é de ponto de contato.
export async function registrarContatoPorCupomPonto(admin: SupabaseClient, codigo: string, b: DadosInscricao, origem = "automático (landing page)") {
  const { data: cp } = await admin.from("cupons_ponto").select("codigo, ponto_contato, contato_id").ilike("codigo", escaparLike(codigo)).maybeSingle();
  if (!cp) return null;
  // Cupons numerados antigos (um por pessoa) guardavam quem usou no próprio cupom.
  let contatoId = cp.contato_id as string | null;
  const dig = b.whatsapp.replace(/\D/g, "");
  if (!contatoId && dig.length >= 8) {
    const { data: achados } = await admin.from("contatos").select("id, telefone").is("removido_em", null).ilike("telefone", `%${dig.slice(-4)}%`);
    contatoId = (achados || []).find((c) => c.telefone.replace(/\D/g, "").slice(-8) === dig.slice(-8))?.id ?? null;
  }
  const email = b.email.trim().toLowerCase();
  if (!contatoId && email) {
    const { data: porEmail } = await admin.from("contatos").select("id").is("removido_em", null).ilike("email", escaparLike(email)).limit(1);
    contatoId = porEmail?.[0]?.id ?? null;
  }
  const nome = b.nome.trim() || "Sem nome";
  if (!contatoId) {
    // Sem telefone e sem e-mail: a busca automática repete os mesmos leads, então procura pelo nome na carteira.
    const { data: porNome } = await admin.from("contatos").select("id").is("removido_em", null)
      .eq("ponto_contato", cp.ponto_contato).ilike("nome", escaparLike(nome)).limit(1);
    contatoId = porNome?.[0]?.id ?? null;
  }
  if (!contatoId) {
    const id = `cupom-${nome.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "")}-${Date.now()}`;
    const { error } = await admin.from("contatos").insert({
      id, nome, empresa: b.empresa.trim(), telefone: b.whatsapp.trim(), email, tipo: "Cliente", ponto_contato: cp.ponto_contato,
      ponto_contato_original: cp.ponto_contato, origem: "indicacao", status: "A contatar",
    });
    if (error) return { ok: false as const, erro: error.message };
    await admin.from("eventos").insert({ contato_id: id, tipo: "criacao", para: `${nome} (usou o cupom ${cp.codigo} de ${cp.ponto_contato})`, usuario_email: origem });
    contatoId = id;
  }
  // Se foi usado, o cupom existe na landing page.
  await admin.from("cupons_ponto").update({ stripe_criado_em: new Date().toISOString(), stripe_erro: null }).eq("codigo", cp.codigo).is("stripe_criado_em", null);
  const { data: contato } = await admin.from("contatos").select("id, status").eq("id", contatoId).maybeSingle();
  const i = contato ? ORDEM.indexOf(contato.status) : -1;
  if (contato && i >= 0 && i < ORDEM.indexOf("Se inscreveu no workshop")) {
    await admin.from("contatos").update({ status: "Se inscreveu no workshop", status_atualizado_em: new Date().toISOString() }).eq("id", contato.id);
    await admin.from("eventos").insert({ contato_id: contato.id, tipo: "status", de: contato.status, para: "Se inscreveu no workshop", usuario_email: origem });
  }
  return { ok: true as const, acao: "cupom_ponto", contato_id: contatoId };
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
    if (conv) continue;
    if ((await registrarContatoPorCupomPonto(admin, ins.codigo, ins, quem))?.ok) contatos++;
    else if (await avancarContatoPorCupom(admin, ins.codigo, quem)) contatos++;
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
