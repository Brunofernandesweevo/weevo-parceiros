-- Novas etapas do contato (pedido do Raí em 02/10/2026).
-- Converte as etapas antigas, registra cada conversão no histórico e passa a aceitar só as etapas novas.

-- 1) conversão dos contatos existentes (a data de atualização não muda: não foi ação de ninguém do time)
with mapa(antigo, novo) as (values
  ('Mensagem enviada', 'Primeira mensagem enviada'),
  ('Respondeu', 'Demonstrou interesse'),
  ('Reunião marcada', 'Demonstrou interesse'),
  ('Topou', 'Demonstrou interesse'),
  ('Não topou', 'Não tem interesse'),
  ('Sem resposta (3 tentativas)', 'Primeira mensagem enviada'),
  ('Sem potencial de parceria', 'Não tem perfil para parceria nem para cliente')
),
mudados as (
  update public.contatos c set status = m.novo
    from mapa m
   where c.status = m.antigo
  returning c.id, m.antigo, m.novo
)
insert into public.eventos (contato_id, tipo, de, para, usuario_email)
select id, 'status', antigo, novo, 'migração de etapas' from mudados;

-- 2) o banco só aceita as etapas novas
alter table public.contatos add constraint contatos_status_valido check (status in (
  'A contatar', 'Primeira mensagem enviada', 'Demonstrou interesse', 'Se inscreveu no workshop', 'Veio no workshop',
  'Fez a primeira indicação', 'Continuou indicando', 'Teve indicação fechada na imersão', 'Não tem interesse',
  'Não tem perfil para parceria nem para cliente'
));

-- 3) troca manual de etapa (a validação agora é a regra acima)
create or replace function public.mudar_status(p_id text, p_status text) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v_antes public.contatos; v_depois public.contatos;
begin
  perform public._exigir_autorizado();
  select * into v_antes from public.contatos where id = p_id and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  update public.contatos set status = p_status, status_atualizado_em = now() where id = p_id returning * into v_depois;
  perform public._evento(p_id, 'status', v_antes.status, p_status);
  return v_depois;
end $$;

-- 4) mudanças automáticas: copiar convite ou abrir WhatsApp leva a "Primeira mensagem enviada";
--    copiar os detalhes leva a "Demonstrou interesse".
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
    v_novo := 'Demonstrou interesse';
  end if;
  if v_novo is not null then
    v_antes := v.status;
    update public.contatos set status = v_novo, status_atualizado_em = now() where id = p_id returning * into v;
    perform public._evento(p_id, 'status', v_antes, v_novo);
  end if;
  return v;
end $$;
