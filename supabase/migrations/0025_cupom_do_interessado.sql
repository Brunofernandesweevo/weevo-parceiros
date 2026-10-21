-- Cupom direto no card "Interessado em parceria" e conserto do cupom do ponto de contato. Pedido do Bruno em 21/10/2026.
--
-- 1) Cupom do ponto de contato: a função criar_cupom_ponto (migração 0016_cupom_unico_ponto) não chegou a ser aplicada
--    no Supabase, e por isso "Criar cupom" em Parceiros > Pontos de contato falhava sempre. Ela entra aqui de novo, sem a
--    troca dos cupons numerados que já existem (eles ficam como estão). Se o código Convidados_Nome_Sobrenome já for de
--    outro cupom, usa Convidados_Nome_Sobrenome_2, _3...
-- 2) Cupom do interessado: o card em "Interessado em parceria" cria o cupom Convidados_Nome_Sobrenome (o mesmo do botão
--    da aba Anfitriões) no nome do contato, sem pedir cadastro de parceiro. O cupom fica em cupons_anfitriao com
--    contato_id (dono) e anfitriao_id vazio até alguém usar.
-- 3) ativar_dono_cupom: quando outra pessoa usa esse cupom, o servidor chama esta função antes de registrar o convidado.
--    Ela cria (ou ativa) o cadastro de parceiro do dono, com o que faltar marcado em cadastro_pendente (Pendências do
--    Painel, sem travar nada), liga o cupom ao anfitrião e leva o dono a "Já indicou pessoas" (só para frente).
--    Dono excluído, do time ou numa saída do funil não é mexido: o uso fica em "Anfitriões não identificados".
-- 4) ativar_parceiro: arrastar o card para "Anfitrião ativo" não pede mais o cadastro completo. O parceiro fica Ativo
--    e o que faltar ("Por que é parceiro", regra, retribuição) vai para as Pendências do Painel.
-- Só acrescenta: não apaga dados. Para desfazer: supabase/reverter/0025_cupom_do_interessado.sql

-- ============ 1) CUPOM DO PONTO DE CONTATO ============

alter table public.cupons_ponto alter column max_usos drop not null;
alter table public.cupons_ponto alter column max_usos set default null;

create or replace function public.criar_cupom_ponto(p_ponto text, p_desconto int default 100, p_max_usos int default null)
returns public.cupons_ponto
language plpgsql security definer set search_path = '' as $$
declare
  v_ponto text := trim(coalesce(p_ponto, ''));
  v_base text := 'Convidados_' || public._nome_no_codigo(p_ponto);
  v_codigo text;
  v public.cupons_ponto;
  i int := 2;
begin
  perform public._exigir_operacao();
  if v_ponto = '' or length(public._nome_no_codigo(p_ponto)) < 2 then raise exception 'ponto_invalido'; end if;
  if coalesce(p_desconto, 0) not between 1 and 100 then raise exception 'desconto_invalido'; end if;
  if p_max_usos is not null and p_max_usos < 1 then raise exception 'quantidade_invalida'; end if;
  perform pg_advisory_xact_lock(hashtext('cupom_ponto:' || v_ponto));
  v_codigo := v_base;
  loop
    -- Já existe o cupom desse ponto de contato: devolve o mesmo (clicar duas vezes não cria outro).
    select * into v from public.cupons_ponto where lower(codigo) = lower(v_codigo);
    if found and v.ponto_contato = v_ponto then return v; end if;
    exit when not found and not public.codigo_em_uso(v_codigo);
    v_codigo := v_base || '_' || i;
    i := i + 1;
    if i > 30 then raise exception 'codigo_em_uso'; end if;
  end loop;
  insert into public.cupons_ponto (codigo, ponto_contato, numero, desconto, max_usos)
  values (v_codigo, v_ponto, coalesce((select max(numero) from public.cupons_ponto where ponto_contato = v_ponto), 0) + 1, p_desconto, p_max_usos)
  returning * into v;
  return v;
end $$;

revoke execute on function public.criar_cupom_ponto(text, int, int) from public, anon;
grant execute on function public.criar_cupom_ponto(text, int, int) to authenticated;

-- ============ 2) CUPOM DO INTERESSADO (DONO = CONTATO, AINDA SEM CADASTRO DE PARCEIRO) ============

alter table public.cupons_anfitriao add column contato_id text references public.contatos(id);
update public.cupons_anfitriao set contato_id = anfitriao_id where contato_id is null;
alter table public.cupons_anfitriao alter column anfitriao_id drop not null;
-- Um parceiro pode ficar com mais de um cupom (ex.: o do card e um que já tinha, quando é a mesma pessoa pelo WhatsApp).
alter table public.cupons_anfitriao drop constraint if exists cupons_anfitriao_anfitriao_id_key;
create index cupons_anfitriao_anfitriao on public.cupons_anfitriao (anfitriao_id);
create unique index cupons_anfitriao_contato_pendente on public.cupons_anfitriao (contato_id) where anfitriao_id is null;
alter table public.cupons_anfitriao add constraint cupons_anfitriao_dono check (anfitriao_id is not null or contato_id is not null);

-- Cadastro de parceiro criado sozinho, com "Por que é parceiro", regra ou retribuição a completar (Pendências do Painel).
alter table public.anfitrioes add column cadastro_pendente boolean not null default false;

-- Igual à 0020, agora gravando também o dono (contato_id).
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
  select * into v from public.cupons_anfitriao where anfitriao_id = p_anfitriao order by criado_em limit 1;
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
  insert into public.cupons_anfitriao (codigo, anfitriao_id, contato_id, desconto, max_usos)
  values (v_codigo, p_anfitriao, p_anfitriao, p_desconto, p_max_usos)
  returning * into v;
  return v;
end $$;

-- Botão "Criar cupom" do card. Mesmo código, desconto e validação do botão da aba Anfitriões. Se a pessoa já tem
-- cadastro de parceiro, é o próprio cupom de anfitrião. Admin e Operação.
create or replace function public.criar_cupom_interessado(p_contato text, p_codigo text default null, p_desconto int default 100, p_max_usos int default null)
returns public.cupons_anfitriao
language plpgsql security definer set search_path = '' as $$
declare
  c public.contatos;
  v public.cupons_anfitriao;
  v_base text;
  v_codigo text := nullif(trim(coalesce(p_codigo, '')), '');
  i int := 2;
begin
  perform public._exigir_operacao();
  select * into c from public.contatos where id = p_contato and removido_em is null;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  if c.do_time then raise exception 'contato_do_time'; end if;
  if exists (select 1 from public.anfitrioes where contato_id = p_contato) then
    return public.criar_cupom_anfitriao(p_contato, p_codigo, p_desconto, p_max_usos);
  end if;
  if coalesce(p_desconto, 0) not between 1 and 100 then raise exception 'desconto_invalido'; end if;
  if p_max_usos is not null and p_max_usos < 1 then raise exception 'quantidade_invalida'; end if;
  -- Trava por contato: dois cliques ao mesmo tempo não criam dois cupons.
  perform pg_advisory_xact_lock(hashtext('cupom_interessado:' || p_contato));
  select * into v from public.cupons_anfitriao where contato_id = p_contato order by criado_em limit 1;
  if found then return v; end if;
  if v_codigo is not null then
    if v_codigo !~ '^[A-Za-z0-9_-]{3,40}$' then raise exception 'codigo_invalido'; end if;
    if public.codigo_em_uso(v_codigo) then raise exception 'codigo_em_uso'; end if;
  else
    v_base := 'Convidados_' || public._nome_no_codigo(public._nome_curto(c.nome));
    if length(v_base) < 14 then raise exception 'codigo_invalido'; end if;
    v_codigo := v_base;
    while public.codigo_em_uso(v_codigo) loop
      v_codigo := v_base || '_' || i;
      i := i + 1;
    end loop;
  end if;
  insert into public.cupons_anfitriao (codigo, anfitriao_id, contato_id, desconto, max_usos)
  values (v_codigo, null, p_contato, p_desconto, p_max_usos)
  returning * into v;
  perform public._evento(p_contato, 'cupom_interessado', null, v_codigo);
  return v;
end $$;

-- ============ 3) O CUPOM FOI USADO: O DONO VIRA PARCEIRO ATIVO ============

create or replace function public.ativar_dono_cupom(p_codigo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v public.cupons_anfitriao;
  c public.contatos;
  a public.anfitrioes;
  v_criou boolean;
  v_quem text := 'automático (cupom do interessado usado)';
begin
  perform public._exigir_operacao();
  select * into v from public.cupons_anfitriao where lower(codigo) = lower(trim(coalesce(p_codigo, ''))) for update;
  if not found then return jsonb_build_object('situacao', 'nao_e_cupom'); end if;
  if v.anfitriao_id is not null then return jsonb_build_object('situacao', 'ja_ativo', 'anfitriao_id', v.anfitriao_id); end if;
  select * into c from public.contatos where id = v.contato_id;
  -- Cadastro duplicado juntado a outro (migração 0024): o cupom passa a ser de quem ficou.
  if c.removido_em is not null and c.juntado_a is not null then
    select * into c from public.contatos where id = c.juntado_a;
  end if;
  -- Quem foi excluído no CRM nunca volta.
  if c.id is null or c.removido_em is not null then return jsonb_build_object('situacao', 'dono_excluido'); end if;
  if c.do_time then return jsonb_build_object('situacao', 'dono_do_time'); end if;
  if c.status in ('Faltou ao workshop', 'Não tem interesse', 'Não tem perfil para parceria nem para cliente') then
    return jsonb_build_object('situacao', 'dono_em_saida');
  end if;

  v_criou := not exists (select 1 from public.anfitrioes where contato_id = c.id);
  a := public._garantir_anfitriao(c.id);
  if a.contato_id is null then return jsonb_build_object('situacao', 'sem_anfitriao'); end if;
  if v_criou and a.contato_id = c.id then
    update public.anfitrioes set motivo_parceria = 'Cadastro automático: o cupom ' || v.codigo || ' foi usado por um convidado.'
     where contato_id = a.contato_id;
  end if;
  -- Já tinha cadastro (ex.: Candidato): passa a Ativo. O ICP e o resto ficam como pendência, não como bloqueio.
  if a.situacao <> 'ativo' then
    update public.anfitrioes set situacao = 'ativo' where contato_id = a.contato_id;
    insert into public.eventos (contato_id, tipo, de, para, usuario_id, usuario_email)
    values (a.contato_id, 'anfitriao_ativado', a.situacao, 'ativo', auth.uid(), v_quem);
  end if;
  update public.anfitrioes set cadastro_pendente = true
   where contato_id = a.contato_id
     and (v_criou or trim(coalesce(motivo_parceria, '')) = '' or motivo_parceria like 'Cadastro automático%'
          or (programa = 'parceiro' and retribuicao is null));
  update public.cupons_anfitriao set anfitriao_id = a.contato_id where codigo = v.codigo;
  perform public._avancar_contato(a.contato_id, 'Já indicou pessoas', v_quem);
  insert into public.eventos (contato_id, tipo, de, para, usuario_id, usuario_email)
  values (a.contato_id, 'cupom_interessado', upper(v.codigo), 'Cupom usado: cadastro de parceiro ativo', auth.uid(), v_quem);
  return jsonb_build_object('situacao', 'ativado', 'anfitriao_id', a.contato_id, 'criou', v_criou);
end $$;

-- ============ 4) ARRASTAR PARA "ANFITRIÃO ATIVO" SEM CADASTRO COMPLETO ============

-- Chamada pelo Funil logo depois de mudar a etapa para "Anfitrião ativo". O cadastro já nasce pelo gatilho da 0017;
-- aqui quem já tinha cadastro (Candidato, Treinado, Pausado ou Inativo) passa a Ativo, e o que faltar vira pendência.
create or replace function public.ativar_parceiro(p_contato text) returns public.anfitrioes
language plpgsql security definer set search_path = '' as $$
declare a public.anfitrioes;
begin
  perform public._exigir_carteira(p_contato);
  a := public._garantir_anfitriao(p_contato);
  if a.contato_id is null then raise exception 'sem_anfitriao'; end if;
  if a.situacao <> 'ativo' then
    update public.anfitrioes set situacao = 'ativo' where contato_id = a.contato_id;
    perform public._evento(a.contato_id, 'anfitriao_ativado', a.situacao, 'ativo');
  end if;
  update public.anfitrioes set cadastro_pendente = true
   where contato_id = a.contato_id
     and (trim(coalesce(motivo_parceria, '')) = '' or motivo_parceria like 'Cadastro automático%'
          or (programa = 'parceiro' and retribuicao is null));
  select * into a from public.anfitrioes where contato_id = a.contato_id;
  return a;
end $$;

revoke execute on function public.criar_cupom_interessado(text, text, int, int), public.ativar_dono_cupom(text), public.ativar_parceiro(text) from public, anon;
grant execute on function public.criar_cupom_interessado(text, text, int, int), public.ativar_dono_cupom(text), public.ativar_parceiro(text) to authenticated;
