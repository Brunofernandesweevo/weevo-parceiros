-- Excluir um possível parceiro pelo Funil do CRM de Parceiros. Pedido do Bruno em 14/10/2026.
--
-- Exclusão suave, como a de indicações: o contato some das listas (removido_em), mas o registro e o histórico ficam,
-- para dar para desfazer. Só Admin e Operação. Anfitrião cadastrado não pode ser excluído por aqui.
-- A rotina pós-workshop não recadastra quem foi excluído (o telefone continua no banco).
-- Só acrescenta: não altera nem apaga dados que já existem.

create or replace function public.excluir_contato(p_id text, p_motivo text default '') returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v public.contatos;
begin
  perform public._exigir_operacao();
  if exists (select 1 from public.anfitrioes where contato_id = p_id) then raise exception 'e_anfitriao'; end if;
  update public.contatos set removido_em = now() where id = p_id and removido_em is null returning * into v;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  perform public._evento(p_id, 'remocao', v.nome, nullif(left(trim(coalesce(p_motivo, '')), 300), ''));
  return v;
end $$;

revoke execute on function public.excluir_contato(text, text) from public, anon;
grant execute on function public.excluir_contato(text, text) to authenticated;
