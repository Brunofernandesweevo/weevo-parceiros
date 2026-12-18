// Gera src/lib/pop-collab.ts a partir do POP-COL-001 (.docx), para o CRM novo mostrar o POP com links clicáveis.
// Uso (na pasta do projeto):
//   npx -y -p mammoth@1.8.0 mammoth "POP-COL-001_Workshop_em_Collab.docx" pop.html
//   node scripts/gerar-pop-collab.cjs pop.html src/lib/pop-collab.ts
const fs = require("fs");
let html = fs.readFileSync(process.argv[2], "utf8");
// Links externos abrem em outra aba.
html = html.replace(/<a href="(https?:[^"]+)">/g, '<a href="$1" target="_blank" rel="noopener noreferrer">');
// Seções com âncora: <h1>01  A oferta...</h1> -> id="secao-01"
html = html.replace(/<h1>(\d{2})\s+/g, (m, n) => `<h1 id="secao-${n}">${n}  `);
// Linhas da tabela "As etapas" (1 a 8, mais 5-A e 5-B) com âncora etapa-N e extração por etapa.
const ini = html.indexOf('id="secao-03"');
const fimTab = html.indexOf("</table>", ini);
const tabela = html.slice(ini, fimTab);
const etapas = {};
const novaTabela = tabela.replace(/<tr><td><p>(\d(?:-[A-Z])?)<\/p><\/td>([\s\S]*?)<\/tr>/g, (linha, n, resto) => {
  const tds = [...resto.matchAll(/<td>([\s\S]*?)<\/td>/g)].map((x) => x[1]);
  const txt = (h) => h.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  etapas[n] = { nome: txt(tds[0]), dono: txt(tds[1]), prazo: txt(tds[2]), comoFazer: tds[3].trim(), pronto: txt(tds[4]) };
  return linha.replace("<tr>", `<tr id="etapa-${n}">`);
});
html = html.slice(0, ini) + novaTabela + html.slice(fimTab);
const versao = (html.match(/POP-COL-001\s*·\s*\[([^\]]+)\]/) || [])[1] || "";
const saida = `// POP-COL-001 Workshop em Collab, convertido do .docx (${versao}). Gerado: não editar à mão.
// Para atualizar: converter o .docx novo com mammoth e rodar o gerador (scripts/gerar-pop-collab.cjs).
// Conteúdo fixo e confiável (vem do POP aprovado), mostrado com dangerouslySetInnerHTML.

export const POP_VERSAO = ${JSON.stringify(versao)};

export type PopEtapa = { nome: string; dono: string; prazo: string; comoFazer: string; pronto: string };
export const POP_ETAPAS: Record<string, PopEtapa> = ${JSON.stringify(etapas, null, 2)};

export const POP_HTML = ${JSON.stringify(html)};
`;
fs.writeFileSync(process.argv[3], saida);
console.log("versão:", versao, "| etapas:", Object.keys(etapas).join(","), "| âncoras seção:", (html.match(/id="secao-/g) || []).length);
for (const [n, e] of Object.entries(etapas)) console.log(n, e.nome, "| links:", (e.comoFazer.match(/<a /g) || []).length);
