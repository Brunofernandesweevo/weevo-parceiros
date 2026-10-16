-- Desfaz a migração 0020 (cupom único do anfitrião) sem apagar dados: a tabela cupons_anfitriao e a coluna
-- convidados.cupom_usado ficam guardadas; só a função de criar sai e codigo_em_uso volta a ser como na 0012.
drop function if exists public.criar_cupom_anfitriao(text, text, int, int);
drop function if exists public._nome_curto(text);
create or replace function public.codigo_em_uso(p_codigo text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.contatos where lower(cupom) = lower(p_codigo))
      or exists (select 1 from public.codigos where lower(codigo) = lower(p_codigo))
      or exists (select 1 from public.cupons_avulsos where lower(codigo) = lower(p_codigo))
      or exists (select 1 from public.cupons_ponto where lower(codigo) = lower(p_codigo))
$$;
