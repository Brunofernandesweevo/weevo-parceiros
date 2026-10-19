-- Desfaz a migração 0024. Antes, use "Desfazer" nas ações que quiser voltar (ou desfazer_acao(id) para cada linha de
-- acoes_desfazer com desfeita_em vazio): cadastros juntados continuam arquivados e anfitriões criados continuam criados.

drop function if exists public.desfazer_acao(bigint);
drop function if exists public.ignorar_duplicado(text, text);
drop function if exists public.juntar_contatos(text, text);
drop function if exists public.ligar_codigo_ponto_mover(text, text, text[]);
drop function if exists public.confirmar_dono_codigo(text, text, text, boolean);
drop function if exists public.marcar_do_time(text, boolean);
drop function if exists public.editar_dados(text, text, text, text, text, text);
drop function if exists public._empresa_vazia(text);
drop function if exists public._telefone_ok(text);
drop function if exists public._registrar_acao(text, text, jsonb);
drop table if exists public.duplicados_ignorados;
drop table if exists public.acoes_desfazer;
alter table public.contatos drop column if exists juntado_a;
alter table public.contatos drop column if exists do_time;
