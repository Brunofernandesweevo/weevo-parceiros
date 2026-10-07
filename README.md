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
pela rota de integração do weevoedu.com (`lp-weevo: app/api/integracoes/cupons`, 100% de desconto, 1 uso) e marca
"Cupom criado". Precisa de `CUPONS_API_TOKEN` na Vercel, igual ao `COUPON_CREATE_API_TOKEN` do Railway.
Os códigos mensais dos parceiros nascem com validade até o último dia do mês (a rota não desativa códigos). Sem ela, ou se a chamada falhar, o time recebe a
mensagem para pedir o cupom ao Raí, e na Administração há o botão "Criar no Stripe" para tentar de novo.

## CRM de Parceiros (etapa 2)

Página `/parceiros`, só para Admin e Operação (marcado na Administração). Pontos de contato não veem.

- **Parceiros**: cadastro em 3 passos (quem é, por que é parceiro, regra da parceria). Regra por parceiro:
  frequência, quantidade, desconto, desconto extra (padrão: parceiro 5 por mês a 100%, extra a 50%; cliente que
  indica 3 a 50%, uma vez). Códigos `Convidados_[Base]_NN`, numeração contínua (a landing page nunca reaproveita).
  ICP de 5 critérios obrigatório para ativar parceiro.
- **Cupons**: catálogo único com 3 tipos (Convite ao parceiro `Convidado_Nome_Sobrenome`, Pacote do anfitrião,
  Cortesia Weevo `Cortesia_Nome_Sobrenome` com desconto em % ou R$). Código no padrão; livre só admin, com motivo.
- **Convidados**: funil Convite enviado → Inscrito → Confirmado → Presente/Ausente → Comprou a imersão/Não comprou
  (ou Desistiu, que devolve o código). Régua D-5, D-3, D-2, D-1, D0 e closer com textos prontos.
- **Edições**: ocupação, lista D-2 e relatório D+1 por anfitrião, check-in.
- **Retribuições**: nascem sozinhas quando o indicado compra em até 30 dias da edição: comissão de 20% ou
  1 matrícula da equipe do parceiro. Só o admin aprova e marca como paga/entregue.
- **Painel**: 8 metas do Manual com farol, gatilho de comparecimento, pendências do dia (ROPs) e ranking por presentes.
- Tudo o que muda nas tabelas do CRM entra no histórico (tabela `eventos`, tipos `crm_*`).
- **Convites usados** (botão na tela de Cupons): quem se inscreveu no weevoedu.com com cada código, agrupado por quem
  convidou (convite ao parceiro conta para o ponto de contato; pacote, para o anfitrião; códigos criados fora do
  sistema aparecem à parte). Chega sozinho de dois jeitos: o aviso da landing page (`POST /api/integracao/lp`, que
  grava qualquer código) e a busca a cada 5 minutos em `weevoedu.com/api/integracoes/leads` (também no botão "Atualizar
  convites usados", Admin e Operação; contrato em `docs/integracao-leads-weevoedu.md`, senha `LEADS_API_TOKEN`).
  Reserva: importar o CSV de leads do `weevoedu.com/admin/dash` (botão "Importar CSV"). Repetir não duplica.
  Tabela `usos_cupom` (migração `0010`).

### Integrações

| Rota | Quem chama | Senha |
|---|---|---|
| `POST /api/integracao/lp` | lp-weevo, ao confirmar inscrição com código | `LP_WEBHOOK_TOKEN` |
| `POST /api/integracao/venda` | agente de auditoria (CRM Weevo Conversas) | `AUDITORIA_TOKEN` |
| `GET /api/integracao/convidados` | agente de auditoria | `AUDITORIA_TOKEN` |
| `GET /api/cron/diario` | Vercel Cron, todo dia 7h (Brasília): códigos do mês e revisão de 60 dias | `CRON_SECRET` |
| `GET /api/cron/sincronizar` | agendador do Supabase, a cada 5 minutos (migração `0011`): códigos pendentes e usos dos últimos 3 dias | `CRON_SECRET` |
| `GET weevoedu.com/api/integracoes/leads` | o CRM chama (rotina diária e botão) | `LEADS_API_TOKEN` |

Exemplo de venda: `curl -X POST https://SITE/api/integracao/venda -H "Authorization: Bearer $AUDITORIA_TOKEN"
-H "Content-Type: application/json" -d '{"whatsapp":"84999999999","valor":3997,"data":"2026-10-20"}'`.
Procura o convidado por código, WhatsApp (8 últimos dígitos) ou e-mail; responde 404 se não achar.

## Carteira por usuário

Cada e-mail é ligado a um ponto de contato (`usuarios_autorizados.responsavel`, coluna "Carteira" na Administração).
Quem não é admin nem Operação vê e altera só os contatos da própria carteira (regra no banco: `pode_ver_contato`).

## Segurança

- Sem login, nenhuma tela nem consulta devolve dados (RLS em todas as tabelas).
- Login só com o e-mail, sem verificação (decisão do Raí em 02/10/2026, ciente de que quem souber um e-mail do time entra).
  Só e-mails da tabela `usuarios_autorizados` entram e leem os dados.
- Toda alteração passa por funções no banco que gravam o evento de histórico na mesma transação.
