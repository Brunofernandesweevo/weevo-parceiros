-- Anfitriões não identificados: cupons usados no weevoedu.com que não são de nenhum anfitrião, ponto de contato,
-- convite ao parceiro ou cortesia do sistema (ex.: SCOPO100, CARBONE100). Pedido do Bruno em 14/10/2026.
--
-- Cada código fica registrado com o que foi decidido: ligado a um anfitrião (quem usou vira convidado dele, e os
-- próximos usos também) ou marcado como "não é anfitrião" (código genérico, convite pessoal...). Sem linha aqui,
-- o código aparece como pendente na aba Parceiros > Anfitriões não identificados.
-- Só acrescenta: não altera nem apaga dados que já existem.

create table public.codigos_externos (
  codigo text primary key check (codigo = lower(codigo) and codigo ~ '^[a-z0-9_-]{3,40}$'),
  situacao text not null check (situacao in ('anfitriao', 'ignorado')),
  anfitriao_id text references public.anfitrioes(contato_id),
  motivo text not null default '',
  resolvido_em timestamptz not null default now(),
  resolvido_por text,
  check ((situacao = 'anfitriao') = (anfitriao_id is not null))
);
alter table public.codigos_externos enable row level security;
create policy "operacao le" on public.codigos_externos for select to authenticated using ((select public.ve_tudo()));
revoke all on public.codigos_externos from anon;
revoke insert, update, delete on public.codigos_externos from authenticated;

-- Liga o código a um anfitrião ou marca como "não é anfitrião". Admin e Operação.
-- Criar os convidados de quem já usou fica com o servidor (/api/parceiros/codigo-externo), que chama esta função antes.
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
  on conflict (codigo) do update set situacao = excluded.situacao, anfitriao_id = excluded.anfitriao_id, motivo = excluded.motivo,
    resolvido_em = now(), resolvido_por = excluded.resolvido_por
  returning * into v;
  perform public._evento(p_anfitriao, 'codigo_externo', v_cod, coalesce(p_anfitriao, 'não é anfitrião'));
  return v;
end $$;

-- Volta o código para pendente.
create or replace function public.reabrir_codigo_externo(p_codigo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_operacao();
  delete from public.codigos_externos where codigo = lower(trim(coalesce(p_codigo, '')));
  perform public._evento(null, 'codigo_externo', lower(trim(coalesce(p_codigo, ''))), 'reaberto');
end $$;

revoke execute on function public.resolver_codigo_externo(text, text, text), public.reabrir_codigo_externo(text) from public, anon;
grant execute on function public.resolver_codigo_externo(text, text, text), public.reabrir_codigo_externo(text) to authenticated;
