@AGENTS.md

# CLAUDE.md · Convites de Parceiros Weevo

Projeto separado do CRM da JV (não misturar). Leia antes de mudar qualquer coisa:
- `docs/CONTEXTO.md`: por que o sistema existe, regras de negócio e de comunicação. **A seção 13 traz o estado atual** e vence o que vier antes dela.
- `docs/PRD.md`: especificação original da v1 (parte dela foi superada; ver CONTEXTO seção 13).
- `docs/playbook/Playbook-Anfitrioes-Weevo-v4.html`: manual da etapa 2 do canal (anfitriões).
- `docs/guia-operacao-crm-parceiros.md` e `docs/integracao-auditoria.md`: operação do CRM de Parceiros (`/parceiros`) e contrato do agente de auditoria.
- O lp-weevo é de outro dono (Vinicius). Mudanças lá vão em ramificação separada para ele revisar, nunca direto na principal.

## Regras de comunicação (CONTEXTO, item 8)
- Todo texto do sistema: sem travessão, sem "não é X, é Y", sem palavras infladas, sem emoji, sem a palavra "gratuito".
- WhatsApp: `*negrito*` só nos rótulos e no cupom. A Weevo **ensina** IA (nunca "instala"); nunca prometer resultado financeiro.
- Convite da etapa 1: sem pedir indicação; parceria só no fim, de forma sutil.

## Como falar com o Raí
- Ele entende de processos comerciais, não de programação. Explique tudo em português simples, sem jargão.
- Peça confirmação antes de apagar ou sobrescrever arquivos ou dados.
- Não use travessões nos textos da interface nem na conversa.

## Regras
- Interface sempre em português do Brasil.
- `seed/` e `referencia/` têm dados pessoais (LGPD): nunca vão para o GitHub. O repositório é privado.
- Chaves só em `.env.local` e nas variáveis da Vercel. A `SUPABASE_SERVICE_ROLE_KEY` é usada só no servidor
  (`src/app/auth/entrar`, `src/lib/supabase/admin.ts`) e no `npm run seed`. Nunca importar `admin.ts` em componente do navegador.
- Login só com o e-mail, sem verificação: decisão do Raí, já avisado do risco. Não reintroduzir etapas sem ele pedir.
- Toda escrita no banco passa pelas funções em `supabase/migrations/` (gravam o evento de histórico junto).
- Mudança de estrutura do banco: criar nova migração numerada, nunca editar a 0001 já aplicada.
- Regras de negócio ficam em `src/lib/regras.ts`, com testes em `regras.test.ts` (`npm test`).
- Antes de dizer que algo está pronto, rode e mostre a evidência.
