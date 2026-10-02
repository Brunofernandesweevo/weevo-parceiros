-- Acompanhamento dos cupons das novas indicações (pedido do Raí em 02/10/2026).
-- O admin marca, na tela de Administração, que já criou o cupom na plataforma de inscrição.

alter table public.contatos
  add column cupom_criado_em timestamptz,
  add column cupom_criado_por uuid references auth.users(id);

create or replace function public.marcar_cupom_criado(p_id text, p_criado boolean) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v_antes public.contatos; v_depois public.contatos;
begin
  if not public.eh_admin() then raise exception 'so_admin' using errcode = '42501'; end if;
  select * into v_antes from public.contatos where id = p_id for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  update public.contatos
     set cupom_criado_em = case when p_criado then now() end,
         cupom_criado_por = case when p_criado then auth.uid() end
   where id = p_id returning * into v_depois;
  perform public._evento(p_id, 'cupom_criado',
    case when v_antes.cupom_criado_em is null then 'Não' else 'Sim' end,
    case when p_criado then 'Sim' else 'Não' end);
  return v_depois;
end $$;

revoke execute on function public.marcar_cupom_criado(text, boolean) from public, anon;
grant execute on function public.marcar_cupom_criado(text, boolean) to authenticated;
