@AGENTS.md

# CLAUDE.md · Convites de Parceiros Weevo

Especificação completa em `PRD.md`. Projeto separado do CRM da JV (não misturar).

## Como falar com o Raí
- Ele entende de processos comerciais, não de programação. Explique tudo em português simples, sem jargão.
- Peça confirmação antes de apagar ou sobrescrever arquivos ou dados.
- Não use travessões nos textos da interface nem na conversa.

## Regras
- Interface sempre em português do Brasil.
- `seed/` e `referencia/` têm dados pessoais (LGPD): nunca vão para o GitHub. O repositório é privado.
- Chaves só em `.env.local`. A `SUPABASE_SERVICE_ROLE_KEY` é usada só em `npm run seed`, nunca na Vercel.
- Toda escrita no banco passa pelas funções em `supabase/migrations/` (gravam o evento de histórico junto).
- Mudança de estrutura do banco: criar nova migração numerada, nunca editar a 0001 já aplicada.
- Regras de negócio ficam em `src/lib/regras.ts`, com testes em `regras.test.ts` (`npm test`).
- Antes de dizer que algo está pronto, rode e mostre a evidência.
