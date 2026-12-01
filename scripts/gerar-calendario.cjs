// Gera src/lib/calendario-html.ts a partir do "Calendário de Workshops Weevo.html", para a aba Calendário do CRM novo.
// Uso (na pasta do projeto): node scripts/gerar-calendario.cjs "C:/Users/.../Calendário de Workshops Weevo.html"
// O arquivo é servido como está; só o logo é escondido, porque a aba já fica dentro do CRM, que tem o logo no topo.
const fs = require("fs");
const origem = process.argv[2];
if (!origem) throw new Error("Informe o caminho do .html do calendário");
let html = fs.readFileSync(origem, "utf8");
const ajuste = "<style>/* Dentro do CRM novo (aba Calendário) */ .logo{display:none}</style>";
if (!html.includes("</head>")) throw new Error("HTML sem </head>");
html = html.replace("</head>", ajuste + "\n</head>");
const saida = `// Calendário de Workshops Weevo (HTML do Bruno), servido na aba Calendário do CRM novo. Gerado: não editar à mão.
// Para atualizar: node scripts/gerar-calendario.cjs "<caminho do .html>"
// As alterações feitas no calendário ficam no navegador de quem usa (localStorage "weevo-workshops-v2").
export const CALENDARIO_HTML = ${JSON.stringify(html)};
`;
fs.writeFileSync("src/lib/calendario-html.ts", saida);
console.log("ok:", html.length, "caracteres");
