-- Ligar dados que já estão no sistema. Pedido do Bruno em 19/10/2026.
--
-- 1) Dono do código não identificado com 1 clique: cadastra o anfitrião (ou confirma o que já existe) a partir do contato
--    e liga o código a ele. Os usos viram convidados pelo servidor (/api/parceiros/dono-codigo), que chama esta função antes.
-- 2) Código ligado a ponto de contato também passa para ele quem está "Sem ponto de contato" ou com o Walter Danilo.
-- 3) Editar WhatsApp, e-mail, empresa, cargo e nome no card, com o que mudou no histórico.
-- 4) Juntar cadastros duplicados: o que fica herda dados, histórico, indicados e cupons do outro, que é arquivado
--    (removido_em + juntado_a). Nada é apagado.
-- 5) Marcar quem é do time Weevo/Grupo SB (sai das listas de convite e de parceria).
-- Toda ação fica em acoes_desfazer, e desfazer_acao volta o que ela mudou. Clicar duas vezes não duplica nada.
-- Regras que continuam: a etapa nunca volta (a não ser no Desfazer da própria ação) e ninguém em "Faltou ao workshop",
-- "Não tem interesse" ou "Sem perfil" é mexido.
-- Só acrescenta: não altera nem apaga dados que já existem. Para desfazer: supabase/reverter/0024_ligar_dados.sql

alter table public.contatos
  add column do_time boolean not null default false,
  add column juntado_a text references public.contatos(id);

-- ============ TABELAS ============

create table public.acoes_desfazer (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo in ('dono_anfitriao', 'dono_ponto', 'dados', 'juntar', 'time')),
  contato_id text references public.contatos(id),
  dados jsonb not null default '{}',
  em timestamptz not null default now(),
  por text,
  desfeita_em timestamptz
);
alter table public.acoes_desfazer enable row level security;
create policy "operacao le" on public.acoes_desfazer for select to authenticated using ((select public.ve_tudo()));
revoke all on public.acoes_desfazer from anon;
revoke insert, update, delete on public.acoes_desfazer from authenticated;

-- "Não é duplicado": o par sai da lista de possíveis duplicados.
create table public.duplicados_ignorados (
  a text not null references public.contatos(id),
  b text not null references public.contatos(id),
  em timestamptz not null default now(),
  por text,
  primary key (a, b),
  check (a < b)
);
alter table public.duplicados_ignorados enable row level security;
create policy "operacao le" on public.duplicados_ignorados for select to authenticated using ((select public.ve_tudo()));
revoke all on public.duplicados_ignorados from anon;
revoke insert, update, delete on public.duplicados_ignorados from authenticated;

-- ============ AUXILIARES ============

create or replace function public._registrar_acao(p_tipo text, p_contato text, p_dados jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  insert into public.acoes_desfazer (tipo, contato_id, dados, por) values (p_tipo, p_contato, p_dados, public.email_atual()) returning id into v;
  return v;
end $$;

-- Mesma regra da tela (src/lib/ligar-dados.ts, validarTelefone): com DDD, 10 ou 11 números, sem o 55 do país;
-- celular de 11 números começa com 9 depois do DDD.
create or replace function public._telefone_ok(p text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
begin
  if length(d) in (12, 13) and left(d, 2) = '55' then d := substr(d, 3); end if;
  if length(d) not in (10, 11) then return false; end if;
  if substr(d, 1, 1) = '0' or substr(d, 2, 1) = '0' then return false; end if;
  if length(d) = 11 and substr(d, 3, 1) <> '9' then return false; end if;
  if length(d) = 10 and substr(d, 3, 1) in ('6', '7', '8', '9') then return false; end if;
  return right(d, 8) !~ '^(\d)\1{7}$';
end $$;

create or replace function public._empresa_vazia(p text) returns boolean
language sql immutable set search_path = '' as $$
  select lower(trim(coalesce(p, ''))) in ('', 'none', '-', 'n/a', 'nao tem', 'não tem')
$$;

-- ============ 3) EDITAR DADOS ============

-- Campo vazio não apaga o que já existe. Cada campo que mudou vira uma linha no histórico (de → para).
create or replace function public.editar_dados(p_id text, p_nome text, p_telefone text, p_email text, p_empresa text, p_cargo text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_antes public.contatos; v_depois public.contatos; v_dig text; v_mud text[] := '{}'; v_acao bigint;
begin
  perform public._exigir_carteira(p_id);
  select * into v_antes from public.contatos where id = p_id and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  v_dig := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g');
  if v_dig <> '' and not public._telefone_ok(v_dig) then raise exception 'telefone_invalido'; end if;
  if coalesce(trim(p_email), '') <> '' and trim(p_email) !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'email_invalido'; end if;
  update public.contatos set
    nome = coalesce(nullif(trim(p_nome), ''), nome),
    telefone = coalesce(nullif(trim(p_telefone), ''), telefone),
    email = coalesce(nullif(lower(trim(p_email)), ''), email),
    empresa = coalesce(nullif(trim(p_empresa), ''), empresa),
    cargo = coalesce(nullif(trim(p_cargo), ''), cargo)
   where id = p_id returning * into v_depois;
  if v_depois.nome is distinct from v_antes.nome then perform public._evento(p_id, 'dados', 'Nome: ' || v_antes.nome, v_depois.nome); v_mud := array_append(v_mud, 'nome'); end if;
  if v_depois.telefone is distinct from v_antes.telefone then perform public._evento(p_id, 'dados', 'WhatsApp: ' || coalesce(nullif(v_antes.telefone, ''), 'sem telefone'), v_depois.telefone); v_mud := array_append(v_mud, 'telefone'); end if;
  if v_depois.email is distinct from v_antes.email then perform public._evento(p_id, 'dados', 'E-mail: ' || coalesce(nullif(v_antes.email, ''), 'sem e-mail'), v_depois.email); v_mud := array_append(v_mud, 'email'); end if;
  if v_depois.empresa is distinct from v_antes.empresa then perform public._evento(p_id, 'dados', 'Empresa: ' || coalesce(nullif(v_antes.empresa, ''), 'sem empresa'), v_depois.empresa); v_mud := array_append(v_mud, 'empresa'); end if;
  if v_depois.cargo is distinct from v_antes.cargo then perform public._evento(p_id, 'dados', 'Cargo: ' || coalesce(nullif(v_antes.cargo, ''), 'sem cargo'), v_depois.cargo); v_mud := array_append(v_mud, 'cargo'); end if;
  if cardinality(v_mud) = 0 then return jsonb_build_object('acao_id', null, 'mudou', '[]'::jsonb); end if;
  v_acao := public._registrar_acao('dados', p_id, jsonb_build_object(
    'antes', jsonb_build_object('nome', v_antes.nome, 'telefone', v_antes.telefone, 'email', v_antes.email, 'empresa', v_antes.empresa, 'cargo', v_antes.cargo),
    'depois', jsonb_build_object('nome', v_depois.nome, 'telefone', v_depois.telefone, 'email', v_depois.email, 'empresa', v_depois.empresa, 'cargo', v_depois.cargo)));
  return jsonb_build_object('acao_id', v_acao, 'mudou', to_jsonb(v_mud));
end $$;

-- ============ 5) DO TIME ============

create or replace function public.marcar_do_time(p_id text, p_valor boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v public.contatos; v_acao bigint;
begin
  perform public._exigir_operacao();
  select * into v from public.contatos where id = p_id and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  if v.do_time = coalesce(p_valor, false) then return jsonb_build_object('acao_id', null); end if;
  update public.contatos set do_time = coalesce(p_valor, false) where id = p_id;
  perform public._evento(p_id, 'do_time', null, case when p_valor then 'Marcado como do time Weevo/Grupo SB' else 'Não é do time' end);
  v_acao := public._registrar_acao('time', p_id, jsonb_build_object('antes', v.do_time));
  return jsonb_build_object('acao_id', v_acao);
end $$;

-- ============ 1) DONO DO CÓDIGO: CADASTRAR OU CONFIRMAR O ANFITRIÃO ============

-- Usa o contato que já existe; programa pelo perfil e regra padrão (o mesmo do cadastro automático, _garantir_anfitriao);
-- "Por que é parceiro" e "Já viu o workshop" vêm da tela. Se o contato já é anfitrião, só confirma e liga.
create or replace function public.confirmar_dono_codigo(p_codigo text, p_contato text, p_motivo text default '', p_viu boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cod text := lower(trim(coalesce(p_codigo, '')));
  c public.contatos;
  a public.anfitrioes;
  v_ext public.codigos_externos;
  v_ext_json jsonb;
  v_n int;
  v_criou boolean := false;
  v_status_depois text;
  v_acao bigint;
begin
  perform public._exigir_operacao();
  if v_cod !~ '^[a-z0-9_-]{3,40}$' then raise exception 'codigo_invalido'; end if;
  -- Trava por código: dois cliques ao mesmo tempo não criam dois anfitriões.
  perform pg_advisory_xact_lock(hashtext('dono_codigo:' || v_cod));
  select * into c from public.contatos where id = p_contato and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  if c.do_time then raise exception 'contato_do_time'; end if;
  select * into v_ext from public.codigos_externos where codigo = v_cod;
  v_ext_json := case when v_ext.codigo is null then null else to_jsonb(v_ext) end;

  select * into a from public.anfitrioes where contato_id = p_contato;
  if a.contato_id is null then
    if c.status in ('Faltou ao workshop', 'Não tem interesse', 'Não tem perfil para parceria nem para cliente') then
      raise exception 'contato_em_saida';
    end if;
    select count(*) into v_n from public.anfitrioes;
    a := public._garantir_anfitriao(p_contato);
    if a.contato_id is null then raise exception 'sem_anfitriao'; end if;
    v_criou := (select count(*) from public.anfitrioes) > v_n;
    if v_criou then
      update public.anfitrioes set motivo_parceria = left(coalesce(nullif(trim(p_motivo), ''), motivo_parceria), 1000),
        icp_viu_workshop = icp_viu_workshop or coalesce(p_viu, false)
       where contato_id = a.contato_id;
    end if;
  end if;
  -- Já estava ligado a ele: nada a fazer.
  if not v_criou and v_ext.situacao = 'anfitriao' and v_ext.anfitriao_id = a.contato_id then
    return jsonb_build_object('acao_id', null, 'anfitriao_id', a.contato_id, 'criou', false, 'ja_ligado', true);
  end if;

  perform public.resolver_codigo_externo(v_cod, a.contato_id, 'Dono confirmado: ' || c.nome);
  select status into v_status_depois from public.contatos where id = p_contato;
  v_acao := public._registrar_acao('dono_anfitriao', a.contato_id, jsonb_build_object(
    'codigo', v_cod, 'contato', p_contato, 'anfitriao', a.contato_id, 'criou', v_criou,
    'status_antes', c.status, 'status_depois', v_status_depois, 'externo_antes', v_ext_json));
  perform public._evento(a.contato_id, 'dono_codigo', upper(v_cod), case when v_criou then 'Cadastrado como anfitrião pelo código' else 'Confirmado como dono do código' end);
  return jsonb_build_object('acao_id', v_acao, 'anfitriao_id', a.contato_id, 'criou', v_criou, 'ja_ligado', false);
end $$;

-- ============ 2) CÓDIGO DE PONTO DE CONTATO, MOVENDO QUEM ESTÁ SEM PONTO OU COM O WALTER ============

-- p_contatos: quem usou o código (achado pela tela pelo WhatsApp ou nome). Só passa quem está "Sem ponto de contato"
-- ou com o Walter Danilo (o closer); os outros ficam como estão e a tela mostra para revisar.
create or replace function public.ligar_codigo_ponto_mover(p_codigo text, p_ponto text, p_contatos text[] default '{}')
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cod text := lower(trim(coalesce(p_codigo, '')));
  v_ext public.codigos_externos;
  v_ext_json jsonb;
  r record;
  v_mov jsonb := '[]';
  v_acao bigint;
begin
  perform public._exigir_operacao();
  perform pg_advisory_xact_lock(hashtext('dono_codigo:' || v_cod));
  select * into v_ext from public.codigos_externos where codigo = v_cod;
  v_ext_json := case when v_ext.codigo is null then null else to_jsonb(v_ext) end;
  if v_ext.situacao = 'ponto' and v_ext.ponto_contato = p_ponto and coalesce(cardinality(p_contatos), 0) = 0 then
    return jsonb_build_object('acao_id', null, 'movidos', '[]'::jsonb, 'ja_ligado', true);
  end if;
  perform public.ligar_codigo_ponto(v_cod, p_ponto, '');
  for r in select id, ponto_contato from public.contatos
            where id = any(coalesce(p_contatos, '{}')) and removido_em is null and not do_time
              and coalesce(ponto_contato, '') in ('', 'Sem ponto de contato', 'Walter Danilo') and ponto_contato is distinct from p_ponto
            order by id for update loop
    update public.contatos set ponto_contato = p_ponto where id = r.id;
    perform public._evento(r.id, 'ponto_contato', r.ponto_contato, p_ponto);
    v_mov := v_mov || jsonb_build_array(jsonb_build_object('id', r.id, 'de', r.ponto_contato));
  end loop;
  v_acao := public._registrar_acao('dono_ponto', null, jsonb_build_object('codigo', v_cod, 'ponto', p_ponto, 'externo_antes', v_ext_json, 'movidos', v_mov));
  return jsonb_build_object('acao_id', v_acao, 'movidos', (select coalesce(jsonb_agg(m ->> 'id'), '[]') from jsonb_array_elements(v_mov) m), 'ja_ligado', false);
end $$;

-- ============ 4) JUNTAR CADASTROS DUPLICADOS ============

create or replace function public.juntar_contatos(p_fica text, p_sai text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  f public.contatos;
  s public.contatos;
  v_sem text[] := array['', 'Sem ponto de contato', 'Outros', 'Verificar'];
  v_saidas text[] := array['Faltou ao workshop', 'Não tem interesse', 'Não tem perfil para parceria nem para cliente'];
  v_ordem text[] := array['A contatar', 'Primeira mensagem enviada', 'Aceitou o convite', 'Se inscreveu no workshop',
    'Foi ao workshop', 'Interessado em parceria', 'Anfitrião ativo', 'Já indicou pessoas', 'Indicado comprou a imersão'];
  v_ev bigint[]; v_cv uuid[]; v_cp text[];
  v_cupom_sai text;
  v_status_depois text;
  v_acao bigint;
begin
  perform public._exigir_operacao();
  if p_fica = p_sai then raise exception 'mesmo_contato'; end if;
  perform pg_advisory_xact_lock(hashtext('juntar:' || least(p_fica, p_sai) || '|' || greatest(p_fica, p_sai)));
  select * into f from public.contatos where id = p_fica and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  select * into s from public.contatos where id = p_sai and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  if exists (select 1 from public.anfitrioes where contato_id = s.id) then
    if exists (select 1 from public.anfitrioes where contato_id = f.id) then raise exception 'dois_anfitrioes'; end if;
    raise exception 'sai_e_anfitriao';
  end if;

  -- Histórico, indicados e cupons do ponto de contato passam para quem fica.
  select coalesce(array_agg(id), '{}') into v_ev from public.eventos where contato_id = s.id;
  update public.eventos set contato_id = f.id where contato_id = s.id;
  select coalesce(array_agg(id), '{}') into v_cv from public.convidados where contato_id = s.id;
  update public.convidados set contato_id = f.id where contato_id = s.id;
  select coalesce(array_agg(codigo), '{}') into v_cp from public.cupons_ponto where contato_id = s.id;
  update public.cupons_ponto set contato_id = f.id where contato_id = s.id;
  -- Cupom pessoal: passa se quem fica não tem (o cupom é único, então sai do outro antes).
  if f.cupom is null and s.cupom is not null then
    v_cupom_sai := s.cupom;
    update public.contatos set cupom = null where id = s.id;
  end if;

  update public.contatos set
    telefone = case when not public._telefone_ok(f.telefone) and public._telefone_ok(s.telefone) then s.telefone else f.telefone end,
    nome = case when array_length(regexp_split_to_array(trim(f.nome), '\s+'), 1) < 2 and array_length(regexp_split_to_array(trim(s.nome), '\s+'), 1) >= 2 then s.nome else f.nome end,
    email = coalesce(nullif(trim(f.email), ''), s.email),
    empresa = case when public._empresa_vazia(f.empresa) and not public._empresa_vazia(s.empresa) then s.empresa else f.empresa end,
    cargo = coalesce(nullif(trim(f.cargo), ''), s.cargo),
    segmento = coalesce(nullif(trim(f.segmento), ''), s.segmento),
    tipo = coalesce(nullif(f.tipo, ''), s.tipo),
    nota = greatest(f.nota, s.nota),
    icp = coalesce(f.icp, s.icp),
    icp_confirmado_em = case when f.icp is null then s.icp_confirmado_em else f.icp_confirmado_em end,
    icp_confirmado_por = case when f.icp is null then s.icp_confirmado_por else f.icp_confirmado_por end,
    data_workshop = greatest(f.data_workshop, s.data_workshop),
    veio_workshop = f.veio_workshop or s.veio_workshop,
    cupom = coalesce(f.cupom, v_cupom_sai),
    cupom_criado_em = case when f.cupom is null and v_cupom_sai is not null then s.cupom_criado_em else f.cupom_criado_em end,
    ponto_contato = case
      when coalesce(f.ponto_contato, '') = any(v_sem) and not (coalesce(s.ponto_contato, '') = any(v_sem)) then s.ponto_contato
      when f.ponto_contato = 'Walter Danilo' and not (coalesce(s.ponto_contato, '') = any(v_sem)) and s.ponto_contato <> 'Walter Danilo' then s.ponto_contato
      else f.ponto_contato end
   where id = f.id;
  -- Etapa mais avançada, só para frente e nunca para quem está numa saída do funil.
  if not (f.status = any(v_saidas)) and coalesce(array_position(v_ordem, s.status), 0) > coalesce(array_position(v_ordem, f.status), 0) then
    perform public._avancar_contato(f.id, s.status, coalesce(nullif(public.email_atual(), ''), 'juntou cadastros'));
  end if;

  update public.contatos set removido_em = now(), juntado_a = f.id where id = s.id;
  perform public._evento(f.id, 'juntado', s.nome, 'Cadastro duplicado juntado a este');
  perform public._evento(s.id, 'juntado', null, 'Juntado a ' || f.nome);
  select status into v_status_depois from public.contatos where id = f.id;
  v_acao := public._registrar_acao('juntar', f.id, jsonb_build_object(
    'fica', f.id, 'sai', s.id, 'antes_fica', to_jsonb(f), 'antes_sai', to_jsonb(s), 'status_depois', v_status_depois,
    'eventos', to_jsonb(v_ev), 'convidados', to_jsonb(v_cv), 'cupons_ponto', to_jsonb(v_cp)));
  return jsonb_build_object('acao_id', v_acao, 'fica', f.id, 'sai', s.id);
end $$;

create or replace function public.ignorar_duplicado(p_a text, p_b text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_operacao();
  if p_a = p_b then raise exception 'mesmo_contato'; end if;
  insert into public.duplicados_ignorados (a, b, por) values (least(p_a, p_b), greatest(p_a, p_b), public.email_atual()) on conflict do nothing;
  perform public._evento(p_a, 'duplicado', null, 'Não é duplicado de ' || (select nome from public.contatos where id = p_b));
end $$;

-- ============ DESFAZER ============

create or replace function public.desfazer_acao(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  x public.acoes_desfazer;
  d jsonb;
  v_cod text;
  v_anf text;
  v_contato text;
  v_atual text;
  v_apagou boolean := false;
  rf public.contatos;
  rs public.contatos;
  m jsonb;
begin
  select * into x from public.acoes_desfazer where id = p_id for update;
  if not found then raise exception 'acao_nao_encontrada'; end if;
  if x.tipo = 'dados' then perform public._exigir_carteira(x.contato_id); else perform public._exigir_operacao(); end if;
  -- Desfazer duas vezes não faz nada.
  if x.desfeita_em is not null then return jsonb_build_object('ok', true, 'ja_desfeita', true); end if;
  d := x.dados;

  if x.tipo = 'dados' then
    update public.contatos set nome = d -> 'antes' ->> 'nome', telefone = d -> 'antes' ->> 'telefone', email = d -> 'antes' ->> 'email',
      empresa = d -> 'antes' ->> 'empresa', cargo = d -> 'antes' ->> 'cargo'
     where id = x.contato_id;
    perform public._evento(x.contato_id, 'dados', 'Desfeito', 'Dados voltaram ao que eram');

  elsif x.tipo = 'time' then
    update public.contatos set do_time = (d ->> 'antes')::boolean where id = x.contato_id;
    perform public._evento(x.contato_id, 'do_time', null, 'Desfeito: ' || case when (d ->> 'antes')::boolean then 'do time' else 'não é do time' end);

  elsif x.tipo in ('dono_anfitriao', 'dono_ponto') then
    v_cod := d ->> 'codigo';
    -- O código volta para como estava (pendente ou a decisão anterior).
    if d -> 'externo_antes' is null or jsonb_typeof(d -> 'externo_antes') = 'null' then
      delete from public.codigos_externos where codigo = v_cod;
    else
      insert into public.codigos_externos (codigo, situacao, anfitriao_id, ponto_contato, motivo, resolvido_em, resolvido_por)
      select codigo, situacao, anfitriao_id, ponto_contato, motivo, resolvido_em, resolvido_por
        from jsonb_populate_record(null::public.codigos_externos, d -> 'externo_antes')
      on conflict (codigo) do update set situacao = excluded.situacao, anfitriao_id = excluded.anfitriao_id, ponto_contato = excluded.ponto_contato,
        motivo = excluded.motivo, resolvido_em = excluded.resolvido_em, resolvido_por = excluded.resolvido_por;
    end if;

    if x.tipo = 'dono_ponto' then
      for m in select * from jsonb_array_elements(d -> 'movidos') loop
        update public.contatos set ponto_contato = m ->> 'de' where id = m ->> 'id' and ponto_contato = d ->> 'ponto';
        if found then perform public._evento(m ->> 'id', 'ponto_contato', d ->> 'ponto', m ->> 'de'); end if;
      end loop;
    else
      v_anf := d ->> 'anfitriao';
      v_contato := d ->> 'contato';
      -- Convidados que a ligação criou (quem usou o código).
      begin
        delete from public.convidados where anfitriao_id = v_anf and codigo is null and upper(coalesce(cupom_usado, '')) = upper(v_cod) and criado_em >= x.em;
      exception when foreign_key_violation then null;
      end;
      if (d ->> 'criou')::boolean then
        -- O anfitrião criado pela ação sai, com os cupons ainda não enviados ao site. Se algum já foi para o site
        -- ou já tem movimento, ele fica como Inativo (nada é apagado).
        begin
          delete from public.codigos c where c.anfitriao_id = v_anf and c.stripe_id is null and c.stripe_criado_em is null and c.situacao = 'livre'
            and not exists (select 1 from public.convidados cv where cv.codigo = c.codigo);
          delete from public.anfitrioes an where an.contato_id = v_anf
            and not exists (select 1 from public.codigos where anfitriao_id = v_anf)
            and not exists (select 1 from public.convidados where anfitriao_id = v_anf)
            and not exists (select 1 from public.cupons_anfitriao where anfitriao_id = v_anf)
            and not exists (select 1 from public.codigos_externos where anfitriao_id = v_anf);
          v_apagou := found;
        exception when foreign_key_violation then v_apagou := false;
        end;
        if not v_apagou then update public.anfitrioes set situacao = 'inativo' where contato_id = v_anf; end if;
        -- A etapa volta só se ninguém mudou a etapa à mão depois (os avanços automáticos vieram da própria ligação,
        -- como os convidados do código levando a "Já indicou pessoas").
        select status into v_atual from public.contatos where id = v_contato;
        if v_atual is distinct from d ->> 'status_antes' and not exists (
             select 1 from public.eventos e where e.contato_id = v_contato and e.tipo = 'status' and e.em >= x.em
                and coalesce(e.usuario_email, '') not like 'automático%') then
          update public.contatos set status = d ->> 'status_antes', status_atualizado_em = now() where id = v_contato;
          perform public._evento(v_contato, 'status', v_atual, d ->> 'status_antes');
        end if;
      end if;
      perform public._evento(v_anf, 'dono_codigo', upper(v_cod), 'Desfeito');
    end if;

  elsif x.tipo = 'juntar' then
    select * into rf from jsonb_populate_record(null::public.contatos, d -> 'antes_fica');
    select * into rs from jsonb_populate_record(null::public.contatos, d -> 'antes_sai');
    update public.eventos set contato_id = rs.id where id in (select (jsonb_array_elements_text(d -> 'eventos'))::bigint);
    update public.convidados set contato_id = rs.id where id in (select (jsonb_array_elements_text(d -> 'convidados'))::uuid);
    update public.cupons_ponto set contato_id = rs.id where codigo in (select jsonb_array_elements_text(d -> 'cupons_ponto'));
    select status into v_atual from public.contatos where id = rf.id;
    update public.contatos set
      nome = rf.nome, telefone = rf.telefone, email = rf.email, empresa = rf.empresa, cargo = rf.cargo, segmento = rf.segmento,
      tipo = rf.tipo, nota = rf.nota, icp = rf.icp, icp_confirmado_em = rf.icp_confirmado_em, icp_confirmado_por = rf.icp_confirmado_por,
      data_workshop = rf.data_workshop, veio_workshop = rf.veio_workshop, cupom = rf.cupom, cupom_criado_em = rf.cupom_criado_em,
      ponto_contato = rf.ponto_contato,
      status = case when v_atual = d ->> 'status_depois' then rf.status else status end,
      status_atualizado_em = case when v_atual = d ->> 'status_depois' and v_atual is distinct from rf.status then now() else status_atualizado_em end
     where id = rf.id;
    update public.contatos set removido_em = rs.removido_em, juntado_a = null, cupom = rs.cupom where id = rs.id;
    perform public._evento(rf.id, 'juntado', rs.nome, 'Desfeito: cadastros separados de novo');
    perform public._evento(rs.id, 'juntado', null, 'Desfeito: voltou a ser um cadastro separado');
  end if;

  update public.acoes_desfazer set desfeita_em = now() where id = p_id;
  return jsonb_build_object('ok', true, 'ja_desfeita', false);
end $$;

-- ============ PERMISSÕES ============

revoke execute on function public._registrar_acao(text, text, jsonb), public._telefone_ok(text), public._empresa_vazia(text)
  from public, anon, authenticated;
revoke execute on function public.editar_dados(text, text, text, text, text, text), public.marcar_do_time(text, boolean),
  public.confirmar_dono_codigo(text, text, text, boolean), public.ligar_codigo_ponto_mover(text, text, text[]),
  public.juntar_contatos(text, text), public.ignorar_duplicado(text, text), public.desfazer_acao(bigint)
  from public, anon;
grant execute on function public.editar_dados(text, text, text, text, text, text), public.marcar_do_time(text, boolean),
  public.confirmar_dono_codigo(text, text, text, boolean), public.ligar_codigo_ponto_mover(text, text, text[]),
  public.juntar_contatos(text, text), public.ignorar_duplicado(text, text), public.desfazer_acao(bigint)
  to authenticated;
