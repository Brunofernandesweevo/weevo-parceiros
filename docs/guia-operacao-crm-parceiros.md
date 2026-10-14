# Guia de operação · CRM de Parceiros

Para quem opera o canal de anfitriões (perfil **Operação**). Endereço: `https://weevo-parceiro-atualizado.vercel.app/parceiros`.
Base: Manual Anfitriões v4 (`docs/playbook/`). Quem aprova comissão é o admin (Raí).

## Os programas e os tipos de cupom

| Programa | Quem | Regra padrão (editável por parceiro) | Código |
|---|---|---|---|
| Parceiro | Profissional que atende donos de empresa (contador, advogado, agência...) | Até 5 cortesias de 100% por mês, 1 uso cada. Passou disso: códigos extras de 50% | `Convidados_Empresa_01`, `_02`... (a numeração nunca se repete entre meses) |
| Cliente que indica | Cliente que presenteia outros clientes | 3 presentes de 50%, uma vez só | `Convidados_Nome_01`... |

Nunca use "Amigos" em código. É sempre "convidado de fulano".

| Tipo de cupom (aba Cupons) | Para quem | Código | Desconto |
|---|---|---|---|
| Convite ao parceiro | Potencial parceiro conhecer o workshop | `Convidado_Nome_Sobrenome` | 100%, 1 uso |
| Pacote do anfitrião | Clientes do parceiro (ou do cliente que indica) | `Convidados_Empresa_NN` | Pela regra do parceiro |
| Cortesia Weevo | Cliente final, sem parceiro no meio | `Cortesia_Nome_Sobrenome` | 100%, 50% ou livre (em % ou R$) |
| Cupom do ponto de contato | Quem o ponto de contato quiser convidar (criado na aba Parceiros > Pontos de contato > "Criar cupom") | `Convidados_Nome_Sobrenome` (um só por pessoa) | 100% (editável), sem limite de usos (ou com limite), sem validade |

O código é sempre gerado no padrão a partir do nome. Código livre só o admin cria, e precisa de motivo.
Códigos do mês valem até o último dia do mês. Os livres expiram na virada; os usados ficam no histórico.

## Rotina

**Todo dia: aba Painel > Pendências de hoje.** É a lista do que fazer, já em ordem (atrasadas primeiro):
códigos do mês, lembrete único do dia 3, conferir cargo, toques da régua, lista D-2, check-in, relatório D+1,
closer em 48h e comissões. Clique em "Abrir" para ir direto à aba certa.

**1º dia útil do mês (automático às 7h):** o sistema gera o pacote de cada parceiro ativo, pela regra dele, e cria na landing page.
Você só copia o **kit do mês** na ficha de cada anfitrião (aba Parceiros > clique no nome > "Copiar kit")
e manda para ele no WhatsApp.

**Dia 3:** para quem ainda não usou nenhum convite, um lembrete só. Nunca mais que um (5 é teto, não meta).

## Aba Parceiros

Duas seções:

- **Pontos de contato:** cada pessoa do time, com quem ela convidou (contatos da carteira que receberam cupom ou
  aceitaram o convite, mais quem usou o cupom dela), quantos usaram o cupom e quantos foram ao workshop.
  Quem levou alguém ao workshop mais recente fica no topo. Clique na linha para ver os convidados; marque quem entra
  no agradecimento e use **"Agradecer"** para mandar uma mensagem só, com todos. **"Criar cupom"** cria **um cupom
  só** no nome dela (`Convidados_Igor_Freire`), usado por todos que ela convidar. Ele vai na hora para o weevoedu.com;
  enquanto a criação automática não estiver ligada, o CRM mostra os campos para criar à mão em weevoedu.com/cupom.
  Quando alguém se inscreve com ele, o CRM acha a pessoa (telefone, e-mail ou nome na carteira; se não achar,
  cadastra na carteira do ponto de contato) e a leva para "Se inscreveu no workshop".
  **Código diferente:** se alguém usou um código que não é de ninguém no sistema mas tem o nome do ponto de contato
  (ex.: `Convidados_Igor_Freire_01`), a pessoa aparece com o alerta "código diferente".
  **Período:** o filtro (este mês, mês passado, 30 ou 90 dias, este ano ou datas escolhidas) mostra quantos
  convidados cada um teve no período, pela data do workshop ou, sem ela, pelo dia em que usou o cupom.
- **Anfitriões:** os parceiros cadastrados, também do mais recente para o mais antigo (pelo último convidado
  presente). A seta abre os convidados com a mesma escolha para o agradecimento; clicar na linha abre a ficha.

**"Anfitrião ativo" só pelo cadastro.** No Funil, levar alguém para essa etapa abre o cadastro de parceiro (ou a
ficha, se já for cadastrado). A etapa muda sozinha quando o parceiro fica Ativo. Na página de Convites a escolha
manual dessa etapa é recusada.

Datas antigas: o histórico de quem foi ao workshop foi marcado de uma vez em 09/10/2026, sem a data de cada turma.
Para esses, a data mostrada é a da marcação. As novas vêm da turma do weevoedu.com (ou do dia em que a etapa mudou).

## Participantes do workshop (aba Funil)

Depois de cada turma, a rotina pós-workshop (tarefa agendada no Cowork às 9h30) faz três coisas sozinha:

1. **Avança as etapas** de quem já está no CRM (nunca volta etapa nem mexe nas saídas).
2. **Cadastra quem esteve no workshop** (presença confirmada: entrou na sala ou foi marcado como presente) e ainda
   não estava no CRM, na carteira do Bruno Fernandes, com nome, WhatsApp, e-mail, empresa, cargo e data do workshop.
   Se faltar nome completo, WhatsApp ou empresa, a pessoa fica na coluna **"Faltam dados"**: clique em
   "Completar dados" no card.
3. **Pesquisa o ICP** de cada participante e deixa como sugestão. O card mostra "ICP 3/5 · confirmar": clique,
   leia o resumo e as fontes, corrija o que precisar e clique em **"Confirmar ICP"**.

No Funil, cada card de quem esteve no workshop mostra a data em destaque (verde até 7 dias, amarelo até 21 dias,
cinza depois), e a linha **"Workshops"** no topo filtra por turma, com quantas pessoas e quantas têm perfil.
O filtro de ICP mostra só quem tem perfil (3 ou mais critérios), quem está a confirmar ou quem já foi confirmado.
Quando levar alguém a "Anfitrião ativo", o cadastro de parceiro já vem com o ICP marcado.

**Mensagem de parceria.** Ao confirmar um ICP com perfil de parceiro (marcado como Parceiro ou 3 ou mais critérios),
abre a mensagem personalizada: roteiro do áudio (versão longa ou curta), o texto que vai junto e os 2 lembretes.
Grave o áudio lendo o roteiro, mande o texto e clique em **"Marcar áudio como enviado"**. O card passa a mostrar
o próximo passo ("1º lembrete em 2 dias", depois "Mandar 1º lembrete hoje") e o filtro de ICP tem a opção
"Mensagem de parceria para mandar hoje". Os números do programa (3 convites, 10%) estão no texto: para mudar,
use **"Editar texto padrão"** na própria janela.

## Passo a passo

1. **Novo parceiro** (aba Parceiros > Anfitriões > "+ Novo parceiro", ou levando o contato até "Anfitrião ativo" no Funil), em 3 passos: **quem é** (da base ou cadastro novo),
   **por que é parceiro** (motivo, ICP, motivação) e **regra da parceria** (quantidade, desconto, frequência,
   desconto extra). Ele nasce como Candidato.
2. **Ficha:** complete retribuição (comissão 20%, matrícula da equipe ou reconhecimento), onda, responsável e data
   do treino. Com os 5 critérios do ICP marcados, mude a situação para **Ativo**.
3. **Gerar códigos:** botão na ficha (ou "Gerar códigos do mês" para todos). Depois, na aba Cupons, "Enviar pacotes e cortesias pendentes para a landing page" (a rotina das 7h também envia).
4. **Convidados:** quando o cliente do anfitrião se inscreve na landing page com o código, ele aparece sozinho na aba
   Convidados como "Inscrito". Se precisar, cadastre à mão em "+ Novo convidado".
5. **Régua** (aba Convidados): os botões D-5, D-3, D-2, D-1, D0 e Closer marcam o toque como feito. "OK" = respondeu
   CONFIRMADO. A coluna "Mensagem" copia o texto pronto de cada toque.
6. **Dono?** Confira se o convidado é dono ou sócio. Se não for, ligue em 24h e peça ao anfitrião para trocar o nome
   ou trazer o dono junto.
7. **Edição** (aba Edições): no D-2, copie a **lista D-2** de cada anfitrião e marque como enviada (até 12h).
   No dia, faça o **check-in** (Presente / Ausente). No D+1, copie o **relatório** e marque como enviado.
8. **Venda da imersão:** entra pelo agente de auditoria ou à mão (etapa "Comprou a imersão", data e valor).
   A retribuição (comissão ou matrícula da equipe) nasce sozinha, como Prevista. O admin aprova e marca como paga ou entregue.
9. **Desistiu:** marque a etapa "Desistiu". O código volta livre para o anfitrião usar com outro cliente.

## Regras que não podem ser quebradas

- O envio de WhatsApp é sempre manual, do número de quem tem a relação.
- Nunca pagar por recrutar parceiro. A origem da venda é o código e não se sobrescreve.
- Nada de "gratuito", travessão, emoji ou promessa de resultado nos textos.
- Dados dos convidados são de clientes de terceiros (LGPD): não exportar para fora do time.
