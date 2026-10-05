-- Cada pessoa vê só os contatos da própria carteira (ponto de contato = responsável ligado ao login).
-- Admin e Operação continuam vendo tudo (Operação precisa da base inteira para o CRM de Parceiros).
-- Pedido do Raí em 05/10/2026.

alter table public.usuarios_autorizados add column responsavel text references public.responsaveis(nome) on update cascade;

-- Liga automaticamente quem tem o mesmo nome (sem diferenciar acento e maiúscula).
update public.usuarios_autorizados u set responsavel = r.nome
  from public.responsaveis r
 where u.responsavel is null
   and lower(translate(r.nome, 'áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ', 'aaaaeeiooouCAAAAEEIOOOUC')) =
       lower(translate(coalesce(u.nome, ''), 'áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ', 'aaaaeeiooouCAAAAEEIOOOUC'));

create or replace function public.meu_responsavel() returns text
language sql stable security definer set search_path = '' as $$
  select responsavel from public.usuarios_autorizados where email = public.email_atual()
$$;

create or replace function public.ve_tudo() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.usuarios_autorizados u where u.email = public.email_atual() and (u.admin or u.operacao))
$$;

-- Pode ver/mexer neste contato?
create or replace function public.pode_ver_contato(p_ponto text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.ve_tudo() or (p_ponto is not null and p_ponto <> '' and p_ponto = public.meu_responsavel())
$$;

-- Leitura
drop policy "time le" on public.contatos;
create policy "carteira le" on public.contatos for select to authenticated
  using ((select public.eh_autorizado()) and public.pode_ver_contato(ponto_contato));

drop policy "time le" on public.eventos;
create policy "carteira le" on public.eventos for select to authenticated
  using ((select public.eh_autorizado()) and (
    (select public.ve_tudo()) or contato_id is null
    or exists (select 1 from public.contatos c where c.id = contato_id and c.ponto_contato = (select public.meu_responsavel()))
  ));

drop policy "time le" on public.cupons_avulsos;
create policy "carteira le" on public.cupons_avulsos for select to authenticated
  using ((select public.eh_autorizado()) and ((select public.ve_tudo()) or criado_por = (select auth.uid())));

-- Escrita: as funções conferem se o contato é da carteira de quem pede.
create or replace function public._exigir_carteira(p_id text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare v_ponto text;
begin
  perform public._exigir_autorizado();
  if public.ve_tudo() then return; end if;
  select ponto_contato into v_ponto from public.contatos where id = p_id;
  if not public.pode_ver_contato(v_ponto) then raise exception 'fora_da_carteira' using errcode = '42501'; end if;
end $$;

create or replace function public.mudar_status(p_id text, p_status text) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v_antes public.contatos; v_depois public.contatos;
begin
  perform public._exigir_carteira(p_id);
  select * into v_antes from public.contatos where id = p_id and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  update public.contatos set status = p_status, status_atualizado_em = now() where id = p_id returning * into v_depois;
  perform public._evento(p_id, 'status', v_antes.status, p_status);
  return v_depois;
end $$;

create or replace function public.registrar_acao(p_id text, p_tipo text) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v public.contatos; v_novo text; v_antes text;
begin
  perform public._exigir_autorizado();
  if p_tipo not in ('copia_convite', 'copia_detalhes', 'copia_imagem', 'abrir_whatsapp') then
    raise exception 'acao_invalida';
  end if;
  if p_id is null then
    perform public._evento(null, p_tipo, null, null);
    return null;
  end if;
  perform public._exigir_carteira(p_id);
  select * into v from public.contatos where id = p_id and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  perform public._evento(p_id, p_tipo, null, null);
  if p_tipo in ('copia_convite', 'abrir_whatsapp') and v.status = 'A contatar' then
    v_novo := 'Primeira mensagem enviada';
  elsif p_tipo = 'copia_detalhes' and v.status in ('A contatar', 'Primeira mensagem enviada') then
    v_novo := 'Aceitou o convite';
  end if;
  if v_novo is not null then
    v_antes := v.status;
    update public.contatos set status = v_novo, status_atualizado_em = now() where id = p_id returning * into v;
    perform public._evento(p_id, 'status', v_antes, v_novo);
  end if;
  return v;
end $$;

create or replace function public.mudar_ponto(p_id text, p_ponto text) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v_antes public.contatos; v_depois public.contatos;
begin
  perform public._exigir_carteira(p_id);
  select * into v_antes from public.contatos where id = p_id and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  update public.contatos set ponto_contato = coalesce(trim(p_ponto), '') where id = p_id returning * into v_depois;
  perform public._evento(p_id, 'ponto_contato', v_antes.ponto_contato, v_depois.ponto_contato);
  return v_depois;
end $$;

create or replace function public.mudar_tipo(p_id text, p_tipo text) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v_antes public.contatos; v_depois public.contatos;
begin
  perform public._exigir_carteira(p_id);
  select * into v_antes from public.contatos where id = p_id and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  update public.contatos set tipo = coalesce(p_tipo, '') where id = p_id returning * into v_depois;
  perform public._evento(p_id, 'tipo', v_antes.tipo, v_depois.tipo);
  return v_depois;
end $$;

create or replace function public.remover_indicacao(p_id text) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v public.contatos;
begin
  perform public._exigir_carteira(p_id);
  update public.contatos set removido_em = now()
   where id = p_id and origem = 'indicacao' and removido_em is null
  returning * into v;
  if not found then raise exception 'so_indicacao_pode_ser_removida'; end if;
  perform public._evento(p_id, 'remocao', v.nome, null);
  return v;
end $$;

create or replace function public.definir_cupom(p_id text, p_cupom text) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v public.contatos; v_base text := trim(p_cupom); v_c text := trim(p_cupom); i int := 2;
begin
  perform public._exigir_carteira(p_id);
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

revoke execute on function public.meu_responsavel(), public.ve_tudo(), public.pode_ver_contato(text), public._exigir_carteira(text) from public, anon;
grant execute on function public.meu_responsavel(), public.ve_tudo(), public.pode_ver_contato(text) to authenticated;
revoke execute on function public._exigir_carteira(text) from authenticated;
