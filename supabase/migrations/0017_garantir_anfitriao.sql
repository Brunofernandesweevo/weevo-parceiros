-- Toda etapa a partir de "Anfitrião ativo" garante o cadastro de anfitrião. Pedido do Bruno em 16/10/2026.
--
-- Caso que motivou: Ricardo Sousa foi levado à mão de "A contatar" para "Já indicou pessoas" (08/10) e nunca virou
-- anfitrião, porque o cadastro só nascia pelo formulário "+ Novo parceiro".
--
-- 1) _garantir_anfitriao(contato): cria o anfitrião (Ativo, programa pelo perfil do contato) se ainda não existir,
--    procurando antes pelo id do contato e pelos 8 últimos dígitos do WhatsApp, para nunca duplicar. Gera o pacote
--    de cupons Convidados_<Nome>_NN se ele ainda não tiver nenhum. Não altera anfitrião nem cupom que já existam.
-- 2) Gatilho em contatos: qualquer caminho que leve o contato a "Anfitrião ativo", "Já indicou pessoas" ou
--    "Indicado comprou a imersão" (Funil, Convites, rotas do servidor, /api/workshop/importar) chama a função.
-- 3) mudar_status deixa de recusar "Anfitrião ativo" sem cadastro: o cadastro passa a ser criado na hora.
-- O "Indicado por" (ponto de contato) não muda. Só acrescenta: não apaga dados.
-- Para desfazer: supabase/reverter/0017_garantir_anfitriao.sql

-- ============ 1) PACOTE DE CUPONS SEM CHECAR PERMISSÃO (usado pelo gatilho) ============

create or replace function public._gerar_codigos(p_anfitriao text, p_mes date default null) returns setof public.codigos
language plpgsql security definer set search_path = '' as $$
declare
  a public.anfitrioes;
  v_mes date := date_trunc('month', coalesce(p_mes, (now() at time zone 'America/Sao_Paulo')::date))::date;
  v_prox int;
  i int;
begin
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

-- Mesma regra de antes para as telas: só Operação (ou o servidor) gera.
create or replace function public.gerar_codigos(p_anfitriao text, p_mes date default null) returns setof public.codigos
language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_operacao();
  return query select * from public._gerar_codigos(p_anfitriao, p_mes);
end $$;

-- ============ 2) NOME NO CÓDIGO A PARTIR DO NOME DO CONTATO ============

-- "Ricardo Sousa" -> "RicardoSousa" (sem acento, só letras e números, até 24). Se já for de outro: RicardoSousa2, 3...
create or replace function public._base_codigo_livre(p_nome text) returns text
language plpgsql stable set search_path = '' as $$
declare v_base text; v text; i int := 2;
begin
  select coalesce(string_agg(upper(left(w, 1)) || lower(substr(w, 2)), '' order by n), '') into v_base
    from regexp_split_to_table(
      regexp_replace(
        translate(coalesce(p_nome, ''), 'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ', 'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn'),
        '[^A-Za-z0-9]+', ' ', 'g'),
      ' ') with ordinality as t(w, n)
   where w <> '';
  v_base := left(v_base, 24);
  if length(v_base) < 2 then v_base := 'Parceiro'; end if;
  v := v_base;
  while exists (select 1 from public.anfitrioes where lower(base_codigo) = lower(v)) loop
    v := left(v_base, 24 - length(i::text)) || i;
    i := i + 1;
  end loop;
  return v;
end $$;

-- ============ 3) GARANTIR ANFITRIÃO (idempotente) ============

create or replace function public._garantir_anfitriao(p_contato_id text) returns public.anfitrioes
language plpgsql security definer set search_path = '' as $$
declare
  c public.contatos;
  a public.anfitrioes;
  cfg public.config_programa;
  v_tel text;
  v_prog text;
begin
  select * into c from public.contatos where id = p_contato_id and removido_em is null;
  if not found then return null; end if;
  -- Saídas do funil ficam como estão.
  if c.status in ('Faltou ao workshop', 'Não tem interesse', 'Não tem perfil para parceria nem para cliente') then return null; end if;

  -- Trava por contato: duas chamadas ao mesmo tempo não criam dois.
  perform pg_advisory_xact_lock(hashtext('garantir_anfitriao:' || p_contato_id));

  -- 1º pelo id do contato.
  select * into a from public.anfitrioes where contato_id = p_contato_id;
  -- 2º pelos 8 últimos dígitos do WhatsApp (mesma pessoa cadastrada duas vezes).
  if not found then
    v_tel := right(regexp_replace(coalesce(c.telefone, ''), '\D', '', 'g'), 8);
    if length(v_tel) = 8 then
      select an.* into a from public.anfitrioes an join public.contatos ct on ct.id = an.contato_id
       where ct.removido_em is null and right(regexp_replace(ct.telefone, '\D', '', 'g'), 8) = v_tel
       order by an.criado_em limit 1;
    end if;
  end if;

  if a.contato_id is null then
    select * into cfg from public.config_programa where id = 1;
    v_prog := case when c.tipo = 'Cliente' then 'cliente' else 'parceiro' end;
    insert into public.anfitrioes (contato_id, programa, situacao, base_codigo, periodicidade, quantidade, desconto, desconto_extra,
      usos_por_codigo, motivo_parceria)
    values (c.id, v_prog, 'ativo', public._base_codigo_livre(c.nome),
      case when v_prog = 'parceiro' then 'mensal' else 'unica' end,
      case when v_prog = 'parceiro' then cfg.cortesias_parceiro else cfg.presentes_cliente end,
      case when v_prog = 'parceiro' then cfg.desconto_parceiro else cfg.desconto_cliente end,
      case when v_prog = 'parceiro' then cfg.desconto_extra_parceiro else cfg.desconto_cliente end,
      1, 'Cadastro automático: contato chegou à etapa "' || c.status || '".')
    on conflict (contato_id) do nothing
    returning * into a;
    if a.contato_id is null then select * into a from public.anfitrioes where contato_id = c.id; end if;
    insert into public.eventos (contato_id, tipo, de, para, usuario_id, usuario_email)
    values (c.id, 'anfitriao_criado', null, a.base_codigo, auth.uid(), coalesce(nullif(public.email_atual(), ''), 'automático (garantir anfitrião)'));
  end if;

  -- Cupons: só se ele ainda não tem nenhum (nunca troca nem expira o que já existe).
  if a.situacao = 'ativo' and not exists (select 1 from public.codigos where anfitriao_id = a.contato_id and not extra) then
    perform public._gerar_codigos(a.contato_id);
  end if;
  return a;
end $$;

-- Para as telas (botão "Criar anfitrião"): quem pode mexer no contato pode garantir o anfitrião dele.
create or replace function public.garantir_anfitriao(p_contato_id text) returns public.anfitrioes
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then perform public._exigir_carteira(p_contato_id); end if;
  return public._garantir_anfitriao(p_contato_id);
end $$;

-- ============ 4) GATILHO: TODA MUDANÇA DE ETAPA PASSA POR AQUI ============

create or replace function public._contato_garantir_anfitriao() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.removido_em is null and new.status in ('Anfitrião ativo', 'Já indicou pessoas', 'Indicado comprou a imersão')
     and (tg_op = 'INSERT' or new.status is distinct from old.status or old.removido_em is not null) then
    perform public._garantir_anfitriao(new.id);
  end if;
  return null;
end $$;
create trigger garantir_anfitriao after insert or update of status, removido_em on public.contatos
  for each row execute function public._contato_garantir_anfitriao();

-- ============ 5) "ANFITRIÃO ATIVO" NÃO É MAIS RECUSADO: O CADASTRO NASCE NA HORA ============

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

revoke execute on function public._gerar_codigos(text, date), public._base_codigo_livre(text), public._garantir_anfitriao(text),
  public._contato_garantir_anfitriao()
  from public, anon, authenticated;
revoke execute on function public.garantir_anfitriao(text) from public, anon;
grant execute on function public.garantir_anfitriao(text) to authenticated;
