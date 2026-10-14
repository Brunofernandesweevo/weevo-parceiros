# Integração weevoedu.com ↔ CRM de Parceiros

Para o Vinicius (lp-weevo). Objetivo: todo cupom criado no CRM de Parceiros já existir no weevoedu.com quando o
convidado for usar, e o CRM saber na hora quem usou cada cupom (para contar os convites usados de cada parceiro).

- CRM de Parceiros: `https://weevo-parceiro-atualizado.vercel.app` (Next.js na Vercel, banco Supabase).
- Lado do CRM: **pronto e no ar**. Ele já chama as rotas 1 e 3 a cada 5 minutos e já recebe a rota 2.
- Lado do weevoedu.com: implementar as 3 rotas abaixo.
- As senhas são entregues pelo Bruno em mensagem privada. Nunca colocar em código, planilha, URL ou log.

| # | Rota | Quem chama | Senha (variável no Railway) |
|---|---|---|---|
| 1 | `POST https://weevoedu.com/api/integracoes/cupons` | CRM → weevoedu | `COUPON_CREATE_API_TOKEN` |
| 2 | `POST https://weevo-parceiro-atualizado.vercel.app/api/integracao/lp` | weevoedu → CRM | `CRM_WEBHOOK_TOKEN` |
| 3 | `GET https://weevoedu.com/api/integracoes/leads` | CRM → weevoedu | `LEADS_API_TOKEN` |

Todas usam o cabeçalho `Authorization: Bearer <senha>`, JSON em UTF-8 e HTTPS. Sugestão: comparar a senha em tempo
constante (`crypto.timingSafeEqual`) e, se a variável não estiver configurada no Railway, responder 503 (abaixo).

## Os cupons

O CRM cria quatro tipos. O código é único no sistema todo e nunca é reaproveitado.

| Tipo | Padrão do código | Desconto | Usos |
|---|---|---|---|
| Convite ao parceiro (etapa 1) | `Convidado_Nome_Sobrenome` | 100% | 1 |
| Pacote do anfitrião (convidados de um parceiro) | `Convidados_Base_NN` (ex.: `Convidados_Scopo_03`) | % definido por parceiro | normalmente 1 |
| Cortesia Weevo | `Cortesia_Nome_Sobrenome` | % ou valor em R$ | definido na criação, pode ser ilimitado |
| Cupom do ponto de contato (um por pessoa do time) | `Convidados_Nome_Sobrenome` (ex.: `Convidados_Igor_Freire`) | % (padrão 100%) | normalmente sem limite (`maxUsos: null`), sem validade |

Códigos aceitam letras, números, `_` e `-`, de 3 a 40 caracteres. O CRM compara sem diferenciar maiúscula e
minúscula: o weevoedu.com deve aceitar o código digitado em qualquer caixa.

---

## 1. Criar cupom (CRM → weevoedu)

`POST https://weevoedu.com/api/integracoes/cupons`

O CRM chama na hora em que um cupom é criado e, se falhar, tenta de novo a cada 5 minutos. A rota **só cria**: não
edita nem apaga. Pacotes mensais já nascem com validade até o último dia do mês.

Corpo:

```json
{
  "codigo": "Convidados_Scopo_03",
  "parceiro": "Pacote do anfitrião · Thereza (Grupo Scopo)",
  "tipo": "percent",
  "valor": 100,
  "maxUsos": 1,
  "expiraEm": "2026-10-31T23:59:59-03:00"
}
```

| Campo | Tipo | Regra |
|---|---|---|
| `codigo` | texto | obrigatório, padrão acima |
| `parceiro` | texto (até 500) | rótulo para identificar no painel: "tipo · nome" |
| `tipo` | `"percent"` ou `"valor"` | `percent` = % de desconto; `valor` = desconto em reais |
| `valor` | número | `percent`: 1 a 100. `valor`: em reais, até 797 |
| `maxUsos` | número ou `null` | `null` = sem limite de usos |
| `expiraEm` | data ISO 8601 com fuso, ou `null` | `null` = não expira |

Respostas que o CRM entende:

| HTTP | Corpo | Significado para o CRM |
|---|---|---|
| 201 | `{"cupom":{"promotionCodeId":"promo_..."}}` | criado; guarda o id |
| 409 | qualquer | já existe; conta como criado e não tenta de novo |
| 401 | qualquer | senha errada |
| 503 | `{"error":{"code":"INTEGRATION_UNAVAILABLE","message":"..."}}` | senha não configurada no Railway |
| outro | `{"error":{"code":"...","message":"texto do erro"}}` | falha; o CRM mostra a mensagem e tenta de novo |

Teste:

```bash
curl -X POST https://weevoedu.com/api/integracoes/cupons \
  -H "Authorization: Bearer $COUPON_CREATE_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"codigo":"Cortesia_Teste_Integracao","parceiro":"Cortesia Weevo · Teste","tipo":"percent","valor":100,"maxUsos":1,"expiraEm":"2026-10-31T23:59:59-03:00"}'
```

---

## 2. Avisar inscrição com cupom (weevoedu → CRM)

`POST https://weevo-parceiro-atualizado.vercel.app/api/integracao/lp`

Chamar **na hora** em que uma inscrição for confirmada com cupom (inclusive cupom de 100%, sem pagamento). Se o
pagamento for confirmado depois, pode chamar de novo com a situação atualizada: repetir não duplica.

Corpo:

```json
{
  "evento": "inscricao_confirmada",
  "codigo": "Convidados_Scopo_03",
  "nome": "Fulano Silva",
  "whatsapp": "(84) 99999-9999",
  "email": "fulano@empresa.com",
  "empresa": "Empresa X",
  "cargo": "Sócio / Dono",
  "funcionarios": "11 a 50",
  "data_evento": "2026-10-07",
  "situacao": "Pago",
  "valor_pago": 0
}
```

| Campo | Regra |
|---|---|
| `codigo` | obrigatório; sem ele o CRM ignora |
| `data_evento` | data do workshop no formato AAAA-MM-DD |
| `situacao` | opcional, como no admin/dash ("Inscrito", "Pago"...); padrão "Inscrito" |
| `valor_pago` | opcional, em reais |
| demais | texto como digitado no formulário; vazio se não tiver |

Respostas:

| HTTP | Corpo | O que fazer |
|---|---|---|
| 200 | `{"ok":true,"acao":"convidado_criado" \| "convidado_atualizado" \| "contato" \| "ignorado",...}` | nada |
| 401 | `{"ok":false}` | senha errada |
| 500 | `{"ok":false,"erro":"..."}` | tentar de novo depois (a rota 3 também cobre) |

Sugestão: não travar a inscrição do usuário esperando o CRM. Disparar depois de salvar, com tempo limite de 10
segundos, e só registrar em log se falhar.

Teste:

```bash
curl -X POST https://weevo-parceiro-atualizado.vercel.app/api/integracao/lp \
  -H "Authorization: Bearer $CRM_WEBHOOK_TOKEN" -H "Content-Type: application/json" \
  -d '{"evento":"teste","codigo":"Cortesia_Teste_Integracao","nome":"Teste","email":"teste@weevoedu.com","data_evento":"2026-10-07"}'
```

---

## 3. Listar leads com cupom (CRM → weevoedu)

`GET https://weevoedu.com/api/integracoes/leads?desde=2026-10-04T12:00:00.000Z`

Rede de segurança da rota 2 (site fora do ar, erro de rede). O CRM chama a cada 5 minutos pedindo os últimos 3 dias,
e uma vez por dia pedindo os últimos 60 dias.

- `desde` (ISO 8601): devolver os leads **criados ou atualizados** a partir dessa data. Filtrar no banco: a consulta
  precisa ser leve.
- Pode devolver só os leads que usaram cupom (o CRM ignora os sem cupom de qualquer forma).

Resposta 200:

```json
{
  "leads": [
    {
      "cupom": "Convidados_Scopo_03",
      "nome": "Fulano Silva",
      "email": "fulano@empresa.com",
      "whatsapp": "(84) 99999-9999",
      "empresa": "Empresa X",
      "cargo": "Sócio / Dono",
      "funcionarios": "11 a 50",
      "data_evento": "2026-10-07",
      "situacao": "Pago",
      "valor_pago": 0,
      "criado_em": "2026-10-05T20:00:01.000Z"
    }
  ]
}
```

São os mesmos dados do CSV do `/admin/dash`. Se for mais fácil, também aceita as colunas do CSV como estão
(`empresa_cargo` como "Empresa · Cargo" e `turma` como "07/10") no lugar de `empresa`, `cargo` e `data_evento`.
`valor_pago` pode ser número, texto ou `null`. Se a mesma pessoa aparecer mais de uma vez com o mesmo cupom, o CRM
fica com a linha de `criado_em` mais recente.

Erros:

| HTTP | Corpo |
|---|---|
| 401 | qualquer (senha errada) |
| 503 | `{"error":{"code":"INTEGRATION_UNAVAILABLE"}}` (senha não configurada no Railway) |

Teste:

```bash
curl "https://weevoedu.com/api/integracoes/leads?desde=2026-10-01T00:00:00Z" -H "Authorization: Bearer $LEADS_API_TOKEN"
```

---

## Como confirmar que está tudo ligado

1. Configurar as 3 senhas no Railway e publicar.
2. Avisar o Bruno. Ele cria um cupom de teste no CRM e confere se apareceu no weevoedu.com (rota 1).
3. Fazer uma inscrição de teste com esse cupom. Em até 5 minutos ela aparece em "Convites usados" no CRM (rotas 2 e 3).
