# Convites de Parceiros Weevo

CRM de parceiros da Weevo: cada ponto de contato filtra os próprios contatos, copia o convite personalizado para o WhatsApp
e registra o andamento. Especificação completa em [PRD.md](PRD.md).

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

No Supabase, em Authentication > URL Configuration, cadastrar o endereço do site (ex.: `https://convites.vercel.app`)
como Site URL e incluir `http://localhost:3000/**` e `https://SEU-SITE/**` em Redirect URLs.

## Testes

`npm test` roda as verificações das regras de negócio (inclui os critérios de aceite 3, 4, 7, 8 e 10 do PRD).

## Deploy na Vercel

Importar o repositório e configurar só `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
A `SUPABASE_SERVICE_ROLE_KEY` é usada apenas no script de carga e nunca deve ir para a Vercel.

## Segurança

- Sem login, nenhuma tela nem consulta devolve dados (RLS em todas as tabelas).
- Só e-mails da tabela `usuarios_autorizados` conseguem criar conta e ler os dados.
- Toda alteração passa por funções no banco que gravam o evento de histórico na mesma transação.
