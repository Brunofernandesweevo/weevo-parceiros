-- Um cupom só por ponto de contato (Convidados_Rai_Firmo), usado por várias pessoas. Pedido do Bruno em 14/10/2026.
-- Substitui os cupons numerados (Convidados_Rai_Firmo_01, _02...) da migração 0012.
--
-- 1) O limite de usos passa a ser opcional (vazio = sem limite).
-- 2) Os cupons numerados que ainda não existem no weevoedu.com e ninguém usou são trocados pelo cupom único
--    do ponto de contato (o Bruno pediu a troca dos 2 do Raí). Os que já existem no site ficam como estão.
-- 3) criar_cupom_ponto: cria (ou devolve, se já existe) o cupom único do ponto de contato.
-- Quem usou cada cupom continua em usos_cupom; usos com código parecido aparecem no CRM com um alerta.

alter table public.cupons_ponto alter column max_usos drop not null;
alter table public.cupons_ponto alter column max_usos set default null;

-- 2) Troca dos numerados ainda pendentes (nunca criados no site, ninguém usou).
with trocados as (
  delete from public.cupons_ponto
   where stripe_criado_em is null and contato_id is null and codigo ~ '_[0-9]{2,}$'
  returning ponto_contato, desconto
)
insert into public.cupons_ponto (codigo, ponto_contato, numero, desconto, max_usos)
select distinct on (t.ponto_contato) 'Convidados_' || public._nome_no_codigo(t.ponto_contato), t.ponto_contato,
       coalesce((select max(numero) from public.cupons_ponto p where p.ponto_contato = t.ponto_contato), 0) + 1, t.desconto, null
  from trocados t
 where not exists (select 1 from public.cupons_ponto p where lower(p.codigo) = lower('Convidados_' || public._nome_no_codigo(t.ponto_contato)))
 order by t.ponto_contato;

-- 3) Cupom único do ponto de contato. Admin e Operação.
create or replace function public.criar_cupom_ponto(p_ponto text, p_desconto int default 100, p_max_usos int default null)
returns public.cupons_ponto
language plpgsql security definer set search_path = '' as $$
declare
  v_ponto text := trim(coalesce(p_ponto, ''));
  v_codigo text := 'Convidados_' || public._nome_no_codigo(p_ponto);
  v public.cupons_ponto;
begin
  perform public._exigir_operacao();
  if v_ponto = '' or length(public._nome_no_codigo(p_ponto)) < 2 then raise exception 'ponto_invalido'; end if;
  if coalesce(p_desconto, 0) not between 1 and 100 then raise exception 'desconto_invalido'; end if;
  if p_max_usos is not null and p_max_usos < 1 then raise exception 'quantidade_invalida'; end if;
  select * into v from public.cupons_ponto where lower(codigo) = lower(v_codigo);
  if found then return v; end if;
  if public.codigo_em_uso(v_codigo) then raise exception 'codigo_em_uso'; end if;
  insert into public.cupons_ponto (codigo, ponto_contato, numero, desconto, max_usos)
  values (v_codigo, v_ponto, coalesce((select max(numero) from public.cupons_ponto where ponto_contato = v_ponto), 0) + 1, p_desconto, p_max_usos)
  returning * into v;
  return v;
end $$;

revoke execute on function public.criar_cupom_ponto(text, int, int) from public, anon;
grant execute on function public.criar_cupom_ponto(text, int, int) to authenticated;
