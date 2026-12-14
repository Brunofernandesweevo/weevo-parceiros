-- Desfaz a 0034: volta a função da 0026 e tira as datas do sim e do acordo.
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
revoke execute on function public._collab_antes() from public, anon, authenticated;

alter table public.collab_parceiros drop column if exists acordo_em;
alter table public.collab_parceiros drop column if exists sim_em;
