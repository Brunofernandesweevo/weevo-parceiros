-- CRM de Parceiros (etapa 2 do canal, Manual Anfitriões v4 + decisões do Raí em 02/10/2026).
-- Anfitrião = contato que recebe códigos para presentear clientes.
--   Programa "parceiro": 5 cortesias por mês (100%), códigos Convidados_[Base]_NN, numeração contínua entre meses
--     (o lp-weevo nunca recicla um código, nem inativo).
--   Programa "cliente": 3 presentes com 50%, uma vez só, códigos Amigos_[Base]_NN.
-- Só Admin e Operação acessam. Pontos de contato não veem nada disto.

-- ============ PERFIL OPERAÇÃO ============

alter table public.usuarios_autorizados add column operacao boolean not null default false;

create or replace function public.eh_operacao() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.usuarios_autorizados u where u.email = public.email_atual() and (u.admin or u.operacao))
$$;

-- Rotas do servidor (chave secreta) também podem operar.
create or replace function public._exigir_operacao() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' and not public.eh_operacao() then
    raise exception 'so_operacao' using errcode = '42501';
  end if;
end $$;

-- ============ PARÂMETROS ============

create table public.config_programa (
  id smallint primary key default 1 check (id = 1),
  valor_imersao numeric not null default 3997,
  percentual_comissao numeric not null default 20,
  prazo_compra_dias int not null default 30,
  cortesias_parceiro int not null default 5,
  desconto_parceiro int not null default 100,
  presentes_cliente int not null default 3,
  desconto_cliente int not null default 50,
  capacidade_padrao int not null default 40
);
insert into public.config_programa (id) values (1);

-- ============ TABELAS ============

create table public.anfitrioes (
  contato_id text primary key references public.contatos(id),
  programa text not null check (programa in ('parceiro', 'cliente')),
  situacao text not null default 'candidato' check (situacao in ('candidato', 'treinado', 'ativo', 'pausado', 'inativo')),
  base_codigo text not null unique check (base_codigo ~ '^[A-Za-z0-9]{2,24}$'),
  motivacao text check (motivacao in ('Dinheiro', 'Status', 'Social')),
  retribuicao text check (retribuicao in ('comissao', 'repasse', 'reconhecimento')),
  onda text not null default '',
  icp_relacao boolean not null default false,
  icp_carteira boolean not null default false,
  icp_ganha_ia boolean not null default false,
  icp_nao_vende_ia boolean not null default false,
  icp_viu_workshop boolean not null default false,
  treino_em date,
  nomes_treino text not null default '',
  responsavel text not null default '',
  acordos text not null default '',
  notas text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.edicoes (
  id bigint generated always as identity primary key,
  data date not null unique,
  horario text not null default '16h',
  local text not null default '',
  capacidade int not null default 40,
  observacoes text not null default '',
  criado_em timestamptz not null default now()
);

create table public.codigos (
  codigo text primary key check (codigo ~ '^[A-Za-z0-9_-]{3,40}$'),
  anfitriao_id text not null references public.anfitrioes(contato_id),
  numero int not null,
  mes date,
  desconto int not null,
  situacao text not null default 'livre' check (situacao in ('livre', 'enviado', 'usado', 'expirado')),
  stripe_id text,
  stripe_criado_em timestamptz,
  stripe_desativado_em timestamptz,
  stripe_erro text,
  criado_em timestamptz not null default now(),
  unique (anfitriao_id, numero)
);
create index on public.codigos (anfitriao_id, mes);

create table public.convidados (
  id uuid primary key default gen_random_uuid(),
  anfitriao_id text not null references public.anfitrioes(contato_id),
  codigo text unique references public.codigos(codigo),
  edicao_id bigint references public.edicoes(id),
  nome text not null,
  whatsapp text not null default '',
  email text not null default '',
  empresa text not null default '',
  cargo text not null default '',
  funcionarios text not null default '',
  dono boolean,
  etapa text not null default 'Convite enviado' check (etapa in (
    'Convite enviado', 'Inscrito', 'Confirmado', 'Presente', 'Ausente', 'Comprou a imersão', 'Não comprou', 'Desistiu')),
  inscrito_em timestamptz,
  confirmado_em timestamptz,
  toque_d5_em timestamptz,
  toque_d3_em timestamptz,
  toque_d2_em timestamptz,
  ligacao_d1_em timestamptz,
  toque_d0_em timestamptz,
  closer_em timestamptz,
  nps smallint check (nps between 0 and 10),
  comprou_em date,
  valor_imersao numeric,
  observacoes text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index on public.convidados (anfitriao_id);
create index on public.convidados (edicao_id);

create table public.edicao_anfitriao (
  edicao_id bigint not null references public.edicoes(id),
  anfitriao_id text not null references public.anfitrioes(contato_id),
  lista_d2_em timestamptz,
  relatorio_d1_em timestamptz,
  primary key (edicao_id, anfitriao_id)
);

create table public.comissoes (
  id bigint generated always as identity primary key,
  convidado_id uuid not null unique references public.convidados(id),
  anfitriao_id text not null references public.anfitrioes(contato_id),
  base numeric not null,
  percentual numeric not null,
  valor numeric not null,
  competencia date not null,
  status text not null default 'prevista' check (status in ('prevista', 'aprovada', 'paga', 'cancelada')),
  aprovada_em timestamptz,
  aprovada_por uuid references auth.users(id),
  paga_em date,
  observacao text not null default '',
  criado_em timestamptz not null default now()
);

-- ============ HISTÓRICO AUTOMÁTICO ============
-- Toda inclusão, alteração e exclusão nas tabelas do CRM vira um evento, com só os campos que mudaram.

create or replace function public._auditar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_de jsonb := '{}';
  v_para jsonb := '{}';
  k text;
begin
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(v_new) loop
      if k <> 'atualizado_em' and (v_old -> k) is distinct from (v_new -> k) then
        v_de := v_de || jsonb_build_object(k, v_old -> k);
        v_para := v_para || jsonb_build_object(k, v_new -> k);
      end if;
    end loop;
    if v_para = '{}' then return new; end if;
  else
    v_de := v_old;
    v_para := v_new;
  end if;
  insert into public.eventos (contato_id, tipo, de, para, usuario_id, usuario_email)
  values (
    coalesce(v_new ->> 'anfitriao_id', v_old ->> 'anfitriao_id', v_new ->> 'contato_id', v_old ->> 'contato_id'),
    'crm_' || tg_table_name || '_' || lower(tg_op), v_de::text, v_para::text,
    auth.uid(), coalesce(nullif(public.email_atual(), ''), 'sistema'));
  return coalesce(new, old);
end $$;

create or replace function public._tocar_atualizado() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

create trigger tocar before update on public.anfitrioes for each row execute function public._tocar_atualizado();
create trigger tocar before update on public.convidados for each row execute function public._tocar_atualizado();

create trigger auditar after insert or update or delete on public.anfitrioes for each row execute function public._auditar();
create trigger auditar after insert or update or delete on public.codigos for each row execute function public._auditar();
create trigger auditar after insert or update or delete on public.convidados for each row execute function public._auditar();
create trigger auditar after insert or update or delete on public.edicoes for each row execute function public._auditar();
create trigger auditar after insert or update or delete on public.edicao_anfitriao for each row execute function public._auditar();
create trigger auditar after insert or update or delete on public.comissoes for each row execute function public._auditar();

-- ============ REGRAS DO CONVIDADO ============

-- Antes de gravar: datas de cada etapa e devolução do código quando o convidado desiste.
create or replace function public._convidado_antes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.etapa is distinct from old.etapa then
    if new.etapa in ('Inscrito', 'Confirmado', 'Presente', 'Ausente', 'Comprou a imersão', 'Não comprou') and new.inscrito_em is null then
      new.inscrito_em := now();
    end if;
    if new.etapa in ('Confirmado', 'Presente', 'Comprou a imersão', 'Não comprou') and new.confirmado_em is null then
      new.confirmado_em := now();
    end if;
    if new.etapa = 'Comprou a imersão' and new.comprou_em is null then
      new.comprou_em := current_date;
    end if;
    if new.etapa = 'Desistiu' and new.codigo is not null then
      -- O código não foi usado: volta para o anfitrião usar com outro cliente.
      update public.codigos set situacao = 'livre' where codigo = new.codigo and situacao <> 'expirado';
      new.observacoes := trim(new.observacoes || ' Código devolvido: ' || new.codigo || '.');
      new.codigo := null;
    end if;
  end if;
  if new.codigo is not null and new.etapa <> 'Desistiu' then
    update public.codigos
       set situacao = case when new.etapa = 'Convite enviado' then 'enviado' else 'usado' end
     where codigo = new.codigo and situacao in ('livre', 'enviado', 'usado');
  end if;
  if tg_op = 'UPDATE' and old.codigo is not null and new.codigo is distinct from old.codigo and new.etapa <> 'Desistiu' then
    update public.codigos set situacao = 'livre' where codigo = old.codigo and situacao = 'enviado';
  end if;
  return new;
end $$;
create trigger antes before insert or update on public.convidados for each row execute function public._convidado_antes();

-- Depois de gravar: comissão prevista e avanço da etapa do anfitrião no funil da etapa 1.
create or replace function public._convidado_depois() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a public.anfitrioes;
  cfg public.config_programa;
  v_data_edicao date;
  v_base numeric;
  v_presentes int;
  v_compras int;
  v_meta text;
  v_atual text;
  ordem text[] := array['A contatar', 'Primeira mensagem enviada', 'Demonstrou interesse', 'Se inscreveu no workshop',
    'Veio no workshop', 'Fez a primeira indicação', 'Continuou indicando', 'Teve indicação fechada na imersão'];
begin
  select * into a from public.anfitrioes where contato_id = new.anfitriao_id;
  select * into cfg from public.config_programa where id = 1;

  -- Comissão: só programa parceiro com retribuição em dinheiro, compra até N dias depois da edição.
  if new.etapa = 'Comprou a imersão' and a.programa = 'parceiro' and a.retribuicao = 'comissao' then
    select data into v_data_edicao from public.edicoes where id = new.edicao_id;
    if v_data_edicao is null or new.comprou_em <= v_data_edicao + cfg.prazo_compra_dias then
      v_base := coalesce(new.valor_imersao, cfg.valor_imersao);
      insert into public.comissoes (convidado_id, anfitriao_id, base, percentual, valor, competencia)
      values (new.id, new.anfitriao_id, v_base, cfg.percentual_comissao, round(v_base * cfg.percentual_comissao / 100),
              date_trunc('month', new.comprou_em)::date)
      on conflict (convidado_id) do update
        set status = 'prevista', base = excluded.base, valor = excluded.valor, competencia = excluded.competencia
        where public.comissoes.status = 'cancelada';
    end if;
  elsif tg_op = 'UPDATE' and old.etapa = 'Comprou a imersão' then
    update public.comissoes set status = 'cancelada', observacao = trim(observacao || ' Venda desfeita.')
     where convidado_id = new.id and status in ('prevista', 'aprovada');
  end if;

  -- Etapa do anfitrião (contato): só avança, nunca volta, e não mexe em quem foi marcado sem perfil ou sem interesse.
  select count(*) filter (where etapa in ('Presente', 'Comprou a imersão', 'Não comprou')),
         count(*) filter (where etapa = 'Comprou a imersão')
    into v_presentes, v_compras
    from public.convidados where anfitriao_id = new.anfitriao_id;
  v_meta := case when v_compras > 0 then 'Teve indicação fechada na imersão'
                 when v_presentes >= 2 then 'Continuou indicando'
                 when v_presentes = 1 then 'Fez a primeira indicação' end;
  select status into v_atual from public.contatos where id = new.anfitriao_id;
  if v_meta is not null and array_position(ordem, v_atual) is not null
     and array_position(ordem, v_meta) > array_position(ordem, v_atual) then
    update public.contatos set status = v_meta, status_atualizado_em = now() where id = new.anfitriao_id;
    insert into public.eventos (contato_id, tipo, de, para, usuario_id, usuario_email)
    values (new.anfitriao_id, 'status', v_atual, v_meta, auth.uid(), 'automático (CRM de Parceiros)');
  end if;
  return new;
end $$;
create trigger depois after insert or update on public.convidados for each row execute function public._convidado_depois();

-- Comissão: só o admin aprova e marca como paga.
create or replace function public._comissao_antes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status and new.status in ('aprovada', 'paga') then
    if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' and not public.eh_admin() then
      raise exception 'so_admin_aprova_comissao' using errcode = '42501';
    end if;
    if new.status = 'aprovada' then
      new.aprovada_em := now();
      new.aprovada_por := auth.uid();
    end if;
    if new.status = 'paga' then
      if old.status <> 'aprovada' then raise exception 'comissao_precisa_ser_aprovada'; end if;
      new.paga_em := coalesce(new.paga_em, current_date);
    end if;
  end if;
  return new;
end $$;
create trigger antes before update on public.comissoes for each row execute function public._comissao_antes();

-- ============ CÓDIGOS ============

-- Gera os códigos do anfitrião: parceiro ativo recebe as cortesias do mês (uma vez por mês);
-- cliente recebe os presentes uma vez só. Ao virar o mês, os códigos livres do mês anterior expiram.
create or replace function public.gerar_codigos(p_anfitriao text, p_mes date default null) returns setof public.codigos
language plpgsql security definer set search_path = '' as $$
declare
  a public.anfitrioes;
  cfg public.config_programa;
  v_mes date := date_trunc('month', coalesce(p_mes, (now() at time zone 'America/Sao_Paulo')::date))::date;
  v_prox int;
  v_qtd int;
  i int;
begin
  perform public._exigir_operacao();
  select * into a from public.anfitrioes where contato_id = p_anfitriao for update;
  if not found then raise exception 'anfitriao_nao_encontrado'; end if;
  select * into cfg from public.config_programa where id = 1;
  select coalesce(max(numero), 0) + 1 into v_prox from public.codigos where anfitriao_id = p_anfitriao;

  if a.programa = 'parceiro' then
    if a.situacao <> 'ativo' then raise exception 'anfitriao_nao_ativo'; end if;
    update public.codigos set situacao = 'expirado'
     where anfitriao_id = p_anfitriao and mes < v_mes and situacao in ('livre', 'enviado');
    if not exists (select 1 from public.codigos where anfitriao_id = p_anfitriao and mes = v_mes) then
      for i in 0 .. cfg.cortesias_parceiro - 1 loop
        insert into public.codigos (codigo, anfitriao_id, numero, mes, desconto)
        values ('Convidados_' || a.base_codigo || '_' || lpad((v_prox + i)::text, 2, '0'), p_anfitriao, v_prox + i, v_mes, cfg.desconto_parceiro);
      end loop;
    end if;
    return query select * from public.codigos where anfitriao_id = p_anfitriao and mes = v_mes order by numero;
  else
    if not exists (select 1 from public.codigos where anfitriao_id = p_anfitriao) then
      v_qtd := cfg.presentes_cliente;
      for i in 0 .. v_qtd - 1 loop
        insert into public.codigos (codigo, anfitriao_id, numero, mes, desconto)
        values ('Amigos_' || a.base_codigo || '_' || lpad((v_prox + i)::text, 2, '0'), p_anfitriao, v_prox + i, null, cfg.desconto_cliente);
      end loop;
    end if;
    return query select * from public.codigos where anfitriao_id = p_anfitriao order by numero;
  end if;
end $$;

-- Rotina do mês: gera para todos os parceiros ativos (idempotente, pode rodar todo dia).
create or replace function public.gerar_codigos_do_mes() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  perform public._exigir_operacao();
  for r in select contato_id from public.anfitrioes where programa = 'parceiro' and situacao = 'ativo' loop
    perform public.gerar_codigos(r.contato_id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Pedido extra (lista de espera liberada pelo admin): mais 1 código no mês atual.
create or replace function public.codigo_extra(p_anfitriao text) returns public.codigos
language plpgsql security definer set search_path = '' as $$
declare a public.anfitrioes; cfg public.config_programa; v_prox int; c public.codigos;
  v_mes date := date_trunc('month', (now() at time zone 'America/Sao_Paulo')::date)::date;
begin
  if not public.eh_admin() then raise exception 'so_admin' using errcode = '42501'; end if;
  select * into a from public.anfitrioes where contato_id = p_anfitriao for update;
  select * into cfg from public.config_programa where id = 1;
  select coalesce(max(numero), 0) + 1 into v_prox from public.codigos where anfitriao_id = p_anfitriao;
  insert into public.codigos (codigo, anfitriao_id, numero, mes, desconto)
  values ((case when a.programa = 'parceiro' then 'Convidados_' else 'Amigos_' end) || a.base_codigo || '_' || lpad(v_prox::text, 2, '0'),
          p_anfitriao, v_prox, case when a.programa = 'parceiro' then v_mes end,
          case when a.programa = 'parceiro' then cfg.desconto_parceiro else cfg.desconto_cliente end)
  returning * into c;
  return c;
end $$;

-- ============ ACESSO ============

alter table public.config_programa enable row level security;
alter table public.anfitrioes enable row level security;
alter table public.edicoes enable row level security;
alter table public.codigos enable row level security;
alter table public.convidados enable row level security;
alter table public.edicao_anfitriao enable row level security;
alter table public.comissoes enable row level security;

create policy "operacao le" on public.config_programa for select to authenticated using ((select public.eh_operacao()));
create policy "admin altera" on public.config_programa for update to authenticated using ((select public.eh_admin())) with check ((select public.eh_admin()));

create policy "operacao le" on public.anfitrioes for select to authenticated using ((select public.eh_operacao()));
create policy "operacao inclui" on public.anfitrioes for insert to authenticated with check ((select public.eh_operacao()));
create policy "operacao altera" on public.anfitrioes for update to authenticated using ((select public.eh_operacao())) with check ((select public.eh_operacao()));

create policy "operacao le" on public.edicoes for select to authenticated using ((select public.eh_operacao()));
create policy "operacao inclui" on public.edicoes for insert to authenticated with check ((select public.eh_operacao()));
create policy "operacao altera" on public.edicoes for update to authenticated using ((select public.eh_operacao())) with check ((select public.eh_operacao()));

create policy "operacao le" on public.codigos for select to authenticated using ((select public.eh_operacao()));
create policy "operacao altera" on public.codigos for update to authenticated using ((select public.eh_operacao())) with check ((select public.eh_operacao()));

create policy "operacao le" on public.convidados for select to authenticated using ((select public.eh_operacao()));
create policy "operacao inclui" on public.convidados for insert to authenticated with check ((select public.eh_operacao()));
create policy "operacao altera" on public.convidados for update to authenticated using ((select public.eh_operacao())) with check ((select public.eh_operacao()));
create policy "admin apaga" on public.convidados for delete to authenticated using ((select public.eh_admin()));

create policy "operacao le" on public.edicao_anfitriao for select to authenticated using ((select public.eh_operacao()));
create policy "operacao inclui" on public.edicao_anfitriao for insert to authenticated with check ((select public.eh_operacao()));
create policy "operacao altera" on public.edicao_anfitriao for update to authenticated using ((select public.eh_operacao())) with check ((select public.eh_operacao()));

create policy "operacao le" on public.comissoes for select to authenticated using ((select public.eh_operacao()));
create policy "operacao altera" on public.comissoes for update to authenticated using ((select public.eh_operacao())) with check ((select public.eh_operacao()));

revoke all on public.config_programa, public.anfitrioes, public.edicoes, public.codigos, public.convidados,
  public.edicao_anfitriao, public.comissoes from anon;

revoke execute on function public.eh_operacao(), public._exigir_operacao(), public._auditar(), public._tocar_atualizado(),
  public._convidado_antes(), public._convidado_depois(), public._comissao_antes(),
  public.gerar_codigos(text, date), public.gerar_codigos_do_mes(), public.codigo_extra(text) from public, anon;
grant execute on function public.eh_operacao(), public.gerar_codigos(text, date), public.gerar_codigos_do_mes(),
  public.codigo_extra(text) to authenticated;
revoke execute on function public._exigir_operacao(), public._auditar(), public._tocar_atualizado(),
  public._convidado_antes(), public._convidado_depois(), public._comissao_antes() from authenticated;
