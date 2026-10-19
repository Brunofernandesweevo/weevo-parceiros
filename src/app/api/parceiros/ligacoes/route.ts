import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { codigosNaoIdentificados, criarClassificador, origemDoCodigo, soUsoProprio, type CodigoExterno } from "@/lib/usos-cupom";
import { donosDosCodigos, registrosDoSite, sugestoesParaTodos } from "@/lib/ligar-dados";
import type { Codigo, CupomAnfitriao, CupomAvulso, CupomPonto } from "@/lib/parceiros";
import type { Lead, Presenca } from "@/lib/turmas";

// Dados ligados para os cards de Convites e do Funil (só Admin e Operação, que veem tudo):
// - donos: contato que é o dono provável de um código não identificado, com o selo e o texto do cadastro;
// - sugestoes: dado que falta (WhatsApp, e-mail, empresa, cargo, nome) achado no admin do site ou no questionário;
// - time: quem parece ser do time Weevo/Grupo SB.
// Só lê: nada é gravado aqui.

type ContatoL = {
  id: string; nome: string; empresa: string; telefone: string; email: string; cargo: string; tipo: string; status: string; cupom: string | null;
  ponto_contato: string; veio_workshop: boolean; data_workshop: string | null; removido_em: string | null; do_time?: boolean; juntado_a?: string | null;
};

async function todos<T>(sb: SupabaseClient, tabela: string, colunas: string, ordem: string): Promise<T[]> {
  const out: T[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb.from(tabela).select(colunas).order(ordem).range(de, de + 999);
    if (error) throw new Error(`${tabela}: ${error.message}`);
    out.push(...((data as T[]) || []));
    if (!data || data.length < 1000) return out;
  }
}

export async function GET() {
  const supabase = await criarClienteServidor();
  const { data: veTudo } = await supabase.rpc("ve_tudo");
  if (!veTudo) return NextResponse.json({ ok: false, erro: "sem_permissao" }, { status: 401 });

  const admin = criarClienteAdmin();
  try {
    const colsContato = "id, nome, empresa, telefone, email, cargo, tipo, status, cupom, ponto_contato, veio_workshop, data_workshop, removido_em";
    const [contatos, anfitrioes, codigos, avulsos, cuponsPonto, cuponsAnfitriao, externos, usos, presencas, resp] = await Promise.all([
      todos<ContatoL>(admin, "contatos", `${colsContato}, do_time, juntado_a`, "id").catch(() => todos<ContatoL>(admin, "contatos", colsContato, "id")),
      todos<{ contato_id: string }>(admin, "anfitrioes", "contato_id", "contato_id"),
      todos<Codigo>(admin, "codigos", "codigo, anfitriao_id", "codigo"),
      todos<CupomAvulso>(admin, "cupons_avulsos", "codigo, nome, empresa", "codigo"),
      todos<CupomPonto>(admin, "cupons_ponto", "codigo, ponto_contato, contato_id", "codigo").catch(() => []),
      todos<CupomAnfitriao>(admin, "cupons_anfitriao", "codigo, anfitriao_id", "codigo").catch(() => []),
      todos<CodigoExterno>(admin, "codigos_externos", "*", "codigo").catch(() => []),
      todos<Lead & { email: string; empresa: string; situacao: string; whatsapp_questionario?: string }>(admin, "usos_cupom",
        "chave, codigo, nome, email, whatsapp, whatsapp_questionario, empresa, situacao, turma, usado_em", "id"),
      todos<Presenca>(admin, "presencas", "data, nome, whatsapp, email, fonte", "id").catch(() => []),
      todos<{ nome: string }>(admin, "responsaveis", "nome", "nome"),
    ]);
    const porId = new Map(contatos.map((c) => [c.id, c]));
    const nomeDe = (id: string) => { const c = porId.get(id); return c ? c.nome + (c.empresa ? ` (${c.empresa})` : "") : id; };
    const responsaveis = resp.map((r) => r.nome);
    const idsAnfitriao = new Set(anfitrioes.map((a) => a.contato_id));
    const origem = origemDoCodigo(contatos, codigos, avulsos, nomeDe, cuponsPonto, cuponsAnfitriao);
    const classificar = criarClassificador({ contatos, anfitrioes: idsAnfitriao, responsaveis, origem });
    const pendentes = codigosNaoIdentificados(usos.map((u) => ({ ...u, empresa: u.empresa || "", situacao: u.situacao || "" })), origem, externos, classificar)
      .filter((l) => !l.resolvido && !soUsoProprio(l));
    const { cards } = donosDosCodigos(pendentes, { contatos, anfitrioes: idsAnfitriao, responsaveis, usos, presencas });
    const { sugestoes, time } = sugestoesParaTodos(contatos, registrosDoSite(usos, presencas));
    return NextResponse.json({ ok: true, donos: cards, sugestoes, time });
  } catch (e) {
    return NextResponse.json({ ok: false, erro: (e as Error).message }, { status: 500 });
  }
}
