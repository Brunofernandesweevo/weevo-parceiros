-- Cupom único do anfitrião (parceiro). Pedido do Bruno em 16/10/2026.
--
-- Igual ao do ponto de contato: um cupom no nome do parceiro (ex.: Convidados_Ricardo_Sousa), que ele repassa e
-- várias pessoas usam. Quem usou vira convidado dele (conta na aba Anfitriões e no "Agradecer"). O pacote numerado
-- (Convidados_RicardoSousa_01...) continua existindo, à parte.
-- 1) cupons_anfitriao: um cupom por anfitrião, com o controle de criação no weevoedu.com.
-- 2) convidados.cupom_usado: qual cupom de vários usos a pessoa usou (o pacote fica em convidados.codigo).
-- 3) criar_cupom_anfitriao: cria (ou devolve, se já existe) o cupom do anfitrião. Admin e Operação.
-- Só acrescenta: não altera nem apaga dados. Para desfazer: supabase/reverter/0020_cupom_unico_anfitriao.sql

create table public.cupons_anfitriao (
  codigo text primary key check (codigo ~ '^[A-Za-z0-9_-]{3,40}$'),
  anfitriao_id text not null unique references public.anfitrioes(contato_id),
  desconto int not null default 100 check (desconto between 1 and 100),
  max_usos int check (max_usos > 0),
  stripe_criado_em timestamptz,
  stripe_id text,
  stripe_erro text,
  criado_em timestamptz not null default now()
);
create unique index cupons_anfitriao_codigo_lower on public.cupons_anfitriao (lower(codigo));
create trigger auditar after insert or update or delete on public.cupons_anfitriao for each row execute function public._auditar();
alter table public.cupons_anfitriao enable row level security;
create policy "operacao le" on public.cupons_anfitriao for select to authenticated using ((select public.eh_operacao()));
revoke all on public.cupons_anfitriao from anon;
revoke insert, update, delete on public.cupons_anfitriao from authenticated;

alter table public.convidados add column cupom_usado text;

-- O código não pode repetir nenhum outro cupom do sistema.
create or replace function public.codigo_em_uso(p_codigo text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.contatos where lower(cupom) = lower(p_codigo))
      or exists (select 1 from public.codigos where lower(codigo) = lower(p_codigo))
      or exists (select 1 from public.cupons_avulsos where lower(codigo) = lower(p_codigo))
      or exists (select 1 from public.cupons_ponto where lower(codigo) = lower(p_codigo))
      or exists (select 1 from public.cupons_anfitriao where lower(codigo) = lower(p_codigo))
$$;

-- Nome curto para o código: primeiro nome + primeiro sobrenome ("Nelson Pedroza Magalhães Alves Viana" -> "Nelson Pedroza").
create or replace function public._nome_curto(p text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(string_agg(w, ' ' order by n), '') from (
    select w, n from regexp_split_to_table(trim(coalesce(p, '')), '\s+') with ordinality as t(w, n)
     where w <> '' and lower(w) not in ('de', 'da', 'do', 'das', 'dos', 'e')
     order by n limit 2) x
$$;

-- Cupom do anfitrião. Sem código escolhido: Convidados_Nome_Sobrenome (se já existir, _2, _3...).
create or replace function public.criar_cupom_anfitriao(p_anfitriao text, p_codigo text default null, p_desconto int default 100, p_max_usos int default null)
returns public.cupons_anfitriao
language plpgsql security definer set search_path = '' as $$
declare
  v public.cupons_anfitriao;
  v_nome text;
  v_base text;
  v_codigo text := nullif(trim(coalesce(p_codigo, '')), '');
  i int := 2;
begin
  perform public._exigir_operacao();
  if not exists (select 1 from public.anfitrioes where contato_id = p_anfitriao) then raise exception 'anfitriao_nao_encontrado'; end if;
  if coalesce(p_desconto, 0) not between 1 and 100 then raise exception 'desconto_invalido'; end if;
  if p_max_usos is not null and p_max_usos < 1 then raise exception 'quantidade_invalida'; end if;
  select * into v from public.cupons_anfitriao where anfitriao_id = p_anfitriao;
  if found then return v; end if;
  if v_codigo is not null then
    if v_codigo !~ '^[A-Za-z0-9_-]{3,40}$' then raise exception 'codigo_invalido'; end if;
    if public.codigo_em_uso(v_codigo) then raise exception 'codigo_em_uso'; end if;
  else
    select nome into v_nome from public.contatos where id = p_anfitriao;
    v_base := 'Convidados_' || public._nome_no_codigo(public._nome_curto(v_nome));
    if length(v_base) < 14 then raise exception 'codigo_invalido'; end if;
    v_codigo := v_base;
    while public.codigo_em_uso(v_codigo) loop
      v_codigo := v_base || '_' || i;
      i := i + 1;
    end loop;
  end if;
  insert into public.cupons_anfitriao (codigo, anfitriao_id, desconto, max_usos)
  values (v_codigo, p_anfitriao, p_desconto, p_max_usos)
  returning * into v;
  return v;
end $$;

revoke execute on function public._nome_curto(text) from public, anon, authenticated;
revoke execute on function public.criar_cupom_anfitriao(text, text, int, int) from public, anon;
grant execute on function public.criar_cupom_anfitriao(text, text, int, int) to authenticated;
