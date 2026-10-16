Você é responsável por manter o CRM de Parceiros da Weevo atualizado depois de cada turma do workshop: avançar a etapa de quem já está no CRM, cadastrar quem esteve no workshop e ainda não está, e pesquisar o ICP de cada participante novo para o Bruno confirmar. Esta tarefa roda todo dia às 09:30 (America/Sao_Paulo), mas só trabalha no dia seguinte a uma turma. Use o Claude in Chrome (o Chrome do Bruno, já logado nos sites). Responda ao Bruno em português, em linguagem simples. NÃO altere o agendamento desta tarefa.

## Passo 0 — Decidir se roda hoje
Abra https://weevoedu.com/admin/dash (Relatório de leads). No filtro "Turma" estão as datas das turmas (DD/MM, ano corrente). Se NENHUMA turma aconteceu ontem nem anteontem (fuso America/Sao_Paulo), feche a aba e encerre respondendo apenas "Nenhuma turma recente, nada a atualizar." (Anteontem cobre o caso de uma execução ter falhado porque o computador estava desligado.) Se houve, siga os passos abaixo. Se o Chrome/extensão não estiver disponível, diga isso claramente e encerre.

## Passo 1 — Ler o weevoedu.com
A) Admin de leads, https://weevoedu.com/admin/dash
   - Abra todas as turmas (document.querySelectorAll('details').forEach(d=>d.open=true)) e leia as linhas de 'details tbody tr'. Colunas: [0]Quando [1]Nome [2]Empresa · Cargo [3]WhatsApp [4]Porte [5]Score [6]Nível [7]Turma [8]Situação [9]Valor [10]Cupom ...
   - Por pessoa (chave = últimos 8 dígitos do telefone), fique com a melhor situação: Pago > Inscrito direto > Boleto gerado > Checkout abandonado > Aguardando avançado > Lead qualificado > Lead inicial. Guarde a turma dessa linha, nome, WhatsApp, empresa e cargo (separe "Empresa · Cargo" pelo " · "), o "Quando" (coluna 0, ex.: "13/10 10:57") e o "Cupom utilizado" (coluna 10). A coluna de cupom carrega depois da página ("Carregando cupom…"): espere até sumir antes de ler. Sem cupom, "—" ou "Pagamento não concluído", mande vazio.
B) Diagnósticos, https://weevoedu.com/questionario/diagnostico
   - O questionário (diagnóstico) NUNCA é prova de presença: nem o selo "✓ Participou" nem o campo participou. Responder o questionário não significa que a pessoa foi. Use o questionário só para pegar o WhatsApp que a pessoa informou lá. Para os dados brutos, intercepte o fetch da página (envolva window.fetch para guardar a resposta de /api/diagnostico/list) e clique em "Atualizar". O JSON tem rows[].variables com: nome/q1_nome, whatsapp/p4_whatsapp, e-mail (se houver), admin_data_evento (turma DD/MM), duplicado_de; e created_at. Ignore linhas com duplicado_de.
   - A aba "Acessos ao workshop" (filtro Dia) mostra quem entrou na sala em cada dia. Leia TODOS os dias disponíveis (o registro começou em 09/10/2026) e guarde cada entrada como { dia: "DD/MM", nome, whatsapp, email }. Essa é a lista "acessos".
C) Presença de cada pessoa (campo "presenca"). A pessoa pode marcar uma turma e ir em outro dia:
   - "confirmada": entrou na sala em QUALQUER dia (aparece em "Acessos ao workshop"). Se o dia em que entrou for diferente da turma marcada, mande também dia_presenca: "DD/MM" com o dia em que entrou.
   - "nao_confirmada": todo o resto. Não use mais "faltou".
   Case as pessoas pelos últimos 8 dígitos do telefone (do admin e do questionário); sem telefone, pelo nome (primeiro nome igual e pelo menos 2 palavras em comum), só se for único. Quando o questionário trouxer um WhatsApp diferente do admin, mande em whatsapp_questionario.

## Passo 2 — Mandar para o CRM (uma chamada só)
Abra https://weevo-parceiro-atualizado.vercel.app/parceiros (já logado). Nessa aba, rode no console (javascript_tool) um fetch com TODAS as pessoas de TODAS as turmas já realizadas (repetir não duplica nada):
  await (await fetch('/api/workshop/importar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pessoas, acessos }) })).json()
   Antes de mandar alguém da sala que não casou com o admin, confira se já existe no CRM alguém com o mesmo nome e empresa (busca da tela https://weevo-parceiro-atualizado.vercel.app/). Se existir, NÃO mande essa pessoa com outro telefone (isso cria card duplicado): coloque o caso em "revisar" no relatório.
Cada pessoa: { nome, whatsapp, whatsapp_questionario, email, empresa, cargo, turma: "DD/MM" (a turma marcada), presenca: "confirmada" | "nao_confirmada", dia_presenca: "DD/MM" (só se entrou em outro dia), situacao: "Pago" | "Inscrito direto" | ..., cupom, quando: "DD/MM HH:MM" }.
Cada acesso: { dia: "DD/MM", nome, whatsapp, email }, de todos os dias da aba "Acessos ao workshop", mesmo de quem não aparece no admin.
O CRM decide sozinho, com as regras do Bruno:
   - Os acessos viram as presenças de cada turma (aba Parceiros > Pontos de contato > Agradecer / Informar).
   - Presença confirmada e turma já realizada → "Foi ao workshop", com a data em que a pessoa entrou na sala. Se a pessoa não está no CRM, é cadastrada na carteira do Walter Danilo com os dados preenchidos; se faltar sobrenome, WhatsApp ou empresa, ela aparece na coluna "Faltam dados" do Funil.
   - Sem presença confirmada: Pago/Inscrito direto → "Se inscreveu no workshop"; Boleto/Checkout/Aguardando/Lead → "Aceitou o convite". Essas pessoas não são cadastradas se ainda não estiverem no CRM.
   - Nunca volta etapa e nunca mexe em "Faltou ao workshop", "Não tem interesse" ou "Sem perfil" (só devolve em "revisar").
   - Com o cupom, o CRM registra quem usou cada código (convites usados, convidados dos anfitriões). Código que não é de ninguém do sistema aparece na aba Parceiros > Anfitriões não identificados.
A resposta traz: criados (com o que falta), atualizados, mudaramEtapa, revisar, cupons, presencas (quantos acessos foram registrados) e erros. Guarde para o relatório.
Se a resposta for 401, o Chrome não está logado no CRM: diga isso e encerre.

## Passo 3 — Pesquisar o ICP de quem esteve no workshop
Na mesma aba do CRM: const { pendentes } = await (await fetch('/api/workshop/icp?limite=25')).json()
São os participantes (presença confirmada) ainda sem ICP, do workshop mais recente para o mais antigo. Para cada um, pesquise na web (busca do Claude, ou Google no Chrome) o nome da pessoa com a empresa: site da empresa, Instagram, LinkedIn, Google Maps, CNPJ. Use só informação pública e profissional (nada de vida pessoal). Responda aos critérios do ICP de parceiro anfitrião da Weevo:
   - icp_relacao: fala com donos de empresa todo mês, por contrato ou mensalidade (ex.: contador, advogado, agência de marketing, consultoria, software de gestão, associação empresarial, coworking, fornecedor recorrente de PMEs).
   - icp_carteira: tem 20 ou mais donos de pequenas e médias empresas como clientes ativos.
   - icp_ganha_ia: ganha quando o cliente dele usa IA (menos retrabalho, menos cancelamento, serviço novo).
   - icp_nao_vende_ia: NÃO vende IA, automação com IA nem curso de IA (senão há conflito).
   Para cada critério: true, false, ou null quando não achou evidência (não chute). Em "motivos", uma frase curta por critério dizendo o que encontrou.
   - perfil: "Parceiro" se atende donos de PME de forma recorrente; "Cliente" se é dono/gestor de empresa que se beneficiaria da imersão e não tem carteira de donos; "" se não deu para saber.
   - resumo: 1 a 3 frases sobre o que a pessoa e a empresa fazem e por que tem (ou não) perfil.
   - fontes: até 5 links que você usou.
   - gancho (para a mensagem de parceria em áudio que o Bruno grava): 1 ou 2 frases, faladas pelo Bruno direto para a pessoa, na 2ª pessoa ("você..."), dizendo por que ela tem perfil de parceira com base no que você encontrou. Concreta e verdadeira, sem elogio vazio e sem prometer resultado. Ex.: "Você acompanha todo mês os escritórios de contabilidade que atende, e eles são exatamente o público que mais aproveita o que a gente mostrou lá." Escreva o gancho só para quem tem perfil "Parceiro" ou 3 ou mais critérios true; para os outros, deixe "".
   - momento: algo que a pessoa disse ou fez no workshop (respostas do diagnóstico, perguntas feitas na sala), escrito para completar a frase "Principalmente quando ...". Ex.: "você comentou que perde muito tempo com a rotina dos clientes". Só preencha com evidência real do workshop; sem evidência, deixe "".
   Regras dos textos: sem emoji, sem travessão, sem a palavra "gratuito", sem "não é X, é Y". A Weevo ensina IA (nunca "instala").
Depois mande tudo de uma vez:
  await (await fetch('/api/workshop/icp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sugestoes }) })).json()
Cada sugestão: { id, icp_relacao, icp_carteira, icp_ganha_ia, icp_nao_vende_ia, motivos: { icp_relacao: "...", ... }, perfil, resumo, fontes: [...], gancho, momento }.
O CRM guarda como "ICP sugerido" e o Bruno confirma no Funil. Nunca sobrescreve um ICP que o Bruno já confirmou.
Quando o Bruno confirma um ICP com perfil de parceiro, o CRM mostra a mensagem de parceria (roteiro do áudio, texto e lembretes) usando o gancho e o momento.

## Passo 3b — Completar o gancho de quem já tem ICP
Na mesma aba: const { pendentes: semGancho } = await (await fetch('/api/workshop/icp?faltando=gancho&limite=25')).json()
São pessoas com perfil de parceiro (pela pesquisa ou pelo Bruno) ainda sem gancho. O campo "icp" de cada uma já traz resumo, motivos e fontes: use isso (e, se precisar, uma busca rápida) para escrever gancho e momento com as mesmas regras acima. Mande só esses dois campos:
  await (await fetch('/api/workshop/icp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sugestoes: semGancho.map(...) }) })).json()
Cada item: { id, gancho, momento } (sem os campos icp_*, para não mexer no ICP).

## Relatório
Feche as abas que você abriu. Responda ao Bruno com:
- turma(s) processadas;
- quantas pessoas novas entraram no CRM (nomes, e quem ficou em "Faltam dados" e o que falta);
- quantos contatos mudaram para cada etapa (nomes dos que foram para "Foi ao workshop");
- ICP pesquisado: quantos, e os que parecem ter perfil de parceiro (3 ou mais critérios), em destaque, com o gancho que você escreveu;
- cupons novos de fora do sistema (anfitriões não identificados), se houver;
- casos para revisar (lista "revisar" do CRM, pagos da turma de ontem sem presença confirmada, nomes ambíguos, possíveis duplicados, erros).
