# Convites de Parceiros Weevo

CRM de parceiros da Weevo: cada ponto de contato filtra os próprios contatos, copia o convite personalizado para o WhatsApp
e registra o andamento. Contexto de negócio em [docs/CONTEXTO.md](docs/CONTEXTO.md) (a seção 13 traz o estado atual). Especificação original em [docs/PRD.md](docs/PRD.md).

Stack: Next.js 16 (App Router) + Supabase (Postgres, Auth, Storage, Realtime) + Vercel.

## Estrutura

| Pasta | O que tem |
|---|---|
| `src/lib/regras.ts` | Regras de negócio (filtros, ordenação, mensagens, cupom, exportação). Testadas em `regras.test.ts`. |
| `src/components/Convites.tsx` | A tela principal. |
| `src/components/Admin.tsx` | Tela de administração (e-mails autorizados e responsáveis). |
| `supabase/migrations/` | Estrutura do banco, regras de acesso (RLS) e funções de gravação com histórico. |
| `scripts/seed.ts` | Carga inicial dos contatos, com conferência dos números do PRD. |
| `seed/`, `referencia/` | Dados pessoais. **Ficam só no computador, nunca vão para o GitHub** (estão no `.gitignore`). |

## Como rodar do zero

1. Criar um projeto no Supabase e aplicar `supabase/migrations/0001_inicial.sql` (SQL Editor).
2. Copiar `.env.example` para `.env.local` e preencher as chaves (Project Settings > API Keys).
3. `npm install`
4. `npm run seed` para carregar os contatos (precisa da pasta `seed/`).
5. `npm run dev` e abrir http://localhost:3000


## Testes

`npm test` roda as verificações das regras de negócio (inclui os critérios de aceite 3, 4, 7, 8 e 10 do PRD).

## Deploy na Vercel

Importar o repositório e configurar `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e
`SUPABASE_SERVICE_ROLE_KEY`. A chave secreta é lida só no servidor (rota de login) e nunca vai ao navegador.

## Cupom automático

Ao cadastrar uma indicação, o sistema chama `POST /api/cupons/gerar`, que cria o código promocional no Stripe
pela rota do weevoedu.com (`lp-weevo: app/api/cupom/admin`, ação `criar`, 100% de desconto, 1 uso) e marca
"Cupom criado". Precisa de `CUPONS_ADMIN_SENHA` na Vercel. Sem ela, ou se a chamada falhar, o time recebe a
mensagem para pedir o cupom ao Raí, e na Administração há o botão "Criar no Stripe" para tentar de novo.

## Segurança

- Sem login, nenhuma tela nem consulta devolve dados (RLS em todas as tabelas).
- Login só com o e-mail, sem verificação (decisão do Raí em 02/10/2026, ciente de que quem souber um e-mail do time entra).
  Só e-mails da tabela `usuarios_autorizados` entram e leem os dados.
- Toda alteração passa por funções no banco que gravam o evento de histórico na mesma transação.
