// Envios nos grupos do WhatsApp na reta final do Workshop em Collab (pedido do Márcio, 15/12/2026).
// Cada envio é uma imagem com a mensagem. O de D-0 é o texto que o Márcio já usa, com os emojis dele;
// os de D-7 e D-1 seguem o mesmo modelo. A imagem é anexada em cada card (ImagemEnvio.tsx).
import { diasAte, horaInicio, type EtapaId, type Parceiro } from "./collab";
import { diasEntre } from "./collab-prazos";

export type Envio = { id: "img_d7" | "img_d1" | "img_d0"; dia: 7 | 1 | 0; imagem: string; grupo: string; montar: (p: Parceiro, dias: number) => string };

const local = "📍 Sede da Weevo: R. Lafayete Lamartine, 1945, Candelária, Natal/RN";
const questionario = `📝 Antes de chegar, responda o questionário rápido. Com ele a gente prepara o workshop em cima do que a sua empresa vive hoje:
https://weevoedu.com/questionario`;
// Sem empresa ou hora no card, fica o aviso entre colchetes para ninguém mandar sem perceber.
const empresa = (p: Parceiro) => p.empresa.trim() || "[NOME DA EMPRESA]";
const hora = (p: Parceiro) => horaInicio(p) || "[HORA]";
const diaMes = (p: Parceiro) => (p.data_collab ? p.data_collab.slice(5, 10).split("-").reverse().join("/") : "[DATA]");

// id: o mesmo do passo no checklist do card (collab.ts). Marcar num lugar marca no outro.
export const ENVIOS: Envio[] = [
  { id: "img_d7", dia: 7, imagem: "Faltam 7 dias", grupo: "grupo só com o parceiro", montar: (p, dias) => `Faltam ${dias} dias! ⏰

O Workshop Gestão com IA, da Weevo em parceria com a ${empresa(p)}, acontece no dia ${diaMes(p)}, às ${hora(p)}.

${local}

Hoje é um bom dia para lembrar os seus convidados. O modelo de lembrete está no kit que a gente mandou.` },
  { id: "img_d1", dia: 1, imagem: "É amanhã", grupo: "grupo com os inscritos", montar: (p) => `É amanhã! ⏰

O Workshop Gestão com IA, da Weevo em parceria com a ${empresa(p)}, começa amanhã às ${hora(p)}.

${local}
💻 Traga o notebook carregado

${questionario}

Até amanhã!` },
  { id: "img_d0", dia: 0, imagem: "É hoje", grupo: "grupo com os inscritos", montar: (p) => `É hoje! ⏰

O Workshop Gestão com IA, da Weevo em parceria com a ${empresa(p)}, começa hoje às ${hora(p)}.

${local}
💻 Traga o notebook carregado

${questionario}

Até daqui a pouco!` },
];
// Imagem anexada: uma por card e por envio. O arquivo novo nunca reaproveita o nome do antigo.
export const chaveDaImagem = (cardId: string, envio: Envio["id"]) => `imagem_${cardId}_${envio}`;
export const caminhoDaImagem = (cardId: string, envio: Envio["id"], quando: number) => `collab/${cardId}/${envio}-${quando}.png`;
export const ETAPAS_COM_ENVIO: EtapaId[] = ["acordo", "kit", "presenca", "workshop"];

// Texto pronto. No D-7 atrasado, o número de dias acompanha a data (mínimo 2: com 1 já é o "É amanhã").
export function textoDoEnvio(e: Envio, p: Parceiro, agora = new Date()) {
  const faltam = p.data_collab ? diasAte(p.data_collab, agora) : e.dia;
  return e.montar(p, faltam >= 2 && faltam < 7 ? faltam : 7);
}

// O que enviar hoje. O de D-7 que ficou para trás continua na lista até D-2; "É amanhã" e "É hoje" só valem no dia.
export function enviosDoDia(lista: Parceiro[], hoje: string): { e: Envio; p: Parceiro; feito: boolean; dias: number }[] {
  return lista.flatMap((p) => {
    if (!p.data_collab || !ETAPAS_COM_ENVIO.includes(p.etapa)) return [];
    const dias = diasEntre(hoje, p.data_collab);
    const e = ENVIOS.find((x) => x.dia === (dias >= 2 && dias <= 7 ? 7 : dias));
    const feito = !!e && !!p.checklist?.[e.id];
    return e && !(feito && dias !== e.dia) ? [{ e, p, feito, dias }] : [];
  }).sort((a, b) => a.dias - b.dias || a.p.nome.localeCompare(b.p.nome));
}
