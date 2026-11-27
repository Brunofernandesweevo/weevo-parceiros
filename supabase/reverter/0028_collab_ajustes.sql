-- Desfaz a migração 0028. A tela volta a mostrar a meta padrão (3 collabs até 23/12/2026).
drop table if exists public.collab_ajustes;
drop function if exists public._collab_ajustes_antes();
