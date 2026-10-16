-- Código de fora do sistema ligado a um ponto de contato. Pedido do Bruno em 16/10/2026.
--
-- Na aba Parceiros > Anfitriões não identificados, códigos como CONVIDADO_CASSIO_MAIA e CONVIDADO_IGOR são convites
-- de pontos de contato (Cassio Maia, Igor Freire). Ligado ao ponto de contato, quem já usou o código e os próximos
-- usos contam como convidados dele (seção Pontos de contato e "Agradecer / Informar"), e o código sai da lista.
-- A carteira de quem já está com outro ponto de contato não muda sozinha: o CRM mostra esses casos para decidir.
-- Só acrescenta: não apaga dados. Para desfazer: supabase/reverter/0022_codigo_de_ponto_de_contato.sql

alter table public.codigos_externos add column ponto_contato text references public.responsaveis(nome) on update cascade;
alter table public.codigos_externos drop constraint if exists codigos_externos_situacao_check;
alter table public.codigos_externos drop constraint if exists codigos_externos_check;
alter table public.codigos_externos add constraint codigos_externos_situacao_check check (situacao in ('anfitriao', 'ignorado', 'ponto'));
alter table public.codigos_externos add constraint codigos_externos_check check (
  (situacao = 'anfitriao') = (anfitriao_id is not null) and (situacao = 'ponto') = (ponto_contato is not null));

-- Liga o código a um ponto de contato. Admin e Operação.
create or replace function public.ligar_codigo_ponto(p_codigo text, p_ponto text, p_motivo text default '')
returns public.codigos_externos
language plpgsql security definer set search_path = '' as $$
declare v public.codigos_externos; v_cod text := lower(trim(coalesce(p_codigo, '')));
begin
  perform public._exigir_operacao();
  if v_cod !~ '^[a-z0-9_-]{3,40}$' then raise exception 'codigo_invalido'; end if;
  if not exists (select 1 from public.responsaveis where nome = p_ponto) then raise exception 'ponto_invalido'; end if;
  insert into public.codigos_externos (codigo, situacao, anfitriao_id, ponto_contato, motivo, resolvido_por)
  values (v_cod, 'ponto', null, p_ponto, left(trim(coalesce(p_motivo, '')), 300), public.email_atual())
  on conflict (codigo) do update set situacao = 'ponto', anfitriao_id = null, ponto_contato = excluded.ponto_contato,
    motivo = excluded.motivo, resolvido_em = now(), resolvido_por = excluded.resolvido_por
  returning * into v;
  perform public._evento(null, 'codigo_externo', v_cod, 'ponto de contato ' || p_ponto);
  return v;
end $$;

-- As decisões antigas (anfitrião ou "não é anfitrião") limpam o ponto de contato.
create or replace function public.resolver_codigo_externo(p_codigo text, p_anfitriao text, p_motivo text default '')
returns public.codigos_externos
language plpgsql security definer set search_path = '' as $$
declare v public.codigos_externos; v_cod text := lower(trim(coalesce(p_codigo, '')));
begin
  perform public._exigir_operacao();
  if v_cod !~ '^[a-z0-9_-]{3,40}$' then raise exception 'codigo_invalido'; end if;
  if p_anfitriao is not null and not exists (select 1 from public.anfitrioes where contato_id = p_anfitriao) then
    raise exception 'anfitriao_nao_encontrado';
  end if;
  insert into public.codigos_externos (codigo, situacao, anfitriao_id, motivo, resolvido_por)
  values (v_cod, case when p_anfitriao is null then 'ignorado' else 'anfitriao' end, p_anfitriao, left(trim(coalesce(p_motivo, '')), 300), public.email_atual())
  on conflict (codigo) do update set situacao = excluded.situacao, anfitriao_id = excluded.anfitriao_id, ponto_contato = null,
    motivo = excluded.motivo, resolvido_em = now(), resolvido_por = excluded.resolvido_por
  returning * into v;
  perform public._evento(p_anfitriao, 'codigo_externo', v_cod, coalesce(p_anfitriao, 'não é anfitrião'));
  return v;
end $$;

revoke execute on function public.ligar_codigo_ponto(text, text, text) from public, anon;
grant execute on function public.ligar_codigo_ponto(text, text, text) to authenticated;
