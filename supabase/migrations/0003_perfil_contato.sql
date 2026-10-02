-- Perfil do contato (pedido do Raí em 02/10/2026).
-- Todos os contatos passam a aparecer na lista. Quem estava sem tipo vira "Potencial cliente" (tipo = 'Cliente'),
-- e o ponto de contato pode mudar o perfil para Parceiro, Potencial cliente ou Nenhum perfil.

-- 1) contatos sem tipo viram potencial cliente, com registro no histórico
with mudados as (
  update public.contatos set tipo = 'Cliente' where tipo = '' returning id
)
insert into public.eventos (contato_id, tipo, de, para, usuario_email)
select id, 'tipo', '', 'Cliente', 'inclusão da base completa' from mudados;

-- 2) o banco só aceita os três perfis
alter table public.contatos add constraint contatos_tipo_valido check (tipo in ('Parceiro', 'Cliente', ''));

-- 3) troca de perfil pelo ponto de contato
create or replace function public.mudar_tipo(p_id text, p_tipo text) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v_antes public.contatos; v_depois public.contatos;
begin
  perform public._exigir_autorizado();
  select * into v_antes from public.contatos where id = p_id and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  update public.contatos set tipo = coalesce(p_tipo, '') where id = p_id returning * into v_depois;
  perform public._evento(p_id, 'tipo', v_antes.tipo, v_depois.tipo);
  return v_depois;
end $$;

revoke execute on function public.mudar_tipo(text, text) from public, anon;
grant execute on function public.mudar_tipo(text, text) to authenticated;
