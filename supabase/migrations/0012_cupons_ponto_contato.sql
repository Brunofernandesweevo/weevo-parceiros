-- Cupons dos pontos de contato e cadastro obrigatório para "Anfitrião ativo". Pedido do Bruno em 13/10/2026.
--
-- 1) Cupons numerados no nome do ponto de contato (Convidados_Igor_Freire_01, 02...): o ponto de contato repassa a
--    quem quiser convidar. Quando alguém se inscreve com o cupom no weevoedu.com, o servidor liga o cupom ao contato
--    (acha pelo telefone ou cria na carteira do ponto de contato) e o leva para "Se inscreveu no workshop".
-- 2) "Anfitrião ativo" só pelo cadastro de parceiro: a mudança manual para essa etapa passa a ser recusada; quem leva
--    o contato até ela é a ativação do parceiro (gatilho da migração 0006).
-- Só acrescenta: não altera nem apaga dados que já existem.

-- ============ 1) CUPONS DOS PONTOS DE CONTATO ============

create table public.cupons_ponto (
  codigo text primary key check (codigo ~ '^[A-Za-z0-9_-]{3,40}$'),
  ponto_contato text not null check (ponto_contato <> ''),
  numero int not null check (numero > 0),
  desconto int not null default 100 check (desconto between 1 and 100),
  max_usos int not null default 1 check (max_usos > 0),
  -- Quem usou: preenchido pelo servidor quando a inscrição chega do weevoedu.com.
  contato_id text references public.contatos(id),
  usado_em timestamptz,
  stripe_id text,
  stripe_criado_em timestamptz,
  stripe_erro text,
  criado_por uuid references auth.users(id) default auth.uid(),
  criado_em timestamptz not null default now(),
  unique (ponto_contato, numero)
);
create index cupons_ponto_lower on public.cupons_ponto (lower(codigo));

alter table public.cupons_ponto enable row level security;
-- Admin e Operação veem tudo; cada pessoa vê os cupons no próprio nome. Gravação só pela função abaixo e pelo servidor.
create policy "carteira le" on public.cupons_ponto for select to authenticated
  using ((select public.eh_autorizado()) and ((select public.ve_tudo()) or ponto_contato = (select public.meu_responsavel())));
revoke all on public.cupons_ponto from anon;
revoke insert, update, delete on public.cupons_ponto from authenticated;

-- O código continua único no sistema todo.
create or replace function public.codigo_em_uso(p_codigo text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.contatos where lower(cupom) = lower(p_codigo))
      or exists (select 1 from public.codigos where lower(codigo) = lower(p_codigo))
      or exists (select 1 from public.cupons_avulsos where lower(codigo) = lower(p_codigo))
      or exists (select 1 from public.cupons_ponto where lower(codigo) = lower(p_codigo))
$$;

-- "Maria Clara Carvalho" -> "Maria_Clara_Carvalho" (sem acento, só letras, números e _; até 26 caracteres).
create or replace function public._nome_no_codigo(p text) returns text
language sql immutable set search_path = '' as $$
  select left(trim(both '_' from regexp_replace(
    translate(trim(coalesce(p, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'),
    '[^A-Za-z0-9]+', '_', 'g')), 26)
$$;

-- Cria p_quantidade cupons novos no nome do ponto de contato, com numeração contínua. Admin e Operação.
create or replace function public.criar_cupons_ponto(p_ponto text, p_quantidade int default 1, p_desconto int default 100)
returns setof public.cupons_ponto
language plpgsql security definer set search_path = '' as $$
declare
  v_ponto text := trim(coalesce(p_ponto, ''));
  v_base text := public._nome_no_codigo(p_ponto);
  v_prox int;
  v_codigo text;
  i int;
begin
  perform public._exigir_operacao();
  if v_ponto = '' or length(v_base) < 2 then raise exception 'ponto_invalido'; end if;
  if coalesce(p_quantidade, 0) not between 1 and 20 then raise exception 'quantidade_invalida'; end if;
  if coalesce(p_desconto, 0) not between 1 and 100 then raise exception 'desconto_invalido'; end if;
  -- O padrão Convidados_X_NN também é o dos anfitriões: um anfitrião com o mesmo nome no código geraria códigos iguais.
  if exists (select 1 from public.anfitrioes where lower(base_codigo) = lower(v_base)) then raise exception 'base_de_anfitriao'; end if;
  select coalesce(max(numero), 0) into v_prox from public.cupons_ponto where ponto_contato = v_ponto;
  for i in 1..p_quantidade loop
    v_prox := v_prox + 1;
    v_codigo := 'Convidados_' || v_base || '_' || lpad(v_prox::text, 2, '0');
    while public.codigo_em_uso(v_codigo) loop
      v_prox := v_prox + 1;
      v_codigo := 'Convidados_' || v_base || '_' || lpad(v_prox::text, 2, '0');
    end loop;
    return query insert into public.cupons_ponto (codigo, ponto_contato, numero, desconto)
      values (v_codigo, v_ponto, v_prox, p_desconto) returning *;
  end loop;
end $$;

-- E o contrário: anfitrião novo não pode usar o nome no código de um ponto de contato que já tem cupons.
create or replace function public._base_livre_de_ponto() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.cupons_ponto where lower(public._nome_no_codigo(ponto_contato)) = lower(new.base_codigo)) then
    raise exception 'base_de_ponto_contato';
  end if;
  return new;
end $$;
create trigger base_livre_de_ponto before insert or update of base_codigo on public.anfitrioes
  for each row execute function public._base_livre_de_ponto();

revoke execute on function public.criar_cupons_ponto(text, int, int), public._nome_no_codigo(text), public._base_livre_de_ponto() from public, anon;
revoke execute on function public._base_livre_de_ponto() from authenticated;
grant execute on function public.criar_cupons_ponto(text, int, int) to authenticated;

-- Quem usou cupom de ponto de contato também aparece para o dono do cupom.
drop policy "carteira le" on public.usos_cupom;
create policy "carteira le" on public.usos_cupom for select to authenticated
  using ((select public.eh_autorizado()) and (
    (select public.ve_tudo())
    or exists (select 1 from public.contatos c where lower(c.cupom) = lower(codigo) and c.ponto_contato = (select public.meu_responsavel()))
    or exists (select 1 from public.cupons_avulsos a where lower(a.codigo) = lower(codigo) and a.criado_por = (select auth.uid()))
    or exists (select 1 from public.cupons_ponto p where lower(p.codigo) = lower(codigo) and p.ponto_contato = (select public.meu_responsavel()))
  ));

-- ============ 2) "ANFITRIÃO ATIVO" SÓ PELO CADASTRO DE PARCEIRO ============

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
