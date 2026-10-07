# Pedido ao lp-weevo · rota de leads com cupom

Para o Vinicius. O CRM de Parceiros (`https://weevo-parceiros.vercel.app`) precisa saber, sem ninguém baixar CSV,
quem se inscreveu no weevoedu.com usando cada cupom. Hoje essa informação só sai pelo CSV de leads do `/admin/dash`.
O pedido é uma rota só de leitura, no mesmo estilo da `POST /api/integracoes/cupons`.

## Rota

`GET https://weevoedu.com/api/integracoes/leads?desde=2026-08-08T10:00:00.000Z`

- Cabeçalho: `Authorization: Bearer <LEADS_API_TOKEN>` (senha nova, mínimo 32 caracteres, configurada no Railway).
  O Bruno entrega a mesma senha para a Vercel do CRM.
- `desde` (ISO 8601): devolver os leads criados **ou atualizados** a partir dessa data. O CRM pede os últimos 3 dias
  a cada 5 minutos, e os últimos 60 dias uma vez por dia e quando alguém clica em "Atualizar convites usados".
  A consulta precisa ser leve (filtrar pela data no banco).
- Só leads que usaram cupom. Pode devolver todos, o CRM ignora os que vierem sem cupom.

## Resposta 200

```json
{
  "leads": [
    {
      "cupom": "Convidados_Scopo_03",
      "nome": "Fulano Silva",
      "email": "fulano@empresa.com",
      "whatsapp": "(84) 99999-9999",
      "empresa_cargo": "Empresa X · Sócio / Dono",
      "situacao": "Pago",
      "valor_pago": 197.00,
      "turma": "07/10",
      "criado_em": "2026-10-05T20:00:01.000Z"
    }
  ]
}
```

Os campos são as mesmas colunas do CSV do `/admin/dash`. `criado_em` em ISO (com fuso). `valor_pago` pode ser número,
texto ou `null`. Se a mesma pessoa aparecer mais de uma vez com o mesmo cupom, o CRM fica com a linha mais recente.

Se der, mande também (opcionais, ajudam a preencher o convidado do parceiro): `data_evento` (AAAA-MM-DD do workshop),
`empresa`, `cargo` e `funcionarios` separados. Sem eles, o CRM usa `turma` e separa `empresa_cargo` pelo " · ".

## O que já existe e continua valendo

1. **Criação de cupom** (`POST /api/integracoes/cupons`): o CRM cadastra na hora todo cupom que cria (convite ao
   parceiro, cortesia e os códigos dos parceiros), para o convidado já conseguir usar.
2. **Aviso de inscrição** (`POST https://weevo-parceiros.vercel.app/api/integracao/lp`, senha `LP_WEBHOOK_TOKEN`):
   quando alguém confirma inscrição com código, o site avisa o CRM na hora. Corpo:
   `{ evento, codigo, nome, whatsapp, email, empresa, cargo, funcionarios, data_evento, valor_pago }`.
   **Pedido: confirmar que esse aviso está ligado em produção.** A rota de leads acima é a rede de segurança
   para o que o aviso perder (site fora do ar, erro de rede).

## Erros

| HTTP | Corpo | Quando |
|---|---|---|
| 401 | qualquer | Senha errada |
| 503 | `{"error":{"code":"INTEGRATION_UNAVAILABLE"}}` | `LEADS_API_TOKEN` ainda não configurada no Railway |

## Teste

```bash
curl "https://weevoedu.com/api/integracoes/leads?desde=2026-10-01T00:00:00Z" -H "Authorization: Bearer $LEADS_API_TOKEN"
```

Do lado do CRM já está pronto (`src/lib/leads-weevoedu.ts`). Enquanto a rota não existir, o CRM segue funcionando
com o aviso de inscrição (`POST /api/integracao/lp`) e a importação manual do CSV.
