-- Define o cupom pessoal (Convidado_Nome_Sobrenome) de um contato que ainda não tem. Admin e Operação.
-- O código chega já no padrão (gerado na tela); aqui só garante que não repete em nenhum tipo de código.
create or replace function public.definir_cupom(p_id text, p_cupom text) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v public.contatos; v_base text := trim(p_cupom); v_c text := trim(p_cupom); i int := 2;
begin
  perform public._exigir_operacao();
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
revoke execute on function public.definir_cupom(text, text) from public, anon;
grant execute on function public.definir_cupom(text, text) to authenticated;
