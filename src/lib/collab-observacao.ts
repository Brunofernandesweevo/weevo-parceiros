// Cupom e landing page que o time escreveu na Observação do card (antes de usar os campos próprios).
// Usado só pelo script scripts/collab-observacao.ts, que mostra a lista e só grava com --gravar.

// "cupom CONVIDADO_NTW", "Cupom: convidado_ntw" → "CONVIDADO_NTW". Precisa de letra e de pelo menos 3 caracteres.
const CUPOM = /\bcupom\b\s*[:=-]?\s*([A-Za-z0-9_-]{3,60})/gi;
// "weevoedu.com/ntw", "https://www.weevoedu.com/ntw/" → "weevoedu.com/ntw". Páginas do próprio site não contam.
const LP = /(?:https?:\/\/)?(?:www\.)?weevoedu\.com\/([A-Za-z0-9_-]+)/gi;
const NAO_E_LP = new Set(["cupom", "questionario", "workshop", "plataforma", "imersao", "blog", "login"]);
const PALAVRAS = new Set(["do", "da", "de", "para", "com", "no", "na", "ativo", "criado", "pronto", "ainda", "nao", "não"]);

export type Achado = { cupom: string | null; lp: string | null; cupons: string[]; lps: string[] };

export function acharNaObservacao(obs: string): Achado {
  const cupons = [...new Set([...(obs || "").matchAll(CUPOM)].map((m) => m[1]).filter((c) => /[A-Za-z]/.test(c) && !PALAVRAS.has(c.toLowerCase())).map((c) => c.toUpperCase()))];
  const lps = [...new Set([...(obs || "").matchAll(LP)].map((m) => m[1].toLowerCase()).filter((s) => !NAO_E_LP.has(s)).map((s) => `weevoedu.com/${s}`))];
  // Mais de um valor: não escolhe sozinho (aparece na lista para alguém decidir).
  return { cupom: cupons.length === 1 ? cupons[0] : null, lp: lps.length === 1 ? lps[0] : null, cupons, lps };
}

export type Linha = { id: string; nome: string; empresa: string; observacao: string; cupom: string; lp_url: string };
export type Proposta = { id: string; nome: string; campo: "cupom" | "lp_url"; atual: string; achado: string[]; vai: string | null; motivo: string };

// O que o script faria em cada card. vai = valor a gravar (só em campo vazio); null = não grava, com o motivo.
export function propostas(linhas: Linha[]): Proposta[] {
  const out: Proposta[] = [];
  for (const l of linhas) {
    const a = acharNaObservacao(l.observacao);
    const nome = l.empresa ? `${l.nome} · ${l.empresa}` : l.nome;
    for (const [campo, lista, unico] of [["cupom", a.cupons, a.cupom], ["lp_url", a.lps, a.lp]] as const) {
      if (!lista.length) continue;
      const atual = (l[campo] || "").trim();
      const igual = atual && unico && atual.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") === unico.toLowerCase();
      const motivo = igual ? "já está no campo" : atual ? "o campo já tem outro valor: não sobrescreve" : !unico ? "mais de um valor na Observação: escolha à mão" : "campo vazio: vai preencher";
      out.push({ id: l.id, nome, campo, atual, achado: lista, vai: !atual && unico ? unico : null, motivo });
    }
  }
  return out;
}
