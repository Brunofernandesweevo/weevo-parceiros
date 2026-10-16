-- Desfaz a migração 0017 (garantir anfitrião). Volta as regras exatamente como estavam na 0006/0012.
-- Não apaga dados: anfitriões e cupons criados automaticamente continuam lá. Para ver quais foram:
--   select contato_id, para as base_codigo, em from public.eventos where tipo = 'anfitriao_criado' order by em;
-- Para tirá-los de circulação sem apagar: update public.anfitrioes set situacao = 'inativo' where contato_id in (...);

drop trigger if exists garantir_anfitriao on public.contatos;
drop function if exists public._contato_garantir_anfitriao();
drop function if exists public.garantir_anfitriao(text);
drop function if exists public._garantir_anfitriao(text);
drop function if exists public._base_codigo_livre(text);

-- gerar_codigos como na 0006 (com a regra dentro dela) e sem a função interna.
create or replace function public.gerar_codigos(p_anfitriao text, p_mes date default null) returns setof public.codigos
language plpgsql security definer set search_path = '' as $$
declare
  a public.anfitrioes;
  v_mes date := date_trunc('month', coalesce(p_mes, (now() at time zone 'America/Sao_Paulo')::date))::date;
  v_prox int;
  i int;
begin
  perform public._exigir_operacao();
  select * into a from public.anfitrioes where contato_id = p_anfitriao for update;
  if not found then raise exception 'anfitriao_nao_encontrado'; end if;
  if a.situacao <> 'ativo' then raise exception 'anfitriao_nao_ativo'; end if;
  select coalesce(max(numero), 0) + 1 into v_prox from public.codigos where anfitriao_id = p_anfitriao;

  if a.periodicidade = 'mensal' then
    update public.codigos set situacao = 'expirado'
     where anfitriao_id = p_anfitriao and mes < v_mes and situacao in ('livre', 'enviado');
    if not exists (select 1 from public.codigos where anfitriao_id = p_anfitriao and mes = v_mes and not extra) then
      for i in 0 .. a.quantidade - 1 loop
        insert into public.codigos (codigo, anfitriao_id, numero, mes, desconto, max_usos)
        values ('Convidados_' || a.base_codigo || '_' || lpad((v_prox + i)::text, 2, '0'), p_anfitriao, v_prox + i, v_mes, a.desconto, a.usos_por_codigo);
      end loop;
    end if;
    return query select * from public.codigos where anfitriao_id = p_anfitriao and mes = v_mes order by numero;
  else
    if not exists (select 1 from public.codigos where anfitriao_id = p_anfitriao and not extra) then
      for i in 0 .. a.quantidade - 1 loop
        insert into public.codigos (codigo, anfitriao_id, numero, mes, desconto, max_usos)
        values ('Convidados_' || a.base_codigo || '_' || lpad((v_prox + i)::text, 2, '0'), p_anfitriao, v_prox + i, null, a.desconto, a.usos_por_codigo);
      end loop;
    end if;
    return query select * from public.codigos where anfitriao_id = p_anfitriao order by numero;
  end if;
end $$;
drop function if exists public._gerar_codigos(text, date);

-- mudar_status como na 0012: recusa "Anfitrião ativo" sem cadastro ativo.
create or replace function public.mudar_status(p_id text, p_status text) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v_antes public.contatos; v_depois public.contatos;
begin
  perform public._exigir_carteira(p_id);
  select * into v_antes from public.contatos where id = p_id and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  if p_status = 'Anfitrião ativo' and v_antes.status <> p_status
     and not exists (select 1 from public.anfitrioes where contato_id = p_id and situacao = 'ativo') then
    raise exception 'precisa_cadastro_parceiro';
  end if;
  update public.contatos set status = p_status, status_atualizado_em = now() where id = p_id returning * into v_depois;
  perform public._evento(p_id, 'status', v_antes.status, p_status);
  return v_depois;
end $$;
