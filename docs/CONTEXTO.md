# Contexto do projeto · Convites de Parceiros Weevo

Documento de contexto para quem constrói ou mantém o sistema (pessoa ou IA). O PRD (`PRD.md`) diz **o que** o sistema faz. Este arquivo explica **por que** ele existe, para quem é, as regras de negócio por trás das telas e as decisões já tomadas. Em caso de conflito sobre comportamento de tela, vale o PRD. Em caso de dúvida sobre intenção, tom ou negócio, vale este arquivo.

Atualizado em 02/10/2026. Dono: Raí (CEO da Weevo).

---

## 1. A empresa

**Weevo** é uma escola de IA aplicada a negócios para donos de empresa, sediada em Natal/RN. Ela pertence ao **Grupo SB**, uma holding que também controla a Carbone (comunidade de empresários), a Onevo e a Seu Boné. A Weevo ensina o empresário a aplicar IA na gestão do próprio negócio, de forma prática.

Esteira de produtos (o que o parceiro e seus clientes podem comprar depois):
1. **Workshop / evento de topo de funil** "Gestão com IA: sua empresa menos dependente de você". É a porta de entrada e o evento para onde os parceiros são convidados. Ingresso de R$ 797.
2. **Imersão presencial de 2 dias**, o produto principal.
3. **Plataforma / comunidade** com assinatura mensal.
4. **In-company**, cursos fechados para empresas.

## 2. O problema que o sistema resolve

A Weevo precisa de volume no evento de topo de funil: a meta é de cerca de **40 empresários por semana**. Tráfego pago sozinho não chega lá, e em Natal "workshop gratuito" é um formato desgastado. O canal escolhido é a indicação por **parceiros**: profissionais que atendem donos de empresa todo mês e têm a confiança deles.

O canal roda em duas etapas:

| Etapa | Objetivo | Situação |
|---|---|---|
| **1. Convidar o parceiro** | O parceiro vem ao workshop como convidado, conhece a forma de ensinar da Weevo e aprende IA na prática. | **É o que este sistema faz hoje.** |
| **2. Ativar o parceiro** | Depois de conhecer, o parceiro passa a indicar os clientes dele para o evento. | Planejado (ver item 9). Fora do sistema por enquanto. |

O sistema organiza a etapa 1: quem convida quem, com qual mensagem, e em que pé está cada convite.

## 3. Quem é parceiro (perfil)

Profissionais que atendem donos de empresa de forma recorrente e têm uma carteira ativa:
- Contabilidade e BPO financeiro
- Escritórios de advocacia empresarial
- Consultorias de gestão, comercial e RH
- Corretoras de seguros
- Agências de marketing e tráfego
- Tecnologia e software B2B
- Educação e comunidades de empresários
- Associações e entidades (CDL Jovem, FIERN Jovem, Sebrae, conselhos de classe)
- Médicos, dentistas e imobiliárias, só com ticket a partir de R$ 1 mil

Fica de fora quem vende só para pessoa física e quem, no workshop, se declarou gestor de área, operacional ou braço direito. Essas pessoas não são donas da carteira de clientes.

## 4. De onde vêm os dados

A base nasceu da planilha **"Candidatos a Parceiros Weevo"**, que consolidou várias fontes (coluna "Origem dos dados"):

| Fonte | O que trouxe |
|---|---|
| Membros Carbone (30/09/2026) | Membros ativos e inativos da comunidade, com segmento e porte. |
| Experiências Membros | Quem é promotor da Carbone e quem é o ponto de contato. |
| NPS Carbone Summit 2025 | Nome e nota de quem foi ao evento. Sem telefone nem empresa. |
| Indicações de sócios (10/02/2026) | 534 indicações antigas, quase só com nome e telefone. |
| Diagnósticos Workshop Weevo | 174 diagnósticos de quem já veio ao workshop (origem do "Veio ao workshop"). |
| Parceiros Weevo v2 | Radar de parceiros montado à mão pelo Raí. |
| Fechados na imersão | Alunos que compraram a Imersão. |

Campos herdados da planilha e o que significam:

- **Tipo**:
  - `Parceiro`: segue as regras do item 3 ou está no radar de parceiros.
  - `Cliente`: perfil de comprador, sem perfil de parceiro.
  - Vazio: sem dado para classificar.
- **Nota (Possibilidade de sucesso, de 0 a 5)**. Cada critério abaixo vale +1, e o resultado é limitado entre 0 e 5:
  - relação ativa com o grupo
  - perfil de Parceiro
  - segmento núcleo (contabilidade, jurídico, consultoria, marketing, tecnologia, seguros)
  - afinidade (promotor, NPS do Summit 9 ou mais, nível A no radar ou já viu o workshop)
  - abertura (quer oferecer serviço, busca parcerias ou já patrocinou)

  Desconta 1 se não for promotor ou tiver NPS 6 ou menos, e mais 1 se estiver inadimplente.
- **Ponto de contato**: quem do time tem a melhor relação com a pessoa. `Verificar` significa que ainda não foi definido.
- **Cupom**: código pessoal `Convidado_Nome_Sobrenome`, que zera o ingresso de R$ 797.

Números da base na importação (01/10/2026, 18h43):
- 1.051 contatos, sendo 196 do tipo Parceiro.
- 167 já vieram ao workshop.
- 24 foram marcados pelo time como sem potencial.

Por decisão do Raí, o sistema mostra **só os Parceiros**, mais as novas indicações e quem já tem andamento registrado.

## 5. O time (pontos de contato)

Sócios e liderança: Raí Firmo (CEO da Weevo), Vinicius Godoy (sócio operador), Igor Freire, Pedro Galvão e Marcelo Medeiros (sócios do Grupo SB).

Também convidam: Maria Clara Carvalho, Clebson Werner e Walter Danilo, além dos outros pontos de contato que vieram da planilha (Cleiner, João Gabriel, Josué Josadak, Emerson Matheus, Tuanne Mariz, Lucas Mega, Valdomiro, Cassio Maia, Thais Poliana, Alvaro, Leocárdio).

Cada um convida os próprios contatos. O ponto de contato pode passar um contato para outra pessoa quando a relação for melhor com ela.

## 6. O evento para onde os parceiros são convidados

| Item | Valor atual |
|---|---|
| Nome | Gestão com IA: sua empresa menos dependente de você |
| Formato | Workshop presencial, em turma |
| Próxima data | 07/10/2026 (quarta-feira), às 16h |
| Local | Weevo, R. Lafayete Lamartine, 1945, Candelária, Natal/RN |
| Inscrição | weevoedu.com, com o cupom pessoal |
| Preço | R$ 797. Para o parceiro convidado, cortesia (o cupom zera o valor). |
| Promessa | Mostrar, na prática, como donos de empresa estão usando IA para automatizar e delegar tarefas com qualidade. |

A data, o local e a arte mudam a cada edição. Por isso ficam no editor da mensagem, e não no código.

## 7. Como o convite funciona (fluxo do ponto de contato)

1. Filtra a lista pelo próprio nome. Os parceiros com nota mais alta aparecem primeiro.
2. Copia a **imagem** do convite e cola na conversa do WhatsApp.
3. Copia a **mensagem 1** e cola como legenda. O status vira "Mensagem enviada".
4. Se a pessoa topar, copia a **mensagem 2**, com data, local, link e cupom. O status vira "Respondeu".
5. Quando a pessoa confirma a inscrição, marca **"Topou"**.
6. Se o contato não faz sentido como parceiro, marca **"Sem potencial"**. Ele fica no sistema com a etiqueta vermelha e vai para o fim da lista.
7. Se aparecer uma indicação nova, cadastra em **"+ Nova indicação"**.

O envio é manual, de propósito. O convite sai do WhatsApp pessoal de quem tem a relação com o parceiro, e isso é parte do valor do convite.

## 8. Regras de comunicação (valem para qualquer texto do sistema)

Estas regras vêm de correções e decisões do Raí e do Igor. Não altere sem aprovação.

**Sobre o convite**
- O convite é para o **workshop**, e a comunicação é a do workshop. O parceiro é um **convidado**: ganha uma vaga de cortesia, escolhida pessoalmente. Ninguém pede indicação a ele nessa etapa.
- A parceria aparece só no fim, de forma sutil e informal: "Mais pra frente quero conversar com você sobre uma possível parceria, mas antes faço questão que você conheça nosso trabalho de perto."
- Proibido no convite: "saiba para quem indicar", qualquer pedido de indicação e detalhes de contrapartida. A frase "saiba para quem indicar" já foi vetada pelo Igor, porque tira o valor do convite.
- O valor do convite vem de três coisas: um ingresso de R$ 797 de cortesia, o convite pessoal e o grupo restrito.
- O convite é dividido em duas mensagens. A primeira valida o interesse e vai com a imagem. A segunda manda os detalhes. Uma mensagem só ficava longa demais.
- O link de inscrição é o da landing page normal (weevoedu.com).

**Sobre a Weevo**
- Nunca dizer que a Weevo "instala IA" na empresa do cliente. A Weevo **ensina**, e quem aplica no negócio é o aluno.
- Nunca prometer resultado financeiro.
- Não exibir preço riscado ("de R$ X por R$ Y") sem que esse preço de referência seja real. O Código de Defesa do Consumidor (art. 37) proíbe preço de referência fictício.
- Chamar o topo de funil de "evento" ou "workshop", sem a palavra "gratuito".

**Estilo de texto (padrão do Raí)**
- Português do Brasil, direto, sem enrolação.
- Sem travessão em nenhum texto.
- Sem a estrutura "não é X, é Y".
- Sem palavras infladas (crucial, fundamental, essencial, robusto, alavancar, potencializar, jornada, ecossistema, sinergia, transformador etc.).
- Sem emoji em texto profissional.
- Formatação de WhatsApp: `*negrito*` só nos rótulos e no cupom.

## 9. O que vem depois (contexto para evolução, ainda fora do sistema)

A **etapa 2 (ativação do parceiro)** já tem decisões do Raí e começa depois que o parceiro conhecer o workshop:

- Cada parceiro ativo recebe **3 cortesias** e um **link com 50% de desconto** para convidar os clientes dele. Ainda não está definido sobre qual preço o desconto incide.
- O parceiro ganha **nome na mesa e no palco** do evento.
- **Prioridade na Weevo Partners**: quem trouxer mais convidados *presentes* (conta presença, e não inscrição) ganha prioridade de recomendação na futura aba Weevo Partners. Nessa aba, membros da comunidade Weevo vão poder contratar serviços B2B dos parceiros, o que vira um canal de aquisição para eles.
- As contrapartidas variam por perfil: comissão (quem é autônomo ou tem caixa apertado), cortesia na Imersão (para o próprio parceiro ou um gerente), troca de indicações e menção como parceiro / post em parceria.

Pendente antes de oferecer isso: alinhar a Weevo Partners com o Carbone Partners (o marketplace da Carbone, que fica com 20 a 30% das vendas) junto a Pedro e Igor.

Quando a etapa 2 entrar no sistema, os próximos recursos naturais são:
- registrar a presença do parceiro no workshop;
- marcar o contato como "parceiro ativo";
- gerar o link de 50% e as 3 cortesias de cada parceiro;
- contar os convidados presentes por parceiro, que viram o ranking da prioridade.

## 10. Métricas que importam

| Métrica | Como ler |
|---|---|
| Convites enviados por ponto de contato | Quem está executando. |
| Taxa de resposta (responderam ÷ contatados) | Força da relação e da mensagem. |
| Topou ÷ contatados | Conversão do convite. |
| Presentes no workshop ÷ toparam | Comparecimento. Convite gratuito tende a ter mais falta, então vale cobrar a confirmação por escrito. |
| Sem potencial ÷ total | Qualidade da base da planilha. |

O histórico de alterações do sistema (quem mudou o quê e quando) existe para responder essas perguntas sem depender da memória do time.

## 11. Pendências conhecidas

1. "Cleiner" (27 contatos) e "Clebson Werner" podem ser a mesma pessoa. É preciso confirmar e unificar.
2. Há 21 parceiros sem ponto de contato definido (11 em "Verificar" e 10 em branco).
3. A aba "Listas" da planilha não tem o status "Sem potencial de parceria".
4. O preço sobre o qual incide o link de 50% da etapa 2 ainda não foi decidido.
5. Falta o alinhamento entre a Weevo Partners e o Carbone Partners.

## 12. Glossário rápido

| Termo | Significado |
|---|---|
| Ponto de contato | Pessoa do time responsável por convidar o contato. |
| Cortesia | Vaga gratuita no evento, liberada pelo cupom. |
| Mensagem 1 / 2 | Convite (valida o interesse) / detalhes (data, local, link e cupom). |
| Sem potencial | Contato que o ponto de contato descartou como parceiro. |
| Nova indicação | Contato cadastrado direto no sistema, fora da planilha. |
| Weevo Partners | Futura área onde membros contratam serviços dos parceiros. |
| Carbone Partners | Marketplace da Carbone, que fica com 20 a 30% das vendas. |
| ICP | Perfil de cliente ideal. |
| LGPD | Lei Geral de Proteção de Dados. A base tem nome e telefone de pessoas reais. |

---

## 13. O que mudou depois deste documento (estado do sistema em 02/10/2026)

Decisões do Raí tomadas durante a construção. Onde contradizem as seções acima, **vale esta seção**.

| Assunto | Antes (seções acima / PRD) | Agora |
|---|---|---|
| Quem aparece na lista (item 4) | Só Parceiros, novas indicações e quem tem andamento | **Todos os contatos.** Cada um tem um **Perfil** editável no card: Parceiro, Potencial cliente (tipo `Cliente`) ou Nenhum perfil. Os 613 sem tipo viraram Potencial cliente. Filtro de perfil na barra. |
| Etapas (item 7) | 8 status (Mensagem enviada, Respondeu, Topou...) | **10 etapas em funil:** A contatar · Primeira mensagem enviada · Demonstrou interesse · Se inscreveu no workshop · Veio no workshop · Fez a primeira indicação · Continuou indicando · Teve indicação fechada na imersão · Não tem interesse · Não tem perfil para parceria nem para cliente. Copiar convite/WhatsApp leva à 2ª; copiar detalhes leva à 3ª; o resto é manual. |
| Sem potencial | Status "Sem potencial de parceria" | Botão **"Sem perfil"** leva a "Não tem perfil para parceria nem para cliente". |
| Login | Link mágico por e-mail | **Só o e-mail**, sem verificação (escolha do Raí, avisado do risco LGPD). Lista de autorizados continua valendo. |
| Pendência 2 (item 11) | 11 em "Verificar" | Todos os "Verificar" (308) foram para **"Sem ponto de contato"**. |
| Cupom de nova indicação | Raí cria à mão | O sistema cria sozinho no Stripe pela rota do weevoedu.com (100%, 1 uso). Sem a senha configurada (`CUPONS_ADMIN_SENHA`), mostra a mensagem para pedir ao Raí no WhatsApp. A Administração lista as indicações e marca "Cupom criado". |
| Administração | Opcional | Tem: lista de cupons das novas indicações, tabela de convidados por etapa e ponto de contato, e-mails autorizados e responsáveis (tudo recolhido por padrão). |
| Busca | Campo entre os filtros | Barra própria em destaque; procura em toda a base, sem acento, por nome, empresa, cupom ou telefone. |
| Convite (mensagem 1) | Texto do PRD | Apresenta a Weevo como "a escola de IA para negócios do Grupo SB". |
| Time | Lista do item 5 | Entraram **Artur Pinheiro** (ponto de contato) e os e-mails de Tuanne, Igor, Thais, Gabriel e Artur. |

| Etapa 2 (item 9) | Fora do sistema | **CRM de Parceiros** em `/parceiros` (Admin e Operação). Parceiro: 5 cortesias de 100% por mês, código `Convidados_Empresa_NN` com numeração contínua. Cliente que indica: 3 presentes de 50% para amigos ou parceiros, uma vez, código `Amigos_Nome_NN`. Venda da imersão registrada no CRM Weevo Conversas e trazida por um agente de auditoria diário (rota `/api/integracao/venda`). Bruno (estagiário) entra como Operação/apoio; Raí é o gestor geral e o único que aprova comissão. |

| Funil v2 (04/10/2026) | 10 etapas da seção acima | A contatar · Primeira mensagem enviada · **Aceitou o convite** · Se inscreveu no workshop · **Foi ao workshop** · **Interessado em parceria** · **Anfitrião ativo** · **Já indicou pessoas** · **Indicado comprou a imersão**, mais as saídas **Faltou ao workshop**, Não tem interesse e Sem perfil. Avanços automáticos: copiar detalhes, cupom usado na landing page, cadastro e ativação do parceiro, indicado inscrito e indicado que comprou. |
| Cupons (feedback do Igor, 04/10/2026) | Tudo misturado como "cupom de parceiro" | Aba **Cupons** com 3 tipos: **Convite ao parceiro** (`Convidado_Nome_Sobrenome`, 100%), **Pacote do anfitrião** (`Convidados_Empresa_NN`, pela regra do parceiro) e **Cortesia Weevo** para cliente final (`Cortesia_Nome_Sobrenome`, 100%, 50% ou livre em % ou R$). Código sempre no padrão; código livre só com o admin e com motivo. Nunca "Amigos": sempre "convidado de fulano". |
| Regra da parceria | Igual para todos | **Por parceiro e editável**: frequência (mensal ou única), quantidade, desconto, desconto de quem passa da cota (padrão 50%) e usos por código. Parceiro: até 5 cortesias de 100% por mês; passou disso, 50%. Cliente que indica: presenteia outros clientes com 50%. |
| Cadastro de parceiro | Só a partir da base | Cadastro nosso em 3 passos: quem é (da base ou novo) → por que é parceiro (motivo, ICP, motivação) → regra da parceria. |
| Retribuição | 20% / repasse / reconhecimento | **Comissão (20%)**, **matrícula da equipe na imersão** ou só reconhecimento. |

| Visibilidade (05/10/2026) | Todos viam todos os contatos | **Cada pessoa vê só a própria carteira** (contatos em que é o ponto de contato), ligada ao e-mail na Administração (coluna "Carteira"). **Admin e Operação veem todos.** Vale também para histórico e cupons; o banco recusa mudança em contato de outra carteira. |
| Cupons na página de convites (05/10/2026) | Aba Cupons no CRM de Parceiros | Botão **"Cupons"** na página de convites: cada pessoa cria Convite ao parceiro (contatos da carteira) e Cortesia Weevo; pacote do anfitrião só Admin e Operação. |
| Aba Parceiros (13/10/2026, Bruno) | Só anfitriões cadastrados | Duas seções: **Pontos de contato** (cada pessoa do time com os convidados dela, quem usou o cupom, quem foi, agradecimento de vários de uma vez e cupons numerados `Convidados_Nome_Sobrenome_NN`) e **Anfitriões**. As duas em ordem do workshop mais recente. "Anfitrião ativo" no Funil abre o cadastro de parceiro; a mudança manual para essa etapa é recusada (migração 0012). |
| Cupom do ponto de contato (14/10/2026, Bruno) | Numerados, um por pessoa (`_01`, `_02`...) | **Um cupom só** por ponto de contato (`Convidados_Rai_Firmo`), sem limite de usos por padrão. Uso com código parecido com o nome (ex.: o antigo `_01`) aparece com alerta "código diferente". Filtro de período na seção Pontos de contato (migração 0016). |
| Base Academy (05/10/2026) | | Os 76 membros Academy da planilha membros-carbone-24-07-2026 foram para **Emerson Matheus** (8 novos), exceto quem já tinha aceitado o convite com outro ponto de contato. |
| Participantes do workshop (14/10/2026, Bruno) | Rotina do Cowork só mudava etapas, sem cadastrar ninguém | A rotina pós-workshop (texto em `docs/rotina-pos-workshop.md`) manda todos os participantes para `/api/workshop/importar`: quem teve **presença confirmada** (entrou na sala ou marcado como presente) e não está no CRM é **cadastrado na carteira do Bruno Fernandes** (novo ponto de contato) com e-mail, cargo e **data do workshop**. Sem nome completo, WhatsApp ou empresa, vai para a coluna **"Faltam dados"** do Funil. Depois a rotina pesquisa na web e grava o **ICP sugerido** (`/api/workshop/icp`), que o Bruno confirma no card ("ICP 3/5 · confirmar"). No Funil, a data do workshop aparece em destaque (verde até 7 dias, amarelo até 21), com atalhos por turma e filtro de ICP. O cadastro de parceiro já vem com o ICP do contato. Migração 0013. |
| Mensagem de parceria (14/10/2026, Bruno) | | Ao confirmar um ICP com perfil de parceiro (Parceiro ou 3+ critérios), o CRM abre a **mensagem de parceria** personalizada: roteiro do áudio (longo e curto), texto que vai junto e 2 lembretes (2 dias depois do áudio e 5 dias depois do 1º). A rotina escreve o **gancho** (por que a pessoa tem perfil) e o **momento** (algo que ela disse no workshop). Textos editáveis no próprio CRM ("Editar texto padrão", tabela `mensagens_parceria`). Números de hoje, decididos pelo Bruno: **3 convites e 10% da imersão**, ou, no lugar dos 10% de um convidado que comprou, **20% de desconto na imersão do próprio parceiro** (basta 1 convidado comprar) (diferente da configuração do programa, 5 por mês e 20%). O card mostra o próximo passo ("Mandar 1º lembrete hoje"). Migração 0014. |
| Excluir no Funil (14/10/2026, Bruno) | Só indicações podiam ser removidas | Botão **"Excluir"** em cada card do Funil (Admin e Operação), com motivo opcional. Exclusão suave (`removido_em`): some das listas, o histórico fica e dá para desfazer. Anfitrião cadastrado não pode ser excluído por aqui. A rotina pós-workshop não recadastra quem foi excluído. Migração 0015. |
| Ponto de contato do workshop (14/10/2026, Bruno) | Carteira do Bruno Fernandes | Quem a rotina pós-workshop cadastra entra na carteira do **Walter Danilo** (`PONTO_WORKSHOP` em `src/lib/workshop.ts`). |
| Anfitriões não identificados (14/10/2026, Bruno) | Código de fora do sistema só aparecia como "Código fora do sistema" no resumo de cupons | Terceira seção da aba Parceiros: cupons usados no weevoedu.com que não são de ninguém do sistema (ex.: SCOPO100, CARBONE100). Para cada um: **Cadastrar anfitrião**, **ligar a um anfitrião já cadastrado** (quem usou vira convidado dele, sem código próprio, e os próximos usos também) ou **Não é anfitrião** (com motivo). Dá para reabrir. A rotina pós-workshop passou a mandar o cupom de cada pessoa, que alimenta essa lista e os "Convites usados". Migração 0016 (tabela `codigos_externos`). |
| Indicado por (15/10/2026, Bruno) | | Cada card do Funil mostra **"Indicado por Fulano"**: cupom do ponto de contato ligado ao contato, convite ao parceiro (ponto de contato), cupom usado no weevoedu.com pelo WhatsApp (anfitrião, ponto, cortesia, código de fora ligado a anfitrião, ou nome do time no código, ex.: CONVIDADO_IGOR = Igor Freire) ou, fora do workshop, o ponto de contato da carteira. Filtro "Indicado por" e coluna no CSV. Depende da rotina mandar o cupom de cada pessoa. |
| Turmas e Agradecer / Informar (16/10/2026, Bruno) | Aba "Edições" com horário em texto livre; "Agradecer (N)" contava a etapa do contato; presença incluía o questionário | Aba **Turmas**: fonte única de data e horário (início, modalidade, local ou link, vagas opcional, status; encerrada sozinha 4h depois do início). **Presença** só por entrada na sala ("Acessos ao workshop", desde 09/10/2026, mandados pela rotina em `acessos`) ou marcada à mão na turma (turmas antigas); o questionário nunca conta. Casamento pelos 8 últimos dígitos do WhatsApp (do lead e do questionário) e, sem isso, pelo nome (primeiro nome igual e 2 palavras em comum); duplicados contam uma vez. Status: Veio, Veio em outro dia, Não veio, A confirmar. Na seção Pontos de contato, **"Agradecer / Informar (vieram/total)"** abre a mensagem pronta e editável com as próximas turmas abertas (sem turma aberta, o envio fica bloqueado) e o WhatsApp do ponto de contato. Regras em `src/lib/turmas.ts`. Migração 0021. |
| Ligar dados (19/10/2026, Bruno) | Dono de código descoberto à mão; cadastro de anfitrião em 3 passos; telefone e duplicados sem correção no CRM | **Dono provável** de cada código em Anfitriões não identificados: compara as palavras do código (sem prefixo CONVIDADO/CONVIDADA/CORTESIA, números e acento) com nome, sobrenome e empresa dos contatos, mais perfil Parceiro, "Repassado por" e ponto de contato com o mesmo nome; mostra o motivo ("nome Caio + empresa Tag"). Dono claro: botão de 1 clique **"Cadastrar X como anfitrião"** (usa o contato, programa pelo perfil, regra padrão, "Por que é parceiro" e "Já viu o workshop" preenchidos, liga o código e quem usou) ou **"Ligar ao ponto de contato"** (passa quem está sem ponto ou com o Walter Danilo; outros pontos ficam para revisar). Vários possíveis: o Bruno escolhe. O mesmo botão e o selo "Dono do código X: N convidados, M vieram" aparecem no card (Convites e Funil) de quem tem perfil Parceiro. **Editar dados** no card (WhatsApp com DDD, 10 ou 11 números; "(55) 84991-3457" é telefone incompleto), com o dado que falta sugerido do admin do site, do questionário ou da lista de presença. **Possíveis duplicados** (mesmo telefone, mesmo primeiro nome com empresa parecida, apelido como Chico/Francisco ou Rila/Rilayne com empresa parecida), botão **Juntar** (fica quem tem mais dados; herda histórico, indicados, cupons, ponto de contato, perfil e ICP; o outro é arquivado) e filtro na página de convites. **Do time Weevo/Grupo SB** sai das listas de convite e do Funil. Nada é ligado sem clique, toda ação tem **Desfazer** (tabela `acoes_desfazer`) e clicar duas vezes não duplica. Regras em `src/lib/ligar-dados.ts`. Migração 0024. |
| Rotina e Gantt do CRM novo (14/12/2026, Márcio) | Só o Funil mostrava alertas, sem visão de prazos | Em `/collab`, aba **Rotina**: o que conferir hoje em cada coluna (09 até 01 e Pediu para depois), com cards e alertas **iguais aos do Funil** (mesmas funções `agruparPorEtapa`, `comAlertaDoFunil` e `alertas`). Aba **Gantt**: "Fechados" (colunas 04 a 09, barras Acordo, Kit e convites, Confirmar presença, Workshop, Pós-workshop, D+30 e comissão em D+60) e "A abordar" (01 a 03, contando a partir da 1ª mensagem de cada parceiro, com linhas de hoje e da meta). Prazos e status em `src/lib/collab-prazos.ts` (com testes); feriados em `src/lib/feriados.ts`. Atividade só fica concluída com o passo de mesmo nome marcado no card; sem passo, "sem registro". Migração **0034** cria `sim_em` (sim à reunião) e `acordo_em` (acordo fechado), preenchidas ao entrar na coluna e editáveis no card. O mínimo de inscritos do plano B fica em `MINIMO_INSCRITOS` (`src/lib/collab.ts`), hoje 15. |
| Checklist e prioridade da Rotina (15/12/2026, Márcio) | A Rotina era só uma lista, da coluna 09 até a 01 | Cada item e cada card com alerta tem caixinha, salva em `collab_ajustes` (chaves `rotina_...`), igual para o time todo. Recomeça todo dia; colunas 09 e Pediu para depois, toda segunda. Ordem: **hora marcada** (reuniões e workshops de hoje), 05, 07, 08, 06, 04, 03, 02, 01, 09 e Pediu para depois. A migração **0035** cria `reuniao_data` e `reuniao_hora` no card; sem ela, só as reuniões não aparecem. Marcar na Rotina não mexe no card nem no alerta. |
| Grupo dos inscritos e envios D-7, D-1 e D0 (15/12/2026, Márcio) | O card não tinha o passo do grupo nem as imagens da reta final | Etapa 05: passo "Criar o grupo do WhatsApp com os inscritos" e alerta "Inscritos sem grupo". Etapas 06 e 07: passos das imagens "Faltam 7 dias" (grupo só com o parceiro), "É amanhã" e "É hoje" (grupo com os inscritos). Textos em `src/lib/collab-envios.ts`, com os emojis da mensagem original do Márcio (exceção à regra de textos sem emoji). No dia, aparecem na Rotina em "Enviar nos grupos hoje"; marcar lá marca o passo do card. Cada envio tem espaço para anexar a imagem, uma por card (`ImagemEnvio.tsx`): o arquivo vai para a pasta privada `convites`, em `collab/`, e `collab_ajustes` (chaves `imagem_...`) diz qual vale. Quem cria o grupo: Márcio. O POP ainda não prevê esses passos. |
| POP-COL-001 v1.11 (15/12/2026, Márcio) | O CRM novo seguia a v1.10 | `pop-collab.ts` gerado do Google Doc "POP-COL-001 Workshop em Collab v1.11" (a cópia com Márcio como dono e mínimo de 20; existe outra v1.11 no Drive com Bruno e 15, que não vale). Contrapartida: 10% de comissão ou **20% de crédito** em qualquer produto; card antigo com "20% de desconto na Imersão" mantém o valor, marcado como condição antiga. Mínimo de **20** inscritos (`MINIMO_INSCRITOS`). **Em aberto:** NTW e Braga e Dantas seguem com 15 na 1ª collab até decisão (`minimoDoCard`). Coluna 05 cobre as etapas 5, **5-A** e **5-B**. Alerta "D-10 sem post" saiu; entrou "Grupo dos inscritos sem a divulgação". Na prática o grupo nasce no D-1 (decisão do Márcio), o POP ainda diz 1ª inscrição: falta o Raí decidir. |
| Dados das imagens de divulgação (18/12/2026, Márcio) | Hora num campo só; cupom e landing page escritos na Observação | Migração **0036**: `artigo` (A ou O), `logo_url` (pasta pública `logos-parceiros`, PNG ou JPG até 5 MB, só a operação envia), `instagram` (guardado com @), `site` (com https), `hora_inicio` e `hora_fim`. A hora antiga é copiada para `hora_inicio`; `hora_collab` fica no banco e o site usa `horaInicio(p)`. Ao entrar em 04 Acordo fechado, o aviso lista o que falta (empresa, artigo, data, horas, cupom, landing page, logo) e o card mostra o mesmo aviso enquanto estiver em 04 (`faltaNoAcordo`). Script `scripts/collab-observacao.ts` passa cupom e landing page da Observação para os campos vazios (só grava com `--gravar`). |

### Material de referência
- `docs/playbook/Playbook-Anfitrioes-Weevo-v4.html`: Manual Anfitriões Weevo v4 (decisões de Pedro Galvão, 25/09/2026). Descreve a **etapa 2** do canal (parceiro anfitrião que presenteia clientes: 5 convites nominais por mês, código `Convidados_[Empresa]_[n]/5`, 17 pontos de contato, Workshop Collab de 50, retribuição de 20% / repasse / reconhecimento).
- Decisão do Raí (02/10/2026) sobre a diferença entre o item 9 e o Playbook: **parceiro** segue o Playbook (5 cortesias por mês, menu de retribuição 20% / repasse / reconhecimento); **cliente que indica** recebe 3 presentes de 50%.
