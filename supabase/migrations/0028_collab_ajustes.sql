-- 0028: ajustes do CRM novo do Workshop em Collab que o time edita na tela.
-- Por enquanto só a meta do topo do funil: quantos collabs (realizados ou agendados) e até quando.

create table public.collab_ajustes (
  chave text primary key,
  valor jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now(),
  atualizado_por text not null default ''
);

create or replace function public._collab_ajustes_antes() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := coalesce(auth.jwt() ->> 'email', '');
  return new;
end $$;
create trigger collab_ajustes_antes before insert or update on public.collab_ajustes
  for each row execute function public._collab_ajustes_antes();

alter table public.collab_ajustes enable row level security;
create policy "operacao le" on public.collab_ajustes for select to authenticated using ((select public.eh_operacao()));
create policy "operacao inclui" on public.collab_ajustes for insert to authenticated with check ((select public.eh_operacao()));
create policy "operacao muda" on public.collab_ajustes for update to authenticated using ((select public.eh_operacao()));

revoke all on public.collab_ajustes from anon;
grant select, insert, update on public.collab_ajustes to authenticated;
revoke execute on function public._collab_ajustes_antes() from public, anon, authenticated;

-- A meta que estava fixa na tela: 3 collabs até 23/12/2026.
insert into public.collab_ajustes (chave, valor) values ('meta', '{"quantidade": 3, "ate": "2026-12-23"}');
