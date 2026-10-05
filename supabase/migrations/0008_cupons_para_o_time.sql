-- Criação de cupons vai para a página de convites (pedido do Raí em 05/10/2026):
-- qualquer pessoa liberada cria Convite ao parceiro e Cortesia Weevo. Código livre continua só com o admin.
-- Pacotes de anfitrião continuam só com Admin e Operação (tabelas do CRM de Parceiros).

drop policy "operacao le" on public.cupons_avulsos;
drop policy "operacao inclui" on public.cupons_avulsos;
create policy "time le" on public.cupons_avulsos for select to authenticated using ((select public.eh_autorizado()));
create policy "time inclui" on public.cupons_avulsos for insert to authenticated
  with check ((select public.eh_autorizado()) and (not codigo_livre or (select public.eh_admin())));

create or replace function public.definir_cupom(p_id text, p_cupom text) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v public.contatos; v_base text := trim(p_cupom); v_c text := trim(p_cupom); i int := 2;
begin
  perform public._exigir_autorizado();
  if v_base !~ '^[A-Za-z0-9_-]{3,36}$' then raise exception 'codigo_invalido'; end if;
  select * into v from public.contatos where id = p_id and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  if v.cupom is not null then return v; end if;
  while public.codigo_em_uso(v_c) loop
    v_c := v_base || '_' || i;
    i := i + 1;
  end loop;
  update public.contatos set cupom = v_c where id = p_id returning * into v;
  perform public._evento(p_id, 'cupom', null, v_c);
  return v;
end $$;
