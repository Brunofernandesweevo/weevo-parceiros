-- Desfaz a migração 0026 (CRM novo do Workshop em Collab). APAGA tudo que foi registrado no CRM novo.
-- O CRM antigo não é afetado.
drop table if exists public.collab_historico;
drop table if exists public.collab_parceiros;
drop table if exists public.collab_mensagens;
drop table if exists public.collab_perfis;
drop function if exists public._collab_antes();
drop function if exists public._collab_depois();
