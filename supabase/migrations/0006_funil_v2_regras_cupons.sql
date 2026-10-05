-- Funil v2, regra de parceria por parceiro, cupons avulsos e cadastro de parceiro (Raí e Igor, 04/10/2026).

-- ============ 1) FUNIL v2 DA ETAPA 1 ============
-- A contatar · Primeira mensagem enviada · Aceitou o convite · Se inscreveu no workshop · Foi ao workshop ·
-- Interessado em parceria · Anfitrião ativo · Já indicou pessoas · Indicado comprou a imersão ·
-- Faltou ao workshop · Não tem interesse · Não tem perfil para parceria nem para cliente

alter table public.contatos drop constraint contatos_status_valido;

with mapa(antigo, novo) as (values
  ('Demonstrou interesse', 'Aceitou o convite'),
  ('Veio no workshop', 'Foi ao workshop'),
  ('Fez a primeira indicação', 'Já indicou pessoas'),
  ('Continuou indicando', 'Já indicou pessoas'),
  ('Teve indicação fechada na imersão', 'Indicado comprou a imersão')
),
mudados as (
  update public.contatos c set status = m.novo from mapa m where c.status = m.antigo
  returning c.id, m.antigo, m.novo
)
insert into public.eventos (contato_id, tipo, de, para, usuario_email)
select id, 'status', antigo, novo, 'migração de etapas (funil v2)' from mudados;

alter table public.contatos add constraint contatos_status_valido check (status in (
  'A contatar', 'Primeira mensagem enviada', 'Aceitou o convite', 'Se inscreveu no workshop', 'Foi ao workshop',
  'Interessado em parceria', 'Anfitrião ativo', 'Já indicou pessoas', 'Indicado comprou a imersão',
  'Faltou ao workshop', 'Não tem interesse', 'Não tem perfil para parceria nem para cliente'
));

-- Avança a etapa do contato só para frente; não mexe em quem está em etapa de saída.
create or replace function public._avancar_contato(p_id text, p_meta text, p_quem text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  ordem text[] := array['A contatar', 'Primeira mensagem enviada', 'Aceitou o convite', 'Se inscreveu no workshop',
    'Foi ao workshop', 'Interessado em parceria', 'Anfitrião ativo', 'Já indicou pessoas', 'Indicado comprou a imersão'];
  v_original text;
  v_atual text;
begin
  select status into v_original from public.contatos where id = p_id;
  -- "Faltou ao workshop" pode voltar a avançar (ex.: foi na turma seguinte); as outras saídas não.
  v_atual := case when v_original = 'Faltou ao workshop' then 'Se inscreveu no workshop' else v_original end;
  if array_position(ordem, v_atual) is null or array_position(ordem, p_meta) is null then return; end if;
  if array_position(ordem, p_meta) <= array_position(ordem, v_atual) then return; end if;
  update public.contatos set status = p_meta, status_atualizado_em = now() where id = p_id;
  insert into public.eventos (contato_id, tipo, de, para, usuario_id, usuario_email)
  values (p_id, 'status', v_original, p_meta, auth.uid(), p_quem);
end $$;

-- Copiar detalhes passa a levar a "Aceitou o convite".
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

-- ============ 2) REGRA DE PARCERIA POR PARCEIRO ============

alter table public.config_programa add column desconto_extra_parceiro int not null default 50;

alter table public.anfitrioes
  add column periodicidade text not null default 'mensal' check (periodicidade in ('mensal', 'unica')),
  add column quantidade int not null default 5 check (quantidade between 0 and 100),
  add column desconto int not null default 100 check (desconto between 1 and 100),
  add column desconto_extra int not null default 50 check (desconto_extra between 1 and 100),
  add column usos_por_codigo int not null default 1 check (usos_por_codigo between 1 and 1000),
  add column motivo_parceria text not null default '';

alter table public.anfitrioes drop constraint anfitrioes_retribuicao_check;
alter table public.anfitrioes add constraint anfitrioes_retribuicao_check check (retribuicao in ('comissao', 'matricula', 'reconhecimento'));

alter table public.codigos
  add column extra boolean not null default false,
  add column max_usos int not null default 1;

-- Gera o pacote do anfitrião pela regra dele. Mensal: um pacote por mês (o do mês anterior expira).
-- Única: um pacote só. O prefixo é sempre "Convidados_" (convidado de fulano).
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

-- Passou da cota: código extra com o desconto extra da regra (padrão 50%). Operação pode gerar.
create or replace function public.codigo_extra(p_anfitriao text) returns public.codigos
language plpgsql security definer set search_path = '' as $$
declare a public.anfitrioes; v_prox int; c public.codigos;
  v_mes date := date_trunc('month', (now() at time zone 'America/Sao_Paulo')::date)::date;
begin
  perform public._exigir_operacao();
  select * into a from public.anfitrioes where contato_id = p_anfitriao for update;
  if not found then raise exception 'anfitriao_nao_encontrado'; end if;
  if a.situacao <> 'ativo' then raise exception 'anfitriao_nao_ativo'; end if;
  select coalesce(max(numero), 0) + 1 into v_prox from public.codigos where anfitriao_id = p_anfitriao;
  insert into public.codigos (codigo, anfitriao_id, numero, mes, desconto, max_usos, extra)
  values ('Convidados_' || a.base_codigo || '_' || lpad(v_prox::text, 2, '0'), p_anfitriao, v_prox,
          case when a.periodicidade = 'mensal' then v_mes end, a.desconto_extra, a.usos_por_codigo, true)
  returning * into c;
  return c;
end $$;

-- ============ 3) RETRIBUIÇÃO: COMISSÃO OU MATRÍCULA DA EQUIPE ============

alter table public.comissoes add column tipo text not null default 'dinheiro' check (tipo in ('dinheiro', 'matricula'));

create or replace function public._convidado_depois() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a public.anfitrioes;
  cfg public.config_programa;
  v_data_edicao date;
  v_base numeric;
  v_inscritos int;
  v_compras int;
begin
  select * into a from public.anfitrioes where contato_id = new.anfitriao_id;
  select * into cfg from public.config_programa where id = 1;

  -- Retribuição: só programa parceiro, compra até N dias depois da edição.
  if new.etapa = 'Comprou a imersão' and a.programa = 'parceiro' and a.retribuicao in ('comissao', 'matricula') then
    select data into v_data_edicao from public.edicoes where id = new.edicao_id;
    if v_data_edicao is null or new.comprou_em <= v_data_edicao + cfg.prazo_compra_dias then
      v_base := coalesce(new.valor_imersao, cfg.valor_imersao);
      insert into public.comissoes (convidado_id, anfitriao_id, base, percentual, valor, competencia, tipo, observacao)
      values (new.id, new.anfitriao_id, v_base,
              case when a.retribuicao = 'comissao' then cfg.percentual_comissao else 0 end,
              case when a.retribuicao = 'comissao' then round(v_base * cfg.percentual_comissao / 100) else 0 end,
              date_trunc('month', new.comprou_em)::date,
              case when a.retribuicao = 'comissao' then 'dinheiro' else 'matricula' end,
              case when a.retribuicao = 'matricula' then '1 matrícula da equipe do parceiro na imersão' else '' end)
      on conflict (convidado_id) do update
        set status = 'prevista', base = excluded.base, valor = excluded.valor, competencia = excluded.competencia,
            tipo = excluded.tipo, percentual = excluded.percentual, observacao = excluded.observacao
        where public.comissoes.status = 'cancelada';
    end if;
  elsif tg_op = 'UPDATE' and old.etapa = 'Comprou a imersão' then
    update public.comissoes set status = 'cancelada', observacao = trim(observacao || ' Venda desfeita.')
     where convidado_id = new.id and status in ('prevista', 'aprovada');
  end if;

  -- Funil do anfitrião: indicado inscrito -> "Já indicou pessoas"; indicado comprou -> "Indicado comprou a imersão".
  select count(*) filter (where etapa in ('Inscrito', 'Confirmado', 'Presente', 'Ausente', 'Comprou a imersão', 'Não comprou')),
         count(*) filter (where etapa = 'Comprou a imersão')
    into v_inscritos, v_compras
    from public.convidados where anfitriao_id = new.anfitriao_id;
  if v_compras > 0 then
    perform public._avancar_contato(new.anfitriao_id, 'Indicado comprou a imersão', 'automático (CRM de Parceiros)');
  elsif v_inscritos > 0 then
    perform public._avancar_contato(new.anfitriao_id, 'Já indicou pessoas', 'automático (CRM de Parceiros)');
  end if;
  return new;
end $$;

-- Cadastro e ativação do anfitrião movem o funil do contato.
create or replace function public._anfitriao_funil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.situacao = 'ativo' then
    perform public._avancar_contato(new.contato_id, 'Anfitrião ativo', 'automático (CRM de Parceiros)');
  elsif tg_op = 'INSERT' then
    perform public._avancar_contato(new.contato_id, 'Interessado em parceria', 'automático (CRM de Parceiros)');
  end if;
  return new;
end $$;
create trigger funil after insert or update of situacao on public.anfitrioes for each row execute function public._anfitriao_funil();

-- ============ 4) CUPONS AVULSOS (CORTESIA WEEVO PARA CLIENTE FINAL) ============

create table public.cupons_avulsos (
  codigo text primary key check (codigo ~ '^[A-Za-z0-9_-]{3,40}$'),
  nome text not null,
  empresa text not null default '',
  whatsapp text not null default '',
  tipo_desconto text not null default 'percent' check (tipo_desconto in ('percent', 'valor')),
  valor numeric not null check (valor > 0),
  max_usos int check (max_usos is null or max_usos > 0),
  expira_em timestamptz,
  codigo_livre boolean not null default false,
  motivo text not null default '',
  stripe_id text,
  stripe_criado_em timestamptz,
  stripe_erro text,
  criado_por uuid references auth.users(id) default auth.uid(),
  criado_em timestamptz not null default now(),
  check (tipo_desconto = 'valor' or valor <= 100),
  check (tipo_desconto = 'percent' or valor <= 797),
  check (not codigo_livre or motivo <> '')
);
alter table public.cupons_avulsos enable row level security;
create policy "operacao le" on public.cupons_avulsos for select to authenticated using ((select public.eh_operacao()));
create policy "operacao inclui" on public.cupons_avulsos for insert to authenticated
  with check ((select public.eh_operacao()) and (not codigo_livre or (select public.eh_admin())));
create policy "operacao altera" on public.cupons_avulsos for update to authenticated using ((select public.eh_operacao())) with check ((select public.eh_operacao()));
revoke all on public.cupons_avulsos from anon;
create trigger auditar after insert or update or delete on public.cupons_avulsos for each row execute function public._auditar();

-- Um código não pode existir em dois lugares.
create or replace function public.codigo_em_uso(p_codigo text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.contatos where lower(cupom) = lower(p_codigo))
      or exists (select 1 from public.codigos where lower(codigo) = lower(p_codigo))
      or exists (select 1 from public.cupons_avulsos where lower(codigo) = lower(p_codigo))
$$;

-- ============ 5) CADASTRO DE PARCEIRO (DO ZERO OU A PARTIR DA BASE) ============

create or replace function public.cadastrar_parceiro(
  p_contato_id text, p_nome text, p_empresa text, p_telefone text, p_segmento text, p_ponto text,
  p_programa text, p_base text, p_motivo text,
  p_periodicidade text, p_quantidade int, p_desconto int, p_desconto_extra int, p_usos int,
  p_retribuicao text, p_motivacao text,
  p_icp_relacao boolean, p_icp_carteira boolean, p_icp_ganha_ia boolean, p_icp_nao_vende_ia boolean, p_icp_viu_workshop boolean
) returns public.anfitrioes
language plpgsql security definer set search_path = '' as $$
declare v_id text := p_contato_id; v_dig text; a public.anfitrioes;
begin
  perform public._exigir_operacao();
  if v_id is null then
    if coalesce(trim(p_nome), '') = '' then raise exception 'nome_vazio'; end if;
    v_dig := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g');
    if v_dig <> '' then
      select id into v_id from public.contatos
       where removido_em is null and telefone <> '' and right(regexp_replace(telefone, '\D', '', 'g'), 8) = right(v_dig, 8) limit 1;
      if v_id is not null then raise exception 'telefone_ja_na_base:%', v_id; end if;
    end if;
    v_id := 'novo-' || lower(regexp_replace(trim(p_nome), '[^A-Za-z0-9]', '', 'g')) || '-' || to_char(clock_timestamp(), 'YYMMDDHH24MISSMS');
    insert into public.contatos (id, nome, empresa, telefone, segmento, tipo, ponto_contato_original, ponto_contato, origem, criado_por)
    values (v_id, trim(p_nome), trim(coalesce(p_empresa, '')), trim(coalesce(p_telefone, '')), trim(coalesce(p_segmento, '')),
            case when p_programa = 'parceiro' then 'Parceiro' else 'Cliente' end,
            trim(coalesce(p_ponto, '')), trim(coalesce(p_ponto, '')), 'indicacao', auth.uid());
    perform public._evento(v_id, 'criacao', null, trim(p_nome) || ' (cadastro de parceiro)');
  end if;
  insert into public.anfitrioes (contato_id, programa, situacao, base_codigo, motivo_parceria, periodicidade, quantidade, desconto,
    desconto_extra, usos_por_codigo, retribuicao, motivacao, icp_relacao, icp_carteira, icp_ganha_ia, icp_nao_vende_ia, icp_viu_workshop)
  values (v_id, p_programa, 'candidato', p_base, coalesce(p_motivo, ''), p_periodicidade, p_quantidade, p_desconto,
    p_desconto_extra, p_usos, nullif(p_retribuicao, ''), nullif(p_motivacao, ''),
    p_icp_relacao, p_icp_carteira, p_icp_ganha_ia, p_icp_nao_vende_ia, p_icp_viu_workshop)
  returning * into a;
  return a;
end $$;

revoke execute on function public._avancar_contato(text, text, text), public._anfitriao_funil(),
  public.codigo_em_uso(text), public.cadastrar_parceiro(text, text, text, text, text, text, text, text, text, text, int, int, int, int, text, text, boolean, boolean, boolean, boolean, boolean)
  from public, anon;
grant execute on function public.codigo_em_uso(text),
  public.cadastrar_parceiro(text, text, text, text, text, text, text, text, text, text, int, int, int, int, text, text, boolean, boolean, boolean, boolean, boolean)
  to authenticated;
revoke execute on function public._avancar_contato(text, text, text), public._anfitriao_funil() from authenticated;
