-- CRM novo do Workshop em Collab (POP-COL-001). Pedido do Bruno em 27/11/2026.
--
-- Tudo que hoje fica na planilha "Controle de Parceiros Weevo" passa a viver aqui:
-- 1) collab_parceiros: o Registro de abordagens + as etapas do POP (de "Parceiros a abordar" ao pós-workshop).
-- 2) collab_mensagens: as mensagens padrão (coluna "Forma de abordagem" da planilha), com a etapa em que entram.
-- 3) collab_perfis: a Base de perfis (de onde saem as Sugestões).
-- 4) collab_historico: cada mudança de etapa, com quem mudou e quando.
-- Quem ainda usa a planilha continua podendo: o script da planilha manda as linhas para /api/integracao/planilha-collab.
-- Só acrescenta: não mexe em nenhuma tabela do CRM antigo. Para desfazer: supabase/reverter/0026_collab.sql

create table public.collab_parceiros (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  empresa text not null default '',
  whatsapp text not null default '',
  segmento text not null default '',
  -- Motivação do POP (etapa 1): A descobrir, Dinheiro, Status ou Social.
  motivacao text not null default 'A descobrir' check (motivacao in ('A descobrir', 'Dinheiro', 'Status', 'Social')),
  quem_aborda text not null default 'Bruno',
  forma_abordagem text not null default '',
  etapa text not null default 'a_abordar' check (etapa in
    ('a_abordar', 'abordado', 'reuniao', 'acordo', 'kit', 'presenca', 'workshop', 'pos', 'concluido', 'descartado')),
  etapa_desde timestamptz not null default now(),
  resposta text not null default '',
  abordado_em date,
  data_collab date,
  hora_collab text not null default '',
  -- Contrapartida financeira escolhida na reunião: "10% de comissão" ou "20% de desconto na Imersão".
  contrapartida text not null default '',
  cupom text not null default '',
  lp_url text not null default '',
  inscritos int,
  presentes int,
  observacao text not null default '',
  por_que text not null default '',
  nota int,
  -- Passo a passo de cada etapa: { "id_do_passo": "2026-11-27T10:00:00Z" } para os passos feitos.
  checklist jsonb not null default '{}',
  motivo_saida text not null default '',
  origem text not null default 'sistema' check (origem in ('sistema', 'planilha', 'sugestao')),
  -- Linha da planilha (8 últimos dígitos do WhatsApp ou nome) e o último valor que a planilha mandou de cada campo:
  -- só o que mudou na planilha sobrescreve o sistema.
  chave_planilha text unique,
  planilha_ultimo jsonb not null default '{}',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  atualizado_por text not null default ''
);
create index collab_parceiros_etapa on public.collab_parceiros (etapa);

create table public.collab_historico (
  id bigint generated always as identity primary key,
  parceiro_id uuid not null references public.collab_parceiros (id) on delete cascade,
  tipo text not null,
  de text,
  para text,
  usuario_email text not null default '',
  em timestamptz not null default now()
);
create index collab_historico_parceiro on public.collab_historico (parceiro_id, em desc);

create table public.collab_mensagens (
  id bigint generated always as identity primary key,
  forma text not null unique,
  etapa text not null default 'a_abordar',
  texto text not null,
  padrao boolean not null default false,
  ordem int not null default 0,
  atualizado_em timestamptz not null default now()
);

create table public.collab_perfis (
  chave text primary key,
  nome text not null default '',
  empresa text not null default '',
  telefone text not null default '',
  perfil text not null default '',
  nota int,
  icp text not null default '',
  situacao_icp text not null default '',
  segmento text not null default '',
  potencial_collab text not null default '',
  motivo_collab text not null default '',
  resumo text not null default '',
  motivos_icp text not null default '',
  ponto_contato text not null default '',
  excluido text not null default '',
  -- Todas as colunas da Base de perfis, como vieram da planilha.
  dados jsonb not null default '{}',
  atualizado_em timestamptz not null default now()
);

-- Quem mexeu, quando, e o histórico das etapas.
create or replace function public._collab_antes() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := coalesce(nullif(auth.jwt() ->> 'email', ''), new.atualizado_por, '');
  if tg_op = 'UPDATE' and new.etapa is distinct from old.etapa then
    new.etapa_desde := now();
  end if;
  return new;
end $$;

create or replace function public._collab_depois() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.collab_historico (parceiro_id, tipo, de, para, usuario_email)
      values (new.id, 'criado', null, new.etapa, coalesce(auth.jwt() ->> 'email', ''));
  elsif new.etapa is distinct from old.etapa then
    insert into public.collab_historico (parceiro_id, tipo, de, para, usuario_email)
      values (new.id, 'etapa', old.etapa, new.etapa, coalesce(auth.jwt() ->> 'email', ''));
  end if;
  return null;
end $$;

create trigger antes before insert or update on public.collab_parceiros for each row execute function public._collab_antes();
create trigger depois after insert or update on public.collab_parceiros for each row execute function public._collab_depois();

-- Só Admin e Operação (o mesmo time do CRM de Parceiros antigo).
alter table public.collab_parceiros enable row level security;
alter table public.collab_historico enable row level security;
alter table public.collab_mensagens enable row level security;
alter table public.collab_perfis enable row level security;

create policy "operacao le" on public.collab_parceiros for select to authenticated using ((select public.eh_operacao()));
create policy "operacao inclui" on public.collab_parceiros for insert to authenticated with check ((select public.eh_operacao()));
create policy "operacao muda" on public.collab_parceiros for update to authenticated using ((select public.eh_operacao()));
create policy "operacao apaga" on public.collab_parceiros for delete to authenticated using ((select public.eh_operacao()));

create policy "operacao le" on public.collab_historico for select to authenticated using ((select public.eh_operacao()));

create policy "operacao le" on public.collab_mensagens for select to authenticated using ((select public.eh_operacao()));
create policy "operacao inclui" on public.collab_mensagens for insert to authenticated with check ((select public.eh_operacao()));
create policy "operacao muda" on public.collab_mensagens for update to authenticated using ((select public.eh_operacao()));
create policy "operacao apaga" on public.collab_mensagens for delete to authenticated using ((select public.eh_operacao()));

create policy "operacao le" on public.collab_perfis for select to authenticated using ((select public.eh_operacao()));
create policy "operacao muda" on public.collab_perfis for update to authenticated using ((select public.eh_operacao()));

revoke all on public.collab_parceiros, public.collab_historico, public.collab_mensagens, public.collab_perfis from anon;
grant select, insert, update, delete on public.collab_parceiros, public.collab_mensagens to authenticated;
grant select on public.collab_historico to authenticated;
grant select, update on public.collab_perfis to authenticated;
revoke execute on function public._collab_antes(), public._collab_depois() from public, anon, authenticated;

-- Mensagens padrão que o Bruno usa hoje (aba Workshop em Collab, coluna P "Forma de abordagem"), sem mudar uma vírgula.
insert into public.collab_mensagens (forma, etapa, texto, padrao, ordem) values
('Workshop em Collab', 'a_abordar',
 'Oi, {nome}, tudo bem? Aqui é o {remetente}, da Weevo. A gente fez há pouco um workshop Gestão com IA numa turma só para os convidados de uma parceira, e o resultado foi muito bom. Pensei em fazer o mesmo com você: uma turma exclusiva para os seus clientes, sem custo para eles, com o convite saindo em seu nome. Faz sentido a gente conversar 15 minutos sobre isso?',
 true, 1),
('Workshop segmentado (Plano)', 'a_abordar',
 'Oi, {nome}, tudo bem? Aqui é o {remetente}, da Weevo, de Natal. A gente faz workshops práticos de IA para donos de empresa no RN. Pensei em uma ideia para o público de vocês: um workshop em parceria, sem custo para vocês. Faz sentido? E você é a pessoa certa para falar disso? Se não for, me indica quem é.',
 false, 2),
('Collab: sigo a conversa que o Raí começou', 'a_abordar',
 E'Oi, {nome}, tudo certo? Aqui é o {remetente}, da Weevo. Prazer!\n\nO Raí me falou de você e da ideia de fazer uma turma do workshop Gestão com IA só com os seus clientes.\n\nTenho uma apresentação curtinha que mostra o que os seus clientes recebem, o que você ganha com a parceria e qual é a sua parte, que é bem simples. Posso te mandar por aqui?',
 false, 3),
('Collab: como funciona (continuação da conversa)', 'abordado',
 E'{nome}, segue como funciona o Workshop em Collab, a turma exclusiva para os seus clientes.\n\n*O workshop:* Gestão com IA, presencial, 4 horas, aqui na sede da Weevo (R. Lafayete Lamartine, 1945, Candelária). É mão na massa: cada dono sai com o mapa do que hoje depende dele, o próprio critério de decisão documentado e a primeira versão de uma solução com IA já rodando.\n\n*A turma:* só para os seus convidados, até 25 pessoas.\n\n*Depois do workshop:* cada convidado que participou ganha uma sessão individual de 1 hora com a gente, para olhar o caso da empresa dele.\n\n*Custo:* o workshop sai por R$ 797 por pessoa. Nessa turma não tem custo nenhum, nem para você nem para os seus convidados.\n\n*Sua parte:* escolher a data com a gente e convidar seus clientes em seu nome. A gente cria um cupom com o seu nome para eles se inscreverem. O resto fica com a Weevo.\n\nQual semana fica melhor pra você?',
 false, 4);
