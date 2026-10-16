import type { SupabaseClient } from "@supabase/supabase-js";
import { ORIGEM_WORKSHOP, PONTO_WORKSHOP, dataDaTurmaWorkshop, quandoDoDash, icpPontosContato, limparMensagem, limparSugestao, type IcpContato, planejarImportacao, type ContatoBase, type PessoaWorkshop } from "./workshop";
import { registrarLeads } from "./usos-cupom-servidor";
import { chaveUso, ehCodigo } from "./usos-cupom";
import { linhasDePresenca, type PresencaRecebida } from "./turmas";

// Gravações da rotina pós-workshop, feitas pelo servidor com a chave secreta (grava o histórico junto).

const hojeSP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

async function todosContatos(admin: SupabaseClient) {
  const out: ContatoBase[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await admin.from("contatos")
      .select("id, nome, telefone, empresa, email, cargo, status, data_workshop, veio_workshop, removido_em").order("id").range(de, de + 999);
    if (error) throw error;
    out.push(...((data as ContatoBase[]) || []));
    if (!data || data.length < 1000) return out;
  }
}

// Quem entrou na sala em cada dia ("Acessos ao workshop"): vira presença de fonte "acesso". Repetir não duplica.
export async function registrarAcessos(admin: SupabaseClient, acessos: PresencaRecebida[]) {
  const linhas = linhasDePresenca(acessos, "acesso", hojeSP(), ORIGEM_WORKSHOP);
  if (!linhas.length) return { ok: true as const, presencas: 0 };
  const { error } = await admin.from("presencas").upsert(linhas, { onConflict: "chave", ignoreDuplicates: true });
  return error ? { ok: false as const, erro: error.message } : { ok: true as const, presencas: linhas.length };
}

// WhatsApp informado no questionário, guardado no uso do cupom só para reconhecer a pessoa (nunca como presença).
async function guardarWhatsappQuestionario(admin: SupabaseClient, pessoas: PessoaWorkshop[]) {
  for (const p of pessoas) {
    const q = (p?.whatsapp_questionario || "").trim();
    if (!q || typeof p.cupom !== "string" || !ehCodigo(p.cupom.trim())) continue;
    await admin.from("usos_cupom").update({ whatsapp_questionario: q }).eq("chave", chaveUso(p.cupom, p.email || "", p.whatsapp || ""));
  }
}

export async function importarParticipantes(admin: SupabaseClient, pessoas: PessoaWorkshop[], acessos: PresencaRecebida[] = []) {
  const presencas = await registrarAcessos(admin, acessos);
  const { acoes, revisar } = planejarImportacao(pessoas, await todosContatos(admin), hojeSP());
  const criados: { id: string; nome: string; faltando: string[] }[] = [];
  const mudaramEtapa: { nome: string; de: string; para: string }[] = [];
  let atualizados = 0;
  const erros: string[] = [];
  const agora = new Date().toISOString();
  for (const a of acoes) {
    if (a.tipo === "criar") {
      const { error } = await admin.from("contatos").insert({
        id: a.id, nome: a.nome, telefone: a.telefone, email: a.email, empresa: a.empresa, cargo: a.cargo, data_workshop: a.data_workshop,
        veio_workshop: true, tipo: "", status: "Foi ao workshop", status_atualizado_em: agora,
        ponto_contato: PONTO_WORKSHOP, ponto_contato_original: PONTO_WORKSHOP, origem: "workshop",
      });
      if (error) { erros.push(`${a.nome}: ${error.message}`); continue; }
      await admin.from("eventos").insert({ contato_id: a.id, tipo: "criacao", para: `${a.nome} (esteve no workshop de ${a.data_workshop.split("-").reverse().join("/")})`, usuario_email: ORIGEM_WORKSHOP });
      criados.push({ id: a.id, nome: a.nome, faltando: a.faltando });
    } else {
      const campos = a.para ? { ...a.campos, status_atualizado_em: agora } : a.campos;
      const { error } = await admin.from("contatos").update(campos).eq("id", a.id);
      if (error) { erros.push(`${a.nome}: ${error.message}`); continue; }
      if (a.para) {
        await admin.from("eventos").insert({ contato_id: a.id, tipo: "status", de: a.de, para: a.para, usuario_email: ORIGEM_WORKSHOP });
        mudaramEtapa.push({ nome: a.nome, de: a.de!, para: a.para });
      }
      atualizados++;
    }
  }
  // Quem usou cada cupom (mesmo registro do CSV do admin/dash): alimenta "Convites usados", os convidados dos
  // anfitriões e a lista de anfitriões não identificados. Repetir não duplica.
  const hoje = hojeSP();
  const leads = pessoas.filter((p) => p && typeof p.cupom === "string" && p.cupom.trim()).map((p) => ({
    cupom: p.cupom!.trim(), nome: p.nome, email: p.email || "", whatsapp: p.whatsapp || "",
    empresa_cargo: [p.empresa, p.cargo].filter(Boolean).join(" · "), situacao: p.situacao || "", turma: p.turma || "",
    data_evento: dataDaTurmaWorkshop(p.turma || "", hoje) || "",
    criado_em: quandoDoDash(p.quando || "", hoje) || dataDaTurmaWorkshop(p.turma || "", hoje) || "",
  }));
  const cupons = leads.length ? await registrarLeads(admin, leads, "importacao", ORIGEM_WORKSHOP) : { ok: true as const, usos: 0, convidados: 0, contatos: 0 };
  if (!cupons.ok) erros.push(`cupons: ${"erro" in cupons ? cupons.erro : ""}`);
  else await guardarWhatsappQuestionario(admin, pessoas);
  if (!presencas.ok) erros.push(`presenças: ${presencas.erro}`);
  return { ok: erros.length === 0, criados, atualizados, mudaramEtapa, revisar, cupons, presencas: presencas.ok ? presencas.presencas : 0, erros };
}

// Quem esteve no workshop e ainda não tem ICP sugerido, do workshop mais recente para o mais antigo.
export async function pendentesIcp(admin: SupabaseClient, limite: number) {
  const { data, error } = await admin.from("contatos")
    .select("id, nome, empresa, cargo, email, telefone, data_workshop, tipo, status")
    .is("removido_em", null).not("data_workshop", "is", null).is("icp", null)
    .order("data_workshop", { ascending: false }).limit(limite);
  if (error) throw error;
  return data || [];
}

// Quem tem ICP com cara de parceiro (sugerido como Parceiro, marcado como Parceiro ou 3+ critérios) e ainda está sem o
// gancho da mensagem de parceria: a rotina escreve só o gancho e o momento, sem refazer a pesquisa.
export async function pendentesGancho(admin: SupabaseClient, limite: number) {
  const { data, error } = await admin.from("contatos")
    .select("id, nome, empresa, cargo, email, telefone, data_workshop, tipo, status, icp")
    .is("removido_em", null).not("icp", "is", null).is("icp->>gancho", null)
    .order("data_workshop", { ascending: false, nullsFirst: false }).limit(1000);
  if (error) throw error;
  return (data || []).filter((c) => c.tipo === "Parceiro" || (c.icp as IcpContato)?.perfil === "Parceiro" || icpPontosContato(c.icp as IcpContato) >= 3).slice(0, limite);
}

// Grava a sugestão de ICP. Não sobrescreve o que o Bruno já confirmou.
// Item só com gancho e momento (sem os critérios) completa a mensagem de parceria de quem já tem ICP, mesmo confirmado.
export async function salvarSugestoes(admin: SupabaseClient, sugestoes: Record<string, unknown>[]) {
  const agora = new Date().toISOString();
  let salvos = 0;
  const ignorados: string[] = [];
  for (const s of sugestoes) {
    const id = typeof s.id === "string" ? s.id : "";
    if (!id) continue;
    if (!Object.keys(s).some((k) => k.startsWith("icp_"))) {
      const { data: atual } = await admin.from("contatos").select("icp").eq("id", id).maybeSingle();
      const msg = limparMensagem(s);
      if (!atual?.icp || !msg.gancho) { ignorados.push(id); continue; }
      const { error } = await admin.from("contatos").update({ icp: { ...(atual.icp as IcpContato), ...msg } }).eq("id", id);
      if (error) ignorados.push(id); else salvos++;
      continue;
    }
    const icp = limparSugestao(s, agora);
    const { data, error } = await admin.from("contatos").update({ icp }).eq("id", id).is("icp_confirmado_em", null).select("id");
    if (error || !data?.length) { ignorados.push(id); continue; }
    await admin.from("eventos").insert({ contato_id: id, tipo: "icp", para: `ICP sugerido pela pesquisa`, usuario_email: ORIGEM_WORKSHOP });
    salvos++;
  }
  return { ok: true, salvos, ignorados };
}
