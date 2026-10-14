-- Participantes do workshop entram sozinhos no CRM, com dados e ICP sugerido. Pedido do Bruno em 14/10/2026.
--
-- 1) Contato ganha e-mail, cargo, data do workshop em que esteve e o ICP sugerido (pesquisa feita pela rotina
--    pós-workshop), que o Bruno confirma ou corrige no Funil.
-- 2) Quem chega pelo workshop tem origem 'workshop' e entra na carteira do Bruno Fernandes (novo ponto de contato).
-- 3) Funções para confirmar o ICP e completar dados que faltaram (gravam o evento de histórico junto).
-- Só acrescenta: não altera nem apaga dados que já existem.

alter table public.contatos
  add column email text not null default '',
  add column cargo text not null default '',
  add column data_workshop date,
  -- {"icp_relacao": true|false|null, ..., "perfil": "Parceiro"|"Cliente"|"", "resumo": "...", "fontes": ["url"], "sugerido_em": "ISO"}
  add column icp jsonb,
  add column icp_confirmado_em timestamptz,
  add column icp_confirmado_por text;

alter table public.contatos drop constraint contatos_origem_check;
alter table public.contatos add constraint contatos_origem_check check (origem in ('planilha', 'indicacao', 'workshop'));
create index contatos_data_workshop on public.contatos (data_workshop desc) where data_workshop is not null;

-- Bruno vira ponto de contato e fica ligado ao próprio login.
insert into public.responsaveis (nome) values ('Bruno Fernandes') on conflict do nothing;
update public.usuarios_autorizados set responsavel = 'Bruno Fernandes'
 where email = 'bruno.fernandes@weevoedu.com' and responsavel is null;

-- Confirma (ou corrige) o ICP do contato. p_icp traz os 5 critérios como true/false.
create or replace function public.confirmar_icp(p_id text, p_icp jsonb, p_tipo text default null) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v_antes public.contatos; v_depois public.contatos; v_icp jsonb;
begin
  perform public._exigir_carteira(p_id);
  select * into v_antes from public.contatos where id = p_id and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  v_icp := coalesce(v_antes.icp, '{}'::jsonb) || jsonb_build_object(
    'icp_relacao', coalesce((p_icp->>'icp_relacao')::boolean, false),
    'icp_carteira', coalesce((p_icp->>'icp_carteira')::boolean, false),
    'icp_ganha_ia', coalesce((p_icp->>'icp_ganha_ia')::boolean, false),
    'icp_nao_vende_ia', coalesce((p_icp->>'icp_nao_vende_ia')::boolean, false),
    'icp_viu_workshop', coalesce((p_icp->>'icp_viu_workshop')::boolean, false));
  if p_icp ? 'nota' then v_icp := v_icp || jsonb_build_object('nota', left(coalesce(p_icp->>'nota', ''), 1000)); end if;
  update public.contatos set icp = v_icp, icp_confirmado_em = now(), icp_confirmado_por = public.email_atual(),
    tipo = case when p_tipo in ('Parceiro', 'Cliente', '') then p_tipo else tipo end
   where id = p_id returning * into v_depois;
  perform public._evento(p_id, 'icp', null,
    'ICP confirmado: ' || (select count(*) from jsonb_each(v_icp) e where e.key like 'icp\_%' and e.value = 'true'::jsonb) || '/5');
  return v_depois;
end $$;

-- Completa os dados de quem entrou pelo workshop sem algum dado essencial. Campo vazio não apaga o que já existe.
create or replace function public.completar_dados(p_id text, p_nome text, p_telefone text, p_email text, p_empresa text, p_cargo text)
returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v_antes public.contatos; v_depois public.contatos;
begin
  perform public._exigir_carteira(p_id);
  select * into v_antes from public.contatos where id = p_id and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  update public.contatos set
    nome = coalesce(nullif(trim(p_nome), ''), nome),
    telefone = coalesce(nullif(trim(p_telefone), ''), telefone),
    email = coalesce(nullif(lower(trim(p_email)), ''), email),
    empresa = coalesce(nullif(trim(p_empresa), ''), empresa),
    cargo = coalesce(nullif(trim(p_cargo), ''), cargo)
   where id = p_id returning * into v_depois;
  perform public._evento(p_id, 'dados', null, 'Dados completados');
  return v_depois;
end $$;

revoke execute on function public.confirmar_icp(text, jsonb, text), public.completar_dados(text, text, text, text, text, text) from public, anon;
grant execute on function public.confirmar_icp(text, jsonb, text), public.completar_dados(text, text, text, text, text, text) to authenticated;
