# Integração do agente de auditoria · CRM de Parceiros

Contrato para o agente que roda todo dia, confere as vendas da imersão no **CRM Weevo Conversas** e atualiza o
CRM de Parceiros. Base: `https://weevo-parceiro-atualizado.vercel.app`.

## Autenticação

Todas as chamadas levam o cabeçalho `Authorization: Bearer <AUDITORIA_TOKEN>`.
O token é entregue pelo Raí por canal seguro. Nunca colocar em código, planilha, URL ou log.
Sem o token certo, a resposta é `401 {"ok": false}`.

## 1. Listar quem conferir

`GET /api/integracao/convidados`

Padrão: convidados que já foram ao workshop (etapas Presente, Não comprou, Comprou a imersão).
Filtro opcional: `?etapa=Presente`.

```json
{
  "ok": true,
  "convidados": [
    {
      "id": "uuid",
      "nome": "Fulano Silva",
      "whatsapp": "(84) 99999-9999",
      "email": "fulano@empresa.com",
      "empresa": "Empresa X",
      "codigo": "Convidados_Scopo_03",
      "etapa": "Presente",
      "comprou_em": null,
      "valor_imersao": null,
      "anfitriao": "Thereza (Grupo Scopo)",
      "edicao": "2026-10-07"
    }
  ]
}
```

## 2. Registrar uma venda

`POST /api/integracao/venda` com `Content-Type: application/json`

```json
{ "whatsapp": "84999999999", "valor": 3997, "data": "2026-10-20" }
```

- Identificação, nessa ordem: `codigo`, `whatsapp` (compara os 8 últimos dígitos, qualquer formato) ou `email`.
- `valor` em reais (opcional; padrão R$ 3.997). `data` no formato AAAA-MM-DD (opcional; padrão hoje).
- A comissão do parceiro é criada sozinha (20%, se a compra for em até 30 dias da edição e o anfitrião escolheu a opção 1).

Respostas:

| HTTP | Corpo | O que fazer |
|---|---|---|
| 200 | `{"ok":true,"convidado_id":"...","ja_estava":false,"comissao":{"valor":799,"status":"prevista"}}` | Venda registrada |
| 200 | `{"ok":true,...,"ja_estava":true}` | Já estava registrada. Pode repetir sem medo (idempotente) |
| 404 | `{"ok":false,"motivo":"nao_encontrado"}` | Comprador não é convidado de anfitrião. Não é erro |
| 401 | `{"ok":false}` | Token errado |
| 500 | `{"ok":false,"erro":"..."}` | Tentar de novo mais tarde |

Exemplo:

```bash
curl -X POST https://weevo-parceiro-atualizado.vercel.app/api/integracao/venda \
  -H "Authorization: Bearer $AUDITORIA_TOKEN" -H "Content-Type: application/json" \
  -d '{"whatsapp":"84999999999","valor":3997,"data":"2026-10-20"}'
```

## Sugestão de rotina do agente

1. Buscar no CRM Weevo Conversas as vendas de imersão dos últimos 45 dias.
2. Para cada venda, chamar `POST /venda` com WhatsApp, valor e data. Repetir não duplica.
3. Chamar `GET /convidados?etapa=Presente` e listar quem foi ao workshop há mais de 7 dias sem compra registrada,
   para o closer conferir.
4. Mandar ao Raí um resumo: vendas novas, já registradas, não encontradas e falhas.
