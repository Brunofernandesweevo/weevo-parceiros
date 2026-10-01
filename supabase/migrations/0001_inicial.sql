-- Convites de Parceiros Weevo: estrutura inicial do banco.
-- Toda escrita em contatos, eventos e config_mensagem passa pelas funções (RPC) abaixo,
-- que gravam a alteração e o evento de histórico na mesma transação.

-- ============ TABELAS ============

create table public.responsaveis (
  nome text primary key,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.usuarios_autorizados (
  email text primary key check (email = lower(email)),
  nome text,
  admin boolean not null default false
);

create table public.contatos (
  id text primary key,
  nome text not null,
  empresa text not null default '',
  telefone text not null default '',
  segmento text not null default '',
  tipo text not null default '',
  nota smallint check (nota between 0 and 5),
  ponto_contato_original text not null default '',
  ponto_contato text not null default '',
  veio_workshop boolean not null default false,
  status text not null default 'A contatar',
  status_atualizado_em timestamptz,
  cupom text unique,
  origem text not null default 'planilha' check (origem in ('planilha', 'indicacao')),
  criado_por uuid references auth.users(id),
  criado_em timestamptz not null default now(),
  removido_em timestamptz
);
create index on public.contatos (ponto_contato);
create index on public.contatos (status);

create table public.eventos (
  id bigint generated always as identity primary key,
  contato_id text references public.contatos(id),
  tipo text not null,
  de text,
  para text,
  usuario_id uuid references auth.users(id),
  usuario_email text,
  em timestamptz not null default now()
);
create index on public.eventos (contato_id, em desc);
create index on public.eventos (usuario_id);

create table public.config_mensagem (
  id smallint primary key default 1 check (id = 1),
  tpl1 text not null,
  tpl2 text not null,
  data_evento text not null,
  local text not null,
  link text not null,
  imagem_path text not null,
  atualizado_por uuid references auth.users(id),
  atualizado_em timestamptz not null default now()
);

-- ============ QUEM PODE ENTRAR ============

create or replace function public.email_atual() returns text
language sql stable set search_path = '' as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''))
$$;

create or replace function public.eh_autorizado() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.usuarios_autorizados u where u.email = public.email_atual())
$$;

create or replace function public.eh_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.usuarios_autorizados u where u.email = public.email_atual() and u.admin)
$$;

-- Bloqueia a criação de conta para e-mails fora da lista de autorizados.
create or replace function public.bloquear_nao_autorizado() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.usuarios_autorizados u where u.email = lower(new.email)) then
    raise exception 'email_nao_autorizado';
  end if;
  return new;
end $$;

create trigger bloquear_nao_autorizado
  before insert on auth.users
  for each row execute function public.bloquear_nao_autorizado();

-- ============ RLS (regras de acesso por linha) ============

alter table public.responsaveis enable row level security;
alter table public.usuarios_autorizados enable row level security;
alter table public.contatos enable row level security;
alter table public.eventos enable row level security;
alter table public.config_mensagem enable row level security;

create policy "time le" on public.contatos for select to authenticated using ((select public.eh_autorizado()));
create policy "time le" on public.eventos for select to authenticated using ((select public.eh_autorizado()));
create policy "time le" on public.config_mensagem for select to authenticated using ((select public.eh_autorizado()));

create policy "time le" on public.responsaveis for select to authenticated using ((select public.eh_autorizado()));
create policy "admin inclui" on public.responsaveis for insert to authenticated with check ((select public.eh_admin()));
create policy "admin altera" on public.responsaveis for update to authenticated using ((select public.eh_admin())) with check ((select public.eh_admin()));
create policy "admin apaga" on public.responsaveis for delete to authenticated using ((select public.eh_admin()));

create policy "time le" on public.usuarios_autorizados for select to authenticated using ((select public.eh_autorizado()));
create policy "admin inclui" on public.usuarios_autorizados for insert to authenticated with check ((select public.eh_admin()));
create policy "admin altera" on public.usuarios_autorizados for update to authenticated using ((select public.eh_admin())) with check ((select public.eh_admin()));
create policy "admin apaga" on public.usuarios_autorizados for delete to authenticated using ((select public.eh_admin()) and email <> (select public.email_atual()));

-- Ninguém sem login acessa nada.
revoke all on all tables in schema public from anon;

-- ============ FUNÇÕES DE ESCRITA ============

create or replace function public._exigir_autorizado() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.eh_autorizado() then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;
end $$;

create or replace function public._evento(p_contato text, p_tipo text, p_de text, p_para text) returns void
language sql security definer set search_path = '' as $$
  insert into public.eventos (contato_id, tipo, de, para, usuario_id, usuario_email)
  values (p_contato, p_tipo, p_de, p_para, auth.uid(), public.email_atual())
$$;

create or replace function public.mudar_status(p_id text, p_status text) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v_antes public.contatos; v_depois public.contatos;
begin
  perform public._exigir_autorizado();
  if p_status not in ('A contatar', 'Mensagem enviada', 'Respondeu', 'Reunião marcada', 'Topou', 'Não topou',
                      'Sem resposta (3 tentativas)', 'Sem potencial de parceria') then
    raise exception 'status_invalido';
  end if;
  select * into v_antes from public.contatos where id = p_id and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  update public.contatos set status = p_status, status_atualizado_em = now() where id = p_id returning * into v_depois;
  perform public._evento(p_id, 'status', v_antes.status, p_status);
  return v_depois;
end $$;

-- Cópias e WhatsApp: registra a ação e aplica a mudança automática de status.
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
    v_novo := 'Mensagem enviada';
  elsif p_tipo = 'copia_detalhes' and v.status in ('A contatar', 'Mensagem enviada') then
    v_novo := 'Respondeu';
  end if;
  if v_novo is not null then
    v_antes := v.status;
    update public.contatos set status = v_novo, status_atualizado_em = now() where id = p_id returning * into v;
    perform public._evento(p_id, 'status', v_antes, v_novo);
  end if;
  return v;
end $$;

create or replace function public.mudar_ponto(p_id text, p_ponto text) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v_antes public.contatos; v_depois public.contatos;
begin
  perform public._exigir_autorizado();
  select * into v_antes from public.contatos where id = p_id and removido_em is null for update;
  if not found then raise exception 'contato_nao_encontrado'; end if;
  update public.contatos set ponto_contato = coalesce(trim(p_ponto), '') where id = p_id returning * into v_depois;
  perform public._evento(p_id, 'ponto_contato', v_antes.ponto_contato, v_depois.ponto_contato);
  return v_depois;
end $$;

create or replace function public.criar_indicacao(
  p_id text, p_nome text, p_empresa text, p_telefone text, p_segmento text,
  p_tipo text, p_nota smallint, p_ponto text, p_cupom text
) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v public.contatos; v_dig text; v_base text; v_cupom text; i int := 2;
begin
  perform public._exigir_autorizado();
  if coalesce(trim(p_nome), '') = '' then raise exception 'nome_vazio'; end if;
  if coalesce(trim(p_ponto), '') = '' then raise exception 'ponto_vazio'; end if;
  if p_id !~ '^novo-' then raise exception 'id_invalido'; end if;
  v_dig := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g');
  if v_dig <> '' and exists (
    select 1 from public.contatos c
    where c.removido_em is null and c.telefone <> ''
      and right(regexp_replace(c.telefone, '\D', '', 'g'), 8) = right(v_dig, 8)
  ) then
    raise exception 'telefone_duplicado';
  end if;
  -- cupom é único: se já existir, acrescenta _2, _3...
  v_base := nullif(trim(coalesce(p_cupom, '')), '');
  v_cupom := v_base;
  while v_cupom is not null and exists (select 1 from public.contatos where cupom = v_cupom) loop
    v_cupom := v_base || '_' || i;
    i := i + 1;
  end loop;
  insert into public.contatos (id, nome, empresa, telefone, segmento, tipo, nota, ponto_contato_original, ponto_contato,
                               status, cupom, origem, criado_por)
  values (p_id, trim(p_nome), trim(coalesce(p_empresa, '')), trim(coalesce(p_telefone, '')), trim(coalesce(p_segmento, '')),
          coalesce(p_tipo, ''), p_nota, trim(p_ponto), trim(p_ponto), 'A contatar', v_cupom, 'indicacao', auth.uid())
  returning * into v;
  perform public._evento(p_id, 'criacao', null, v.nome || ' (' || v.ponto_contato || ')');
  return v;
end $$;

create or replace function public.remover_indicacao(p_id text) returns public.contatos
language plpgsql security definer set search_path = '' as $$
declare v public.contatos;
begin
  perform public._exigir_autorizado();
  update public.contatos set removido_em = now()
   where id = p_id and origem = 'indicacao' and removido_em is null
  returning * into v;
  if not found then raise exception 'so_indicacao_pode_ser_removida'; end if;
  perform public._evento(p_id, 'remocao', v.nome, null);
  return v;
end $$;

create or replace function public.salvar_mensagem(p_tpl1 text, p_tpl2 text, p_data text, p_local text, p_link text)
returns public.config_mensagem
language plpgsql security definer set search_path = '' as $$
declare v_antes public.config_mensagem; v_depois public.config_mensagem;
begin
  perform public._exigir_autorizado();
  select * into v_antes from public.config_mensagem where id = 1 for update;
  update public.config_mensagem
     set tpl1 = p_tpl1, tpl2 = p_tpl2, data_evento = p_data, local = p_local, link = p_link,
         atualizado_por = auth.uid(), atualizado_em = now()
   where id = 1
  returning * into v_depois;
  perform public._evento(null, 'mensagem_padrao',
    json_build_object('tpl1', v_antes.tpl1, 'tpl2', v_antes.tpl2, 'data', v_antes.data_evento, 'local', v_antes.local, 'link', v_antes.link)::text,
    json_build_object('tpl1', p_tpl1, 'tpl2', p_tpl2, 'data', p_data, 'local', p_local, 'link', p_link)::text);
  return v_depois;
end $$;

create or replace function public.salvar_imagem(p_path text) returns public.config_mensagem
language plpgsql security definer set search_path = '' as $$
declare v_antes text; v_depois public.config_mensagem;
begin
  perform public._exigir_autorizado();
  select imagem_path into v_antes from public.config_mensagem where id = 1 for update;
  update public.config_mensagem set imagem_path = p_path, atualizado_por = auth.uid(), atualizado_em = now()
   where id = 1 returning * into v_depois;
  perform public._evento(null, 'imagem_convite', v_antes, p_path);
  return v_depois;
end $$;

-- Só usuários logados podem chamar as funções; as funções internas ninguém chama direto.
revoke execute on all functions in schema public from public, anon;
grant execute on function public.eh_autorizado(), public.eh_admin(), public.email_atual(),
  public.mudar_status(text, text), public.registrar_acao(text, text), public.mudar_ponto(text, text),
  public.criar_indicacao(text, text, text, text, text, text, smallint, text, text),
  public.remover_indicacao(text), public.salvar_mensagem(text, text, text, text, text), public.salvar_imagem(text)
  to authenticated;
revoke execute on function public._exigir_autorizado(), public._evento(text, text, text, text),
  public.bloquear_nao_autorizado() from authenticated;

-- ============ TEMPO REAL ============

alter publication supabase_realtime add table public.contatos, public.config_mensagem;

-- ============ ARQUIVOS (imagem do convite) ============

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('convites', 'convites', false, 10485760, array['image/png'])
on conflict (id) do nothing;

create policy "time le convites" on storage.objects for select to authenticated
  using (bucket_id = 'convites' and (select public.eh_autorizado()));
create policy "time envia convites" on storage.objects for insert to authenticated
  with check (bucket_id = 'convites' and (select public.eh_autorizado()));
