-- Desfaz a migração 0025 (cupom do interessado) sem apagar dados: as colunas cupons_anfitriao.contato_id e
-- anfitrioes.cadastro_pendente e os cupons já criados ficam guardados; só as funções novas saem e criar_cupom_anfitriao
-- volta a ser como na 0020. A criar_cupom_ponto fica (sem ela o "Criar cupom" do ponto de contato volta a falhar).
drop function if exists public.criar_cupom_interessado(text, text, int, int);
drop function if exists public.ativar_dono_cupom(text);
drop function if exists public.ativar_parceiro(text);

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
  select * into v from public.cupons_anfitriao where anfitriao_id = p_anfitriao;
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
  insert into public.cupons_anfitriao (codigo, anfitriao_id, desconto, max_usos)
  values (v_codigo, p_anfitriao, p_desconto, p_max_usos)
  returning * into v;
  return v;
end $$;
