# PRD · Convites de Parceiros Weevo

Versão 1.0 · 01/10/2026 · Dono do produto: Raí (CEO Weevo)

## 0. Como usar este documento (leia antes de codar)

Este PRD leva para um projeto próprio a página "Convites de Parceiros Weevo", que hoje roda como artefato no Claude. A página funciona bem. **A v1 tem que reproduzir o comportamento atual com fidelidade** e trocar só onde os dados ficam guardados: eles passam para um banco próprio, com login e histórico de cada alteração.

Arquivos que acompanham este PRD:

| Arquivo | O que é |
|---|---|
| `referencia/artefato-atual.html` | A página atual completa (HTML, CSS e JS num arquivo só, com os 1.051 contatos embutidos). **É a fonte da verdade do comportamento e do visual.** Em caso de dúvida, o comportamento deste arquivo vence. |
| `seed/contatos.json` e `seed/contatos.csv` | Os 1.051 contatos, já com o status registrado no sistema até 01/10/2026 às 18h43. É a carga inicial do banco. |
| `seed/Candidatos-Parceiros-Weevo_v4.xlsx` | Planilha base de onde os contatos vieram (só para consulta). |
| `public/convite-07-10.png` | Arte do convite do evento de 07/10 (1080 × 1350 px). |

Regra para o Claude Code: antes de implementar cada tela, abra `referencia/artefato-atual.html` e confira o trecho correspondente. Os nomes de funções citados aqui (`noSistema`, `render_msg`, `genCupom` etc.) existem nesse arquivo.

## 1. Contexto e objetivo

A Weevo está montando um canal de parceiros (contadores, advogados, consultores, seguradoras, imobiliárias etc.) que indicam donos de empresa para o evento "Gestão com IA: sua empresa menos dependente de você". O primeiro passo é convidar o parceiro, como cortesia, para conhecer o workshop. Cada pessoa do time (o "ponto de contato") convida os parceiros com quem tem relação.

A página resolve três coisas:
1. Cada ponto de contato filtra os próprios contatos e copia a mensagem de convite já personalizada para o WhatsApp.
2. O time registra o andamento de cada convite (status) e redistribui contatos entre si.
3. O time cadastra novas indicações e marca quem não tem potencial de parceria.

**Problema a resolver com este projeto:** hoje os dados ficam presos ao armazenamento do artefato. O Raí precisa de um banco próprio para registrar os dados e as atualizações, consultar o histórico e evoluir o sistema.

**Resultado esperado da v1:** mesma experiência de uso de hoje, com dados num banco Postgres próprio, login do time, histórico de alterações e importação sem perda do que já foi registrado.

## 2. Glossário

| Termo | Significado |
|---|---|
| Ponto de contato | Pessoa do time responsável por convidar aquele contato. |
| Contato | Pessoa da base (potencial parceiro). |
| Tipo | Classificação da planilha: `Parceiro`, `Cliente` ou vazio. |
| Nota | "Possibilidade de sucesso" de 0 a 5, vinda da planilha. |
| Veio ao workshop | Contato que já participou de um workshop da Weevo. |
| Cupom | Código pessoal que zera o ingresso, no formato `Convidado_Nome_Sobrenome`. |
| Mensagem 1 | Convite que valida o interesse. Vai junto com a imagem. |
| Mensagem 2 | Detalhes (data, local, link e cupom), enviada depois que a pessoa topa. |
| Sem potencial | Contato que o ponto de contato marcou como sem potencial de parceria. |
| TSV | Texto separado por tabulação, que cola direto em planilha. |
| RLS | Row Level Security, as regras de acesso por linha do Postgres/Supabase. |

## 3. Escopo

### Dentro da v1
1. Paridade total com o artefato atual: lista, filtros, contadores, cards, mensagens, cópia, imagem, WhatsApp, status, troca de ponto de contato, sem potencial, nova indicação, remoção de indicação, editor da mensagem padrão e exportação TSV.
2. Banco Postgres (Supabase) com os dados atuais importados.
3. Login do time por e-mail (link mágico), restrito a uma lista de e-mails autorizados.
4. Histórico: toda alteração grava um evento com quem fez, quando, valor anterior e valor novo.
5. Atualização em tempo real: a alteração de um usuário aparece para os outros sem recarregar a página (hoje já é assim).
6. Troca da imagem do convite pelo editor (upload), para o próximo evento não depender de código.

### Fora da v1 (não fazer agora)
- Envio automático de WhatsApp (API). O envio continua manual: copiar e colar.
- Dashboard de métricas além dos contadores atuais.
- Importação de planilha pela interface. A carga é por script.
- Edição dos dados cadastrais de contatos da planilha (nome, empresa, telefone). Na v1, só status e ponto de contato mudam.
- Aplicativo mobile. A web responsiva basta.

## 4. Usuários e permissões

| Perfil | Quem | Pode |
|---|---|---|
| Membro do time | Todos os e-mails da lista de autorizados | Tudo o que a página faz hoje: mudar status, trocar ponto de contato, marcar sem potencial, cadastrar e remover indicações, editar e salvar a mensagem padrão, exportar. |
| Admin | Raí | Tudo acima + gerenciar a lista de e-mails autorizados e a lista de responsáveis (via tabela no Supabase na v1; tela de admin é opcional). |

Regras:
- Sem login, ninguém vê nada. A base tem nome e telefone de pessoas reais (LGPD).
- O login vincula o e-mail a um usuário. Todo evento de histórico guarda esse usuário.
- O login não filtra a lista pelo usuário. Hoje qualquer pessoa vê todos os contatos e escolhe o ponto de contato no filtro, e isso continua. O filtro de ponto de contato lembra a última escolha no navegador (`localStorage`, chave `weevo-filters`).

## 5. Stack

| Camada | Escolha | Motivo |
|---|---|---|
| Front + back | Next.js (App Router) com TypeScript | Mesmo padrão do CRM da Weevo. |
| Banco, login, arquivos e tempo real | Supabase (Postgres, Auth, Storage, Realtime) | Banco próprio, RLS, link mágico e tempo real prontos. |
| Hospedagem | Vercel | Deploy simples a partir do Git. |
| Estilo | CSS do artefato portado (tokens em `:root`, tema claro e escuro) | Manter o visual atual. Tailwind só se não mudar o resultado visual. |
| Idioma | Português do Brasil em toda a interface | |
| Fuso | `America/Sao_Paulo` para exibir datas | |

Requisito técnico: o site precisa rodar em HTTPS, porque o navegador só libera copiar texto e imagem (Clipboard API) em contexto seguro.

## 6. Modelo de dados

```sql
-- Responsáveis possíveis (lista do seletor "Contato")
create table responsaveis (
  nome text primary key,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

-- E-mails autorizados a entrar
create table usuarios_autorizados (
  email text primary key,
  nome text,
  admin boolean not null default false
);

-- Contatos (base da planilha + novas indicações)
create table contatos (
  id text primary key,                 -- id estável: ver regra 7.1
  nome text not null,
  empresa text not null default '',
  telefone text not null default '',   -- como veio, ex.: "(84) 99108-8525"
  segmento text not null default '',
  tipo text not null default '',       -- 'Parceiro' | 'Cliente' | ''
  nota smallint check (nota between 0 and 5),  -- null = sem nota
  ponto_contato_original text not null default '',  -- valor da planilha (ou do cadastro)
  ponto_contato text not null default '',           -- valor atual
  veio_workshop boolean not null default false,
  status text not null default 'A contatar',
  status_atualizado_em timestamptz,
  cupom text unique,                   -- pode ser null (8 contatos sem cupom)
  origem text not null default 'planilha',  -- 'planilha' | 'indicacao'
  criado_por uuid references auth.users(id),
  criado_em timestamptz not null default now(),
  removido_em timestamptz              -- remoção lógica (só indicações)
);
create index on contatos (ponto_contato);
create index on contatos (status);

-- Histórico de tudo o que muda
create table eventos (
  id bigint generated always as identity primary key,
  contato_id text references contatos(id),
  tipo text not null,      -- 'status' | 'ponto_contato' | 'criacao' | 'remocao' | 'copia_convite' | 'copia_detalhes' | 'copia_imagem' | 'abrir_whatsapp' | 'mensagem_padrao'
  de text,
  para text,
  usuario_id uuid references auth.users(id),
  usuario_email text,
  em timestamptz not null default now()
);
create index on eventos (contato_id, em desc);

-- Mensagem padrão e dados do evento (uma linha só)
create table config_mensagem (
  id smallint primary key default 1 check (id = 1),
  tpl1 text not null,
  tpl2 text not null,
  data_evento text not null,
  local text not null,
  link text not null,
  imagem_path text not null,   -- caminho no Storage (bucket 'convites')
  atualizado_por uuid references auth.users(id),
  atualizado_em timestamptz not null default now()
);
```

Observações:
- "Ponto alterado" (coluna da exportação) = `ponto_contato <> ponto_contato_original`.
- "Nova indicação" = `origem = 'indicacao'`.
- RLS: em todas as tabelas, só usuários cujo e-mail está em `usuarios_autorizados` leem e escrevem. `usuarios_autorizados` e `responsaveis` só admin altera.
- Habilitar Realtime em `contatos` e `config_mensagem`.
- Cada alteração de `status` ou `ponto_contato` grava a linha nova em `contatos` e um registro em `eventos`, na mesma transação. Use uma função RPC no Postgres, ou um trigger que leia o usuário de `auth.uid()`.

## 7. Regras de negócio (comportamento atual, reproduzir igual)

### 7.1 Identificador do contato
- Contatos da planilha: `id` = nome sem acento, minúsculo, com tudo que não for letra ou número trocado por `-`, cortado em 60 caracteres, + `-` + os 4 últimos dígitos do telefone (sem telefone, só o nome). Se repetir, acrescenta `-2`, `-3`. Os ids já vêm prontos no seed. **Não regere.**
- Novas indicações: `novo-` + nome limpo (só letras e números, minúsculo, até 30 caracteres) + `-` + `Date.now()` em base 36.

### 7.2 Quem aparece na lista (`noSistema`)
Um contato aparece se atender a pelo menos uma condição:
1. `tipo = 'Parceiro'`; ou
2. `origem = 'indicacao'`; ou
3. tem status registrado diferente de `A contatar`, o que inclui os marcados como sem potencial.

Contatos removidos (`removido_em` preenchido) nunca aparecem. Com o seed atual são 196 parceiros + os que têm andamento.

### 7.3 Filtros (barra fixa no topo)
| Filtro | Opções | Regra |
|---|---|---|
| Ponto de contato | "Todos os pontos de contato (N)" + cada responsável com contagem "(N)", ordenado da maior para a menor contagem; contato sem ponto entra como "Sem ponto de contato" | Contagens só sobre quem passa em `noSistema`. Lembra a última escolha no navegador. |
| Status | "Todos os status" + os 8 status (7.6) | Igualdade exata. |
| Nota mínima | Qualquer nota / Nota 3 ou mais / Nota 4 ou mais / Só nota 5 | `nota >= valor`. Nota vazia conta como 0. |
| Busca | Texto livre | Procura, sem diferenciar maiúscula e minúscula, em nome + empresa + cupom. |
| "Ocultar quem já veio ao workshop" | Caixa marcada por padrão | Esconde `veio_workshop = true`. |
| "Só quem tem telefone" | Desmarcada por padrão | Esconde telefone vazio. |

Mudar qualquer filtro volta a paginação para 150.

### 7.4 Ordenação
Nesta ordem de prioridade:
1. Sem potencial vai para o fim.
2. Parceiro antes dos demais.
3. Nota maior primeiro.
4. Com telefone antes de sem telefone.
5. Nome em ordem alfabética (pt-BR).

### 7.5 Contadores (sobre a lista filtrada)
| Contador | Regra |
|---|---|
| contatos | Total filtrado. |
| já contatados | Status diferente de `A contatar` e de `Sem potencial de parceria`. |
| responderam | Status em `Respondeu`, `Reunião marcada` ou `Topou`. |
| toparam | Status `Topou`. |
| sem potencial | Status `Sem potencial de parceria`. |

### 7.6 Status
Lista fixa, nesta ordem: `A contatar`, `Mensagem enviada`, `Respondeu`, `Reunião marcada`, `Topou`, `Não topou`, `Sem resposta (3 tentativas)`, `Sem potencial de parceria`.

Mudanças automáticas:
| Ação | Mudança de status |
|---|---|
| Copiar convite (mensagem 1) com sucesso | Se estava `A contatar`, vira `Mensagem enviada`. |
| Clicar em "WhatsApp" | Se estava `A contatar`, vira `Mensagem enviada`. |
| Copiar detalhes (mensagem 2) com sucesso | Se estava `A contatar` ou `Mensagem enviada`, vira `Respondeu`. |
| Botão "Sem potencial" | Vira `Sem potencial de parceria`. |
| Botão "Tem potencial" (aparece no lugar do anterior quando o contato está sem potencial) | Vira `A contatar`. |
| Seletor de status | Vira o valor escolhido. |

Toda mudança grava `status_atualizado_em = now()` e um evento. O card mostra "Atualizado dd/mm HH:MM" quando há data.

### 7.7 Ponto de contato
- Opções do seletor no card e da lista sugerida no cadastro: os nomes de `responsaveis` (ativos) somados aos pontos de contato existentes na base, exceto `Verificar` e `Outros`, em ordem alfabética pt-BR. Primeira opção: "Sem ponto de contato" (valor vazio). Se o valor atual não estiver na lista (ex.: `Verificar`), ele aparece como opção extra para não se perder.
- Responsáveis iniciais (seed de `responsaveis`): Rai Firmo, Vinicius Godoy, Pedro Galvão, Igor Freire, Marcelo Medeiros, Maria Clara Carvalho, Clebson Werner, Walter Danilo, Cleiner, João Gabriel, Josué Josadak, Emerson Matheus, Tuanne Mariz, Lucas Mega, Valdomiro, Cassio Maia, Thais Poliana, Alvaro, Leocárdio.
- Trocar o ponto de contato atualiza `ponto_contato`, grava um evento e mostra o aviso "{Primeiro nome} agora é contato de {Nome}" ou "{Primeiro nome} ficou sem ponto de contato". As contagens do filtro se atualizam na hora.

### 7.8 Mensagens (motor de texto, `render_msg`)
Variáveis:
| Variável | Valor |
|---|---|
| `{primeiro_nome}` | Primeira palavra do nome. Se estiver toda em maiúscula ou toda em minúscula, vira primeira letra maiúscula e o resto minúsculo. |
| `{nome}` | Nome completo. |
| `{empresa}` | Empresa; vazio se for vazio, `None`, `-` ou o caractere travessão (U+2014). |
| `{cupom}` | Cupom do contato (ou vazio). |
| `{data}` | `data_evento`; se vazio, "a definir". |
| `{local}` | `local`. |
| `{link}` | `link`. |

Processamento, nesta ordem:
1. Trechos entre `[[ ]]`: se alguma variável dentro do trecho estiver vazia, o trecho inteiro some. Senão, os colchetes saem e o conteúdo fica.
2. Substitui as variáveis. Variável desconhecida permanece como está.
3. Linhas em branco seguidas viram uma só.
4. `trim` no texto final.

A formatação é a do WhatsApp (`*negrito*`). Nas prévias, `*texto*` vira negrito.

Textos padrão (exatos, usados no "Voltar ao texto original" e na carga inicial de `config_mensagem`):

`tpl1`:
```
Oi, {primeiro_nome}! Tudo bem?

Separei uma vaga de cortesia para você no próximo workshop da Weevo *Gestão com IA: sua empresa menos dependente de você*. Nele mostramos, na prática, como donos de empresa estão usando IA para automatizar e delegar tarefas com qualidade.

O ingresso custa R$ 797 e estou convidando pessoalmente algumas pessoas. Mais pra frente quero conversar com você sobre uma possível parceria, mas antes faço questão que você conheça nosso trabalho de perto.

Topa vir?
```

`tpl2`:
```
Que bom, {primeiro_nome}! Seguem os detalhes:

*Data:* {data}
*Local:* {local}

[[Faça sua inscrição em {link} e use o cupom *{cupom}*. Ele zera o valor do ingresso.]]

Te espero lá!
```

Valores iniciais: `data_evento` = `07/10 (quarta-feira), às 16h` · `local` = `Weevo, R. Lafayete Lamartine, 1945, Candelária, Natal/RN` · `link` = `weevoedu.com` · `imagem_path` = `convite-07-10.png`.

### 7.9 Editor da mensagem padrão
- Bloco recolhível no topo, aberto por padrão. Título "Editar mensagem padrão de convite". O botão à direita alterna entre "Recolher" e "Abrir editor".
- Campos: Data e horário, Link de inscrição, Local, Mensagem 1 (convite), Mensagem 2 (detalhes). Mais a troca da imagem (novo na v1): upload de PNG para o bucket `convites`, que atualiza `imagem_path`.
- Chips de variáveis clicáveis inserem a variável na posição do cursor do último campo de mensagem focado (mensagem 1 por padrão).
- Prévias ao lado: mensagem 1 com o primeiro contato da lista filtrada, miniatura da imagem com botão "Copiar imagem" e mensagem 2. Elas atualizam enquanto a pessoa digita, mostram "Alterações não salvas" e não gravam nada.
- "Salvar mensagem" grava `config_mensagem` para todo o time e um evento `mensagem_padrao`. O texto de confirmação é "Salvo para todo o time".
- Se outra pessoa salvar enquanto alguém digita, o editor de quem está digitando não é sobrescrito. A atualização entra quando o foco sai dos campos.
- Aviso amarelo no topo da página quando `data_evento` está vazio.

### 7.10 Card do contato
Duas linhas à esquerda e controles à direita (ver `rowHtml` e o CSS `.row`, `.info`, `.right`):
- Linha 1: nome (negrito), empresa, etiquetas: tipo (Parceiro em dourado), Nota N (verde 4 e 5, âmbar 2 e 3, vermelho 0 e 1), segmento, "Já veio ao workshop", "Nova indicação", "Ponto de contato marcou como sem potencial" (vermelho).
- Linha 2: telefone (ou "Sem telefone" em vermelho) e cupom em fonte mono, sem quebra, mais "Atualizado dd/mm HH:MM".
- Direita, em cima: seletores "Contato" e "Status".
- Direita, embaixo: "Copiar convite" (vira "Copiar de novo" quando já contatado), "Imagem", "Detalhes", "WhatsApp" (só se houver telefone), "Sem potencial"/"Tem potencial" e "Remover" (só para nova indicação).
- Visual: card já contatado tem borda esquerda verde. Card sem potencial fica com opacidade 0,6 e borda esquerda vermelha.
- Abaixo de 1.100 px de largura vira uma coluna e os botões quebram linha.

### 7.11 Cópia e WhatsApp
- Copiar texto: `navigator.clipboard.writeText`. Se falhar, usa a alternativa com `textarea` + `execCommand('copy')`. Avisos: "Convite de {Primeiro nome} copiado", "Detalhes de {Primeiro nome} copiados", "Não deu para copiar. Tente de novo."
- Copiar imagem: busca a imagem atual e grava `ClipboardItem({'image/png': blob})`. Se der certo, aviso "Imagem copiada. Cole no WhatsApp e depois cole o convite como legenda." Se falhar, abre uma janela com a imagem grande e o texto: "Não deu para copiar a imagem direto. No computador, clique com o botão direito e escolha "Copiar imagem". No celular, toque e segure para salvar." e o botão "Fechar". A imagem precisa ser PNG para a cópia funcionar.
- WhatsApp: link `https://wa.me/{numero}?text={mensagem 1 codificada}` em nova aba. Número = só dígitos; se começar com 55 e tiver 12 ou mais dígitos, usa como está; se tiver 10 ou 11 dígitos, prefixa 55; senão, usa os dígitos como estão.

### 7.12 Nova indicação
- Botão "+ Nova indicação" abre o formulário "Nova indicação de parceiro" acima da lista.
- Campos: Nome * · Empresa · Telefone (placeholder "(84) 99999-9999") · Segmento (sugestões com os segmentos existentes) · Tipo (Parceiro [padrão] / Cliente / Não sei) · Possibilidade 0 a 5 (padrão "Sem nota") · Ponto de contato * (sugestões; vem preenchido com o filtro atual, se for uma pessoa) · Cupom (gerado pelo nome e editável).
- Validações e mensagens:
  - Nome vazio: "Preencha o nome da indicação."
  - Ponto vazio: "Escolha quem é o ponto de contato."
  - Telefone cujos 8 últimos dígitos já existam na base: "Esse telefone já está na base. Busque pelo nome antes de cadastrar de novo."
- Ao salvar: `origem = 'indicacao'`, `status = 'A contatar'`, evento `criacao`, aviso "{Primeiro nome} adicionado para {ponto}", formulário fecha.
- "Remover" (só indicações) pede confirmação no próprio botão: o primeiro clique troca o texto para "Confirmar remoção" por 4 segundos e o segundo clique remove. Remoção lógica (`removido_em`) e evento `remocao`.

### 7.13 Geração de cupom (`genCupom`)
1. Quebra o nome em palavras. Em cada palavra, tira acentos e tudo que não for letra ou número; primeira letra maiúscula e o resto minúsculo.
2. Sobrenome = última palavra. Se ela for Filho, Neto, Junior, Jr, Sobrinho, Segundo ou Terceiro e o nome tiver mais de 2 palavras, usa a penúltima.
3. Código = `Convidado_{Primeiro}_{Sobrenome}`, ou `Convidado_{Primeiro}` se o nome tiver uma palavra só.
4. Se o código já existir na base, acrescenta `_2`, `_3`… até ficar único.
5. No banco, `cupom` é `unique`. Em caso de conflito ao salvar, gera o próximo sufixo.

### 7.14 Exportação ("Copiar acompanhamento")
- Considera a lista filtrada e pega só contatos com status registrado, ponto alterado ou nova indicação.
- Copia TSV com cabeçalho: `Nome	Empresa	Telefone	Ponto de contato	Cupom	Status	Data	Nova indicação	Ponto alterado` (Data em dd/mm HH:MM; as duas últimas colunas com "Sim" ou vazio).
- Avisos: "{N} linhas copiadas. Cole na planilha." · "Nenhuma alteração nesse filtro ainda" · "Não deu para copiar."
- Na v1, acrescentar o botão "Baixar CSV" com as mesmas colunas, porque o TSV pela área de transferência falha em listas grandes em alguns navegadores.

### 7.15 Paginação e estado vazio
- Mostra 150 cards. O botão "Mostrar mais ({N} restantes)" carrega mais 150.
- Lista vazia: "Nenhum contato com esses filtros. Desmarque "Ocultar quem já veio ao workshop" ou troque o ponto de contato."

### 7.16 Indicador de conexão
No topo à direita: ponto verde com "Acompanhamento compartilhado com o time" quando o tempo real está conectado, e ponto âmbar com "Sem conexão com o acompanhamento" quando cai. Sem conexão, os botões de alteração mostram erro e não fingem que salvaram ("Não consegui salvar o status. Tente de novo.").

## 8. Histórico (novo na v1)
- Todo evento da lista em `eventos.tipo` é gravado com usuário e horário.
- No card, o clique em "Atualizado dd/mm HH:MM" abre um painel simples com o histórico daquele contato, do mais recente para o mais antigo, no formato "dd/mm HH:MM · {usuário} · {de} → {para}".
- Não existe tela de relatório na v1. As consultas são feitas direto no Supabase.

## 9. Carga inicial (importação)
1. Script `scripts/seed.ts` (idempotente, usa `upsert` por `id`) que lê `seed/contatos.json` e popula `contatos`.
2. Campos do JSON: `id, nome, empresa, telefone, segmento, tipo, nota, ponto_contato_original, ponto_contato, veio_workshop, status, status_atualizado_em, cupom, origem`. `nota` vazia vira `null`; `cupom` vazio vira `null`; `status_atualizado_em` vazio vira `null`.
3. Para cada contato com `status_atualizado_em` preenchido, grava um evento `status` com `de = 'A contatar'`, `para = status`, `em = status_atualizado_em` e `usuario_email = 'importacao'`.
4. Popula `responsaveis` (lista do item 7.7) e `config_mensagem` (item 7.8). Envia `public/convite-07-10.png` para o bucket `convites`.
5. Números de conferência depois da carga (o script imprime e falha se divergir):
   - 1.051 contatos; 196 com `tipo = 'Parceiro'`; 167 com `veio_workshop = true`; 8 sem cupom; 0 cupons repetidos.
   - Status: 1.019 `A contatar`, 24 `Sem potencial de parceria`, 3 `Mensagem enviada`, 3 `Respondeu`, 1 `Topou`, 1 `Reunião marcada`.

**Atenção na virada:** o seed é uma foto de 01/10/2026 às 18h43. Se o time continuar usando o artefato depois disso, o que for marcado lá não está no seed. Combine um horário de virada, pare de usar o artefato e peça uma exportação nova antes de rodar a carga.

## 10. Requisitos não funcionais
- Lista com até 2.000 contatos, filtragem e busca no navegador em menos de 100 ms. Carregar todos os contatos uma vez e filtrar no cliente, como hoje.
- Primeira tela em menos de 2 s no 4G.
- Funciona no Chrome, Edge e Safari atuais, no computador e no celular (a partir de 400 px de largura, sem rolagem lateral).
- Tema claro e escuro, seguindo o sistema, com os tokens de cor do artefato.
- Acessibilidade: todos os controles com rótulo, foco visível e contraste WCAG AA.
- Segurança e LGPD: repositório privado. O `seed/` com telefones nunca vai para repositório público. Chaves do Supabase só em variáveis de ambiente, e a `service_role` só no script de carga, nunca no navegador.

## 11. Critérios de aceite (a v1 só está pronta quando tudo passar)
1. Depois da carga, os números do item 9.5 batem.
2. Com o filtro "Pedro Galvão" e "Ocultar quem já veio ao workshop" marcado, a lista e os contadores são iguais aos do artefato atual com os mesmos filtros.
3. "Copiar convite" no Arnaud Silva cola exatamente o texto do `tpl1` com "Oi, Arnaud! Tudo bem?" e não deixa linha em branco duplicada.
4. "Detalhes" num contato sem cupom não mostra a frase de inscrição (regra `[[ ]]`).
5. Copiar convite de um contato `A contatar` muda o status para `Mensagem enviada`, grava evento e aparece em outro navegador logado em até 3 segundos, sem recarregar.
6. "Sem potencial" leva o card para o fim da lista, com a etiqueta vermelha e o contador atualizado. "Tem potencial" desfaz.
7. Trocar o ponto de contato tira o card do filtro antigo, coloca no novo e atualiza as contagens do seletor.
8. Cadastrar "Maria Teste Souza" gera o cupom `Convidado_Maria_Souza`. Telefone repetido é bloqueado com a mensagem do item 7.12.
9. "Copiar imagem" cola a arte no WhatsApp Web (Chrome). Quando a cópia falha, a janela com a imagem abre.
10. "Copiar acompanhamento" cola na planilha com as 9 colunas na ordem do item 7.14.
11. Sem login, nenhuma rota e nenhuma consulta ao banco devolve dados.
12. Cada alteração aparece no histórico do contato com usuário e horário.

## 12. Plano de implementação (ordem sugerida)
1. Projeto Next.js + Supabase, tabelas, RLS, Realtime e login por link mágico com lista de autorizados.
2. Script de carga e conferência dos números do item 9.5.
3. Portar a página do artefato (CSS e estrutura) como componente, lendo do banco. Manter a lógica de filtros, ordenação e mensagens como funções puras em `lib/`, cobertas por testes unitários com os casos do item 11.
4. Escritas (status, ponto, sem potencial, indicação, remoção, mensagem padrão) via RPC com evento na mesma transação.
5. Tempo real e indicador de conexão.
6. Histórico no card, upload de imagem e botão "Baixar CSV".
7. Rodar os critérios de aceite, fazer a virada de dados e o deploy na Vercel.

## 13. Pendências de negócio (não bloqueiam a v1)
1. "Cleiner" (27 contatos) e "Clebson Werner" podem ser a mesma pessoa. Se forem, unificar no banco com um evento `ponto_contato`.
2. Há 21 parceiros sem dono (11 em "Verificar" e 10 sem ponto de contato). Precisam ser distribuídos.
3. A lista de status da aba Listas da planilha não tem "Sem potencial de parceria". Se a planilha continuar sendo usada, incluir a opção lá.
