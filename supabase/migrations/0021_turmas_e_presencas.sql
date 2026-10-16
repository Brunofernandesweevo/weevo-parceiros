-- Turmas do workshop, presenças e telefone dos pontos de contato. Pedido do Bruno em 16/10/2026.
--
-- 1) edicoes vira o cadastro de turmas (fonte única de data e horário): horário de início de verdade, modalidade,
--    status e vagas opcional. O texto "horario" (usado nas mensagens antigas) passa a ser preenchido sozinho
--    a partir do início ("17h", "17h30"). Continua uma turma por dia.
-- 2) presencas: quem esteve em cada turma. Fonte "acesso" (entrou na sala, registro que começou em 09/10/2026)
--    ou "manual" (marcada no CRM, para turmas antigas). O questionário prévio nunca conta como presença.
-- 3) usos_cupom.whatsapp_questionario: o WhatsApp informado no questionário, só para reconhecer a pessoa.
-- 4) responsaveis.telefone: WhatsApp do ponto de contato (botão "Abrir no WhatsApp" do Agradecer / Informar).
-- 5) Pré-cadastro das próximas turmas: 21/10/2026 às 17h e 24/10/2026 às 9h, presenciais e abertas.
-- Só acrescenta: não apaga dados. Para desfazer: supabase/reverter/0021_turmas_e_presencas.sql

alter table public.edicoes add column inicio time;
alter table public.edicoes add column modalidade text not null default 'presencial' check (modalidade in ('presencial', 'online'));
alter table public.edicoes add column status text not null default 'aberta' check (status in ('aberta', 'lotada', 'encerrada', 'cancelada'));
alter table public.edicoes alter column capacidade drop not null;
alter table public.edicoes alter column capacidade drop default;
alter table public.edicoes alter column horario set default '';
alter table public.edicoes alter column local set default '';

-- "17:00" -> "17h"; "17:30" -> "17h30".
create or replace function public._hora_texto(p time) returns text
language sql immutable set search_path = '' as $$
  select case when p is null then '' when extract(minute from p) = 0 then extract(hour from p)::int || 'h'
    else extract(hour from p)::int || 'h' || to_char(p, 'MI') end
$$;

create or replace function public._edicao_horario() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.inicio is not null then new.horario := public._hora_texto(new.inicio); end if;
  return new;
end $$;
create trigger horario before insert or update on public.edicoes for each row execute function public._edicao_horario();

create table public.presencas (
  id bigint generated always as identity primary key,
  -- Uma linha por pessoa por dia e fonte: data | fonte | 8 últimos dígitos do WhatsApp (ou e-mail, ou nome).
  chave text not null unique,
  data date not null,
  nome text not null default '',
  whatsapp text not null default '',
  email text not null default '',
  fonte text not null check (fonte in ('acesso', 'manual')),
  registrado_em timestamptz not null default now(),
  registrado_por text not null default ''
);
create index presencas_data on public.presencas (data);
create trigger auditar after insert or update or delete on public.presencas for each row execute function public._auditar();
alter table public.presencas enable row level security;
create policy "operacao le" on public.presencas for select to authenticated using ((select public.eh_operacao()));
create policy "operacao inclui" on public.presencas for insert to authenticated with check ((select public.eh_operacao()) and fonte = 'manual');
create policy "operacao apaga" on public.presencas for delete to authenticated using ((select public.eh_operacao()) and fonte = 'manual');
revoke all on public.presencas from anon;

alter table public.usos_cupom add column whatsapp_questionario text not null default '';
alter table public.responsaveis add column telefone text not null default '';

insert into public.edicoes (data, inicio, modalidade, status) values
  ('2026-10-21', '17:00', 'presencial', 'aberta'),
  ('2026-10-24', '09:00', 'presencial', 'aberta')
on conflict (data) do nothing;

revoke execute on function public._hora_texto(time), public._edicao_horario() from public, anon, authenticated;
