-- Indicados do anfitrião (parceiro). Pedido do Bruno em 16/10/2026.
--
-- Quem o parceiro indicou vira convidado dele (tabela convidados, a mesma que a aba Anfitriões e o "Agradecer" já
-- usam), agora ligado ao contato do indicado. O contato continua com o ponto de contato dele ("Indicado por").
-- 1) convidados.contato_id: liga o convidado ao contato do CRM (um contato aparece uma vez por anfitrião).
-- 2) ligar_indicados(anfitrião, contatos[]) e indicar_novo(anfitrião, nome, WhatsApp): usados quando o card vai para
--    "Já indicou pessoas". O cadastro rápido procura o WhatsApp na base antes de criar; quem é criado fica na
--    carteira do mesmo ponto de contato do parceiro.
-- 3) O convidado acompanha a etapa do contato: se inscreveu -> Inscrito; foi ao workshop -> Presente;
--    faltou -> Ausente. Só avança (Comprou, Não comprou e Desistiu não mudam).
-- 4) Convidado que entra pelo cupom do anfitrião é ligado ao contato pelos 8 últimos dígitos do WhatsApp.
-- Só acrescenta: não apaga dados. Para desfazer: supabase/reverter/0018_indicados_do_anfitriao.sql

-- ============ 1) LIGAÇÃO CONVIDADO -> CONTATO ============

alter table public.convidados add column contato_id text references public.contatos(id);
create unique index convidados_anfitriao_contato on public.convidados (anfitriao_id, contato_id) where contato_id is not null;
create index convidados_contato on public.convidados (contato_id) where contato_id is not null;

-- Etapa do convidado que corresponde à etapa do contato (null = não diz nada).
create or replace function public._etapa_convidado_do_contato(p_status text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_status in ('Foi ao workshop', 'Interessado em parceria', 'Anfitrião ativo', 'Já indicou pessoas', 'Indicado comprou a imersão') then 'Presente'
    when p_status = 'Faltou ao workshop' then 'Ausente'
    when p_status = 'Se inscreveu no workshop' then 'Inscrito'
  end
$$;

-- Ordem para só avançar. Comprou / Não comprou / Desistiu ficam de fora (nunca são trocados).
create or replace function public._ordem_etapa_convidado(p_etapa text) returns int
language sql immutable set search_path = '' as $$
  select case p_etapa when 'Convite enviado' then 0 when 'Inscrito' then 1 when 'Confirmado' then 2
    when 'Ausente' then 3 when 'Presente' then 4 else 99 end
$$;

-- ============ 2) LIGAR INDICADOS ============

-- Anfitrião do contato (garante o cadastro, como na 0017). Devolve o contato_id do anfitrião.
create or replace function public._anfitriao_para_indicar(p_contato text) returns text
language plpgsql security definer set search_path = '' as $$
declare a public.anfitrioes;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then perform public._exigir_carteira(p_contato); end if;
  a := public._garantir_anfitriao(p_contato);
  if a.contato_id is null then raise exception 'sem_anfitriao'; end if;
  return a.contato_id;
end $$;

create or replace function public._ligar_indicado(p_anfitriao text, p_contato text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare c public.contatos; v_etapa text; v_edicao bigint; v_id uuid;
begin
  select * into c from public.contatos where id = p_contato and removido_em is null;
  if not found or c.id = p_anfitriao then return false; end if;
  v_etapa := coalesce(public._etapa_convidado_do_contato(c.status), 'Convite enviado');
  select id into v_edicao from public.edicoes where data = c.data_workshop;
  -- Já ligado (inclusive se tinha sido tirado por engano): volta a valer, sem duplicar.
  update public.convidados set etapa = v_etapa, edicao_id = coalesce(edicao_id, v_edicao)
   where anfitriao_id = p_anfitriao and contato_id = c.id and etapa = 'Desistiu'
  returning id into v_id;
  if v_id is not null then return true; end if;
  insert into public.convidados (anfitriao_id, contato_id, nome, whatsapp, email, empresa, cargo, etapa, edicao_id, observacoes)
  values (p_anfitriao, c.id, c.nome, c.telefone, coalesce(c.email, ''), c.empresa, coalesce(c.cargo, ''), v_etapa, v_edicao,
          'Indicado pelo parceiro (marcado no Funil).')
  on conflict (anfitriao_id, contato_id) where contato_id is not null do nothing
  returning id into v_id;
  return v_id is not null;
end $$;

-- Liga contatos que já estão na base. Devolve quantos foram ligados agora.
create or replace function public.ligar_indicados(p_anfitriao_contato text, p_contatos text[]) returns int
language plpgsql security definer set search_path = '' as $$
declare v_anf text; v_id text; n int := 0;
begin
  v_anf := public._anfitriao_para_indicar(p_anfitriao_contato);
  foreach v_id in array coalesce(p_contatos, '{}') loop
    if public._ligar_indicado(v_anf, v_id) then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Cadastro rápido (nome e WhatsApp). Se o WhatsApp já está na base, usa esse contato. Devolve o id do contato.
create or replace function public.indicar_novo(p_anfitriao_contato text, p_nome text, p_whatsapp text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_anf text; v_dig text; v_id text; v_ponto text; v_nome text := trim(coalesce(p_nome, ''));
begin
  if v_nome = '' then raise exception 'nome_vazio'; end if;
  v_dig := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  if length(v_dig) < 10 then raise exception 'whatsapp_invalido'; end if;
  v_anf := public._anfitriao_para_indicar(p_anfitriao_contato);
  select id into v_id from public.contatos
   where removido_em is null and telefone <> '' and right(regexp_replace(telefone, '\D', '', 'g'), 8) = right(v_dig, 8)
   order by criado_em limit 1;
  if v_id is null then
    select ponto_contato into v_ponto from public.contatos where id = p_anfitriao_contato;
    v_id := 'indicado-' || lower(regexp_replace(translate(v_nome, 'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ', 'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn'), '[^A-Za-z0-9]', '', 'g'))
            || '-' || right(v_dig, 4) || '-' || to_char(clock_timestamp(), 'YYMMDDHH24MISS');
    insert into public.contatos (id, nome, telefone, tipo, ponto_contato_original, ponto_contato, origem, status, criado_por)
    values (v_id, v_nome, trim(p_whatsapp), 'Cliente', coalesce(v_ponto, ''), coalesce(v_ponto, ''), 'indicacao', 'A contatar', auth.uid());
    insert into public.eventos (contato_id, tipo, de, para, usuario_id, usuario_email)
    values (v_id, 'criacao', null, v_nome || ' (indicado por ' || (select nome from public.contatos where id = v_anf) || ')',
            auth.uid(), coalesce(nullif(public.email_atual(), ''), 'automático'));
  end if;
  perform public._ligar_indicado(v_anf, v_id);
  return v_id;
end $$;

-- Tirar um indicado marcado por engano: não apaga, marca "Desistiu" (dá para ligar de novo).
create or replace function public.tirar_indicado(p_convidado uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.convidados;
begin
  select * into v from public.convidados where id = p_convidado;
  if not found then raise exception 'convidado_nao_encontrado'; end if;
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then perform public._exigir_carteira(v.anfitriao_id); end if;
  update public.convidados set etapa = 'Desistiu', observacoes = trim(observacoes || ' Tirado da lista de indicados.')
   where id = p_convidado and etapa not in ('Comprou a imersão', 'Desistiu');
end $$;

-- ============ 3) CONVIDADO ACOMPANHA A ETAPA DO CONTATO ============

create or replace function public._contato_atualiza_convidados() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_etapa text := public._etapa_convidado_do_contato(new.status);
begin
  if v_etapa is null then return null; end if;
  update public.convidados cv
     set etapa = v_etapa,
         edicao_id = coalesce(cv.edicao_id, (select e.id from public.edicoes e where e.data = new.data_workshop))
   where cv.contato_id = new.id
     and public._ordem_etapa_convidado(cv.etapa) < public._ordem_etapa_convidado(v_etapa);
  return null;
end $$;
create trigger atualiza_convidados after update of status on public.contatos
  for each row when (new.status is distinct from old.status) execute function public._contato_atualiza_convidados();

-- ============ 4) CONVIDADO DO CUPOM -> CONTATO PELO WHATSAPP ============

create or replace function public._convidado_liga_contato() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_dig text := right(regexp_replace(coalesce(new.whatsapp, ''), '\D', '', 'g'), 8); v_id text;
begin
  if new.contato_id is not null or length(v_dig) < 8 then return new; end if;
  select id into v_id from public.contatos
   where removido_em is null and telefone <> '' and right(regexp_replace(telefone, '\D', '', 'g'), 8) = v_dig
   order by criado_em limit 1;
  -- Se esse contato já é indicado do mesmo anfitrião (marcado no Funil), não liga de novo: o servidor junta os dois.
  if v_id is not null and not exists (select 1 from public.convidados where anfitriao_id = new.anfitriao_id and contato_id = v_id and id <> new.id) then
    new.contato_id := v_id;
  end if;
  return new;
end $$;
create trigger liga_contato before insert or update of whatsapp on public.convidados
  for each row execute function public._convidado_liga_contato();

revoke execute on function public._etapa_convidado_do_contato(text), public._ordem_etapa_convidado(text),
  public._anfitriao_para_indicar(text), public._ligar_indicado(text, text), public._contato_atualiza_convidados(),
  public._convidado_liga_contato() from public, anon, authenticated;
revoke execute on function public.ligar_indicados(text, text[]), public.indicar_novo(text, text, text), public.tirar_indicado(uuid)
  from public, anon;
grant execute on function public.ligar_indicados(text, text[]), public.indicar_novo(text, text, text), public.tirar_indicado(uuid)
  to authenticated;
