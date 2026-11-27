// Script da planilha "Controle de Parceiros Weevo" → CRM novo do Workshop em Collab (/collab).
// Quem ainda mexe na planilha continua atualizando o sistema: ao editar o Registro de abordagens
// (aba Workshop em Collab), a linha vai para o CRM novo. O menu "CRM novo" manda tudo de uma vez,
// inclusive a Base de perfis (de onde saem as Sugestões).
//
// Como instalar (uma vez só):
// 1. Na planilha: Extensões > Apps Script. Crie um arquivo novo (+ > Script) chamado CrmNovo e cole este texto inteiro.
//    Não apague os outros arquivos: eles têm as automações das abas Hoje e 4. Segunda fase.
// 2. Troque COLE_AQUI_A_SENHA pela senha COLLAB_PLANILHA_TOKEN (a mesma das variáveis da Vercel).
// 3. Salve (ícone de disquete). Volte para a planilha e recarregue a página.
// 4. Menu "CRM novo" > "Ativar envio automático". O Google pede permissão: aceite com a sua conta.
// 5. Menu "CRM novo" > "Enviar tudo agora". Aparece um resumo do que entrou.
//
// A planilha só manda dados para o sistema. O sistema não escreve na planilha.

const CRM_URL = "https://weevo-parceiro-atualizado.vercel.app/api/integracao/planilha-collab";
const CRM_SENHA = "COLE_AQUI_A_SENHA";
const ABA_COLLAB = "Workshop em Collab";
const ABA_PERFIS = "Base de perfis";

function onOpen() {
  SpreadsheetApp.getUi().createMenu("CRM novo")
    .addItem("Enviar tudo agora", "enviarTudo")
    .addItem("Ativar envio automático", "ativarAutomatico")
    .addToUi();
}

// Acha a linha de cabeçalho do Registro (coluna A = "Nome" e coluna B = "Forma de abordagem").
function cabecalhoRegistro_(aba) {
  const a = aba.getRange(1, 1, aba.getLastRow(), 2).getDisplayValues();
  for (let i = 0; i < a.length; i++) if (a[i][0] === "Nome" && a[i][1] === "Forma de abordagem") return i + 1;
  throw new Error("Não achei o cabeçalho do Registro de abordagens na aba " + ABA_COLLAB);
}

function lerCollab_() {
  const aba = SpreadsheetApp.getActive().getSheetByName(ABA_COLLAB);
  const cab = cabecalhoRegistro_(aba);
  const n = aba.getLastRow() - cab;
  const linhas = [], mensagens = [];
  if (n <= 0) return { linhas, mensagens, cab };
  const v = aba.getRange(cab + 1, 1, n, 18).getDisplayValues();
  for (const r of v) {
    if (r[0].trim()) linhas.push({
      nome: r[0], forma: r[1], quem: r[2], empresa: r[3], whatsapp: r[4], abordado: r[7], abordado_em: r[8],
      resposta: r[9], data_collab: r[10], observacao: r[11], whatsapp_extra: r[12], segmento: r[13], por_que: r[14],
    });
    if (r[15].trim() && r[16].trim()) mensagens.push({ forma: r[15], texto: r[16], padrao: r[17] });
  }
  return { linhas, mensagens, cab };
}

function lerPerfis_() {
  const aba = SpreadsheetApp.getActive().getSheetByName(ABA_PERFIS);
  const v = aba.getDataRange().getDisplayValues();
  const cab = v[0];
  return v.slice(1).filter((r) => r[1].trim()).map((r) => {
    const o = {};
    cab.forEach((c, i) => { if (c) o[c] = r[i]; });
    return o;
  });
}

function enviar_(corpo) {
  const r = UrlFetchApp.fetch(CRM_URL, {
    method: "post", contentType: "application/json", muteHttpExceptions: true,
    headers: { Authorization: "Bearer " + CRM_SENHA }, payload: JSON.stringify(corpo),
  });
  return { codigo: r.getResponseCode(), resposta: r.getContentText() };
}

function enviarTudo() {
  const c = lerCollab_();
  const r = enviar_({ linhas: c.linhas, mensagens: c.mensagens, perfis: lerPerfis_() });
  let msg = "Resposta do CRM (" + r.codigo + "): " + r.resposta;
  try {
    const j = JSON.parse(r.resposta);
    msg = r.codigo === 200
      ? "Enviado. Novos: " + j.novos + " · Atualizados: " + j.atualizados + " · Mensagens: " + j.mensagens + " · Perfis: " + j.perfis +
        (j.erros && j.erros.length ? "\n\nAvisos:\n" + j.erros.join("\n") : "")
      : "O CRM recusou (" + r.codigo + "): " + (j.erro || r.resposta);
  } catch (e) {}
  SpreadsheetApp.getUi().alert(msg);
}

// Chamado a cada edição (gatilho instalado por ativarAutomatico): manda o Registro e as mensagens.
function aoEditar(e) {
  if (!e || !e.range || e.range.getSheet().getName() !== ABA_COLLAB) return;
  const c = lerCollab_();
  if (e.range.getLastRow() <= c.cab) return;
  enviar_({ linhas: c.linhas, mensagens: c.mensagens });
}

// Base de perfis muda menos: vai uma vez por dia, de madrugada.
function enviarPerfis() {
  enviar_({ perfis: lerPerfis_() });
}

function ativarAutomatico() {
  // Só troca os gatilhos deste arquivo; os das outras automações da planilha ficam como estão.
  for (const t of ScriptApp.getProjectTriggers()) {
    if (["aoEditar", "enviarPerfis"].includes(t.getHandlerFunction())) ScriptApp.deleteTrigger(t);
  }
  ScriptApp.newTrigger("aoEditar").forSpreadsheet(SpreadsheetApp.getActive()).onEdit().create();
  ScriptApp.newTrigger("enviarPerfis").timeBased().everyDays(1).atHour(5).create();
  SpreadsheetApp.getUi().alert("Pronto. Cada edição no Registro da aba " + ABA_COLLAB + " vai para o CRM novo, e a Base de perfis vai todo dia às 5h.");
}
