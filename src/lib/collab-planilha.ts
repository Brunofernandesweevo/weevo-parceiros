// Recebe o que o script da planilha "Controle de Parceiros Weevo" manda e grava no CRM novo (só no servidor).
import type { SupabaseClient } from "@supabase/supabase-js";
import { chavePessoa, mesclarLinha, mesmaPessoa, type EtapaId, type LinhaPlanilha } from "./collab";

export type MensagemPlanilha = { forma: string; texto: string; padrao?: boolean | string };
export type EnvioPlanilha = { linhas?: LinhaPlanilha[]; mensagens?: MensagemPlanilha[]; perfis?: Record<string, unknown>[] };

const txt = (v: unknown) => String(v ?? "").trim();
const verdade = (v: unknown) => v === true || /^(true|verdadeiro|sim)$/i.test(txt(v));

// Colunas da aba "Base de perfis" → colunas da tabela collab_perfis.
const COLUNAS_PERFIL: Record<string, string> = {
  "Nome": "nome", "Empresa": "empresa", "Telefone": "telefone", "Perfil": "perfil", "ICP": "icp",
  "Situação do ICP": "situacao_icp", "Segmento": "segmento", "Potencial collab": "potencial_collab",
  "Motivo collab": "motivo_collab", "Resumo": "resumo", "Motivos do ICP": "motivos_icp",
  "Ponto de contato": "ponto_contato", "Excluído": "excluido",
};

export function perfilDaLinha(l: Record<string, unknown>) {
  const chave = txt(l["Chave (últimos 8 dígitos)"]) || chavePessoa(txt(l["Nome"]), txt(l["Telefone"]));
  const p: Record<string, unknown> = { chave, dados: l, atualizado_em: new Date().toISOString() };
  for (const [col, campo] of Object.entries(COLUNAS_PERFIL)) p[campo] = txt(l[col]);
  const nota = parseInt(txt(l["Nota"]), 10);
  p.nota = Number.isFinite(nota) ? nota : null;
  return p;
}

export async function receberPlanilha(admin: SupabaseClient, envio: EnvioPlanilha) {
  const res = { novos: 0, atualizados: 0, mensagens: 0, perfis: 0, erros: [] as string[] };

  // 1) Registro de abordagens
  const linhas = (envio.linhas || []).filter((l) => txt(l?.nome));
  if (linhas.length) {
    const chaves = linhas.map((l) => chavePessoa(txt(l.nome), txt(l.whatsapp || l.whatsapp_extra)));
    const { data: existentes, error } = await admin.from("collab_parceiros").select("id, etapa, chave_planilha, planilha_ultimo").in("chave_planilha", chaves);
    if (error) throw new Error(error.message);
    const porChave = new Map((existentes || []).map((e) => [e.chave_planilha as string, e]));
    // Cards criados no próprio CRM (sem linha da planilha), para não duplicar quem já foi cadastrado à mão.
    let soltos: Record<string, unknown>[] | null = null;
    for (let i = 0; i < linhas.length; i++) {
      const atual = porChave.get(chaves[i]) || null;
      if (!atual) {
        soltos ??= ((await admin.from("collab_parceiros").select("*").is("chave_planilha", null)).data || []) as Record<string, unknown>[];
        const linha = { nome: txt(linhas[i].nome), empresa: txt(linhas[i].empresa), whatsapp: txt(linhas[i].whatsapp || linhas[i].whatsapp_extra) };
        // Só junta com certeza (mesmo WhatsApp ou mesmo nome), e só com a 1ª collab da pessoa.
        const igual: Record<string, unknown> | undefined = soltos.find((c) => !c.repete_de && ["mesmo WhatsApp", "mesmo nome"].includes(
          mesmaPessoa(linha, { nome: txt(c.nome), empresa: txt(c.empresa), whatsapp: txt(c.whatsapp) }) || ""));
        if (igual) {
          // A planilha só preenche o que está vazio no card; o que foi escrito no CRM fica.
          const patch = mesclarLinha({ etapa: igual.etapa as EtapaId, planilha_ultimo: {} }, linhas[i]);
          for (const k of Object.keys(patch)) {
            if (k !== "etapa" && k !== "planilha_ultimo" && igual[k] !== null && igual[k] !== undefined && txt(igual[k]) !== "") delete patch[k];
          }
          const { error: e } = await admin.from("collab_parceiros").update({ ...patch, chave_planilha: chaves[i] }).eq("id", igual.id as string);
          if (e) res.erros.push(`${linhas[i].nome}: ${e.message}`);
          else { res.atualizados++; const usado: Record<string, unknown> = igual; soltos = soltos.filter((c: Record<string, unknown>) => c !== usado); }
          continue;
        }
      }
      const patch = mesclarLinha(atual, linhas[i]);
      if (atual) {
        const { error: e } = await admin.from("collab_parceiros").update(patch).eq("id", atual.id);
        if (e) res.erros.push(`${linhas[i].nome}: ${e.message}`); else res.atualizados++;
      } else {
        const { error: e } = await admin.from("collab_parceiros").insert({ ...patch, chave_planilha: chaves[i], origem: "planilha" });
        if (e) res.erros.push(`${linhas[i].nome}: ${e.message}`); else res.novos++;
      }
    }
  }

  // 2) Mensagens padrão (colunas P, Q e R). A planilha atualiza só o texto; etapa e "padrão" se decidem no sistema
  //    (na planilha várias versões ficam marcadas como padrão ao mesmo tempo).
  const msgs = (envio.mensagens || []).filter((m) => txt(m?.forma) && txt(m?.texto));
  if (msgs.length) {
    const { data: ja } = await admin.from("collab_mensagens").select("forma, texto, etapa, padrao");
    const existe = new Map((ja || []).map((m) => [m.forma as string, m]));
    for (const m of msgs) {
      const forma = txt(m.forma);
      const texto = txt(m.texto);
      const atual = existe.get(forma);
      if (atual && atual.texto === texto) continue;
      const etapa = /continua/i.test(forma) ? "abordado" : "a_abordar";
      const temPadrao = (ja || []).some((x) => x.etapa === etapa && x.padrao);
      const { error: e } = atual
        ? await admin.from("collab_mensagens").update({ texto, atualizado_em: new Date().toISOString() }).eq("forma", forma)
        : await admin.from("collab_mensagens").insert({ forma, texto, etapa, padrao: !temPadrao && verdade(m.padrao), ordem: 50 });
      if (e) res.erros.push(`Mensagem ${forma}: ${e.message}`); else res.mensagens++;
    }
  }

  // 3) Base de perfis (de onde saem as Sugestões)
  const perfis = (envio.perfis || []).map(perfilDaLinha).filter((p) => p.chave);
  const unicos = [...new Map(perfis.map((p) => [p.chave as string, p])).values()];
  for (let i = 0; i < unicos.length; i += 500) {
    const { error: e } = await admin.from("collab_perfis").upsert(unicos.slice(i, i + 500), { onConflict: "chave" });
    if (e) res.erros.push(`Perfis: ${e.message}`); else res.perfis += Math.min(500, unicos.length - i);
  }
  return res;
}
