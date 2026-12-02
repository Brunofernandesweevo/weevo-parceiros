-- 0031: CRM novo do Workshop em Collab. "Tornar parceiro padrão" num card concluído.
-- Parceiro padrão é quem passa a mandar convidados todo mês. padrao_desde marca quando virou padrão
-- (vazio = não é padrão). O controle de cada mês fica em collab_padrao_mes:
-- se a Weevo já ofereceu os convites do mês, quantos ele convidou e quantos convidados dele vieram.

alter table public.collab_parceiros add column padrao_desde timestamptz;

create table public.collab_padrao_mes (
  parceiro_id uuid not null references public.collab_parceiros(id) on delete cascade,
  mes text not null check (mes ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  oferecido boolean not null default false,
  oferecido_em date,
  convidados int check (convidados >= 0),
  vieram int check (vieram >= 0),
  obs text not null default '',
  atualizado_em timestamptz not null default now(),
  atualizado_por text not null default '',
  primary key (parceiro_id, mes)
);

create or replace function public._collab_padrao_mes_antes() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := coalesce(auth.jwt() ->> 'email', '');
  return new;
end $$;
create trigger collab_padrao_mes_antes before insert or update on public.collab_padrao_mes
  for each row execute function public._collab_padrao_mes_antes();

alter table public.collab_padrao_mes enable row level security;
create policy "operacao le" on public.collab_padrao_mes for select to authenticated using ((select public.eh_operacao()));
create policy "operacao inclui" on public.collab_padrao_mes for insert to authenticated with check ((select public.eh_operacao()));
create policy "operacao muda" on public.collab_padrao_mes for update to authenticated using ((select public.eh_operacao()));
create policy "operacao apaga" on public.collab_padrao_mes for delete to authenticated using ((select public.eh_operacao()));

revoke all on public.collab_padrao_mes from anon;
grant select, insert, update, delete on public.collab_padrao_mes to authenticated;
revoke execute on function public._collab_padrao_mes_antes() from public, anon, authenticated;
