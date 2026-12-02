-- Desfaz a 0031: some o controle mensal dos parceiros padrão e a marca de "padrão" nos cards.
drop table if exists public.collab_padrao_mes;
drop function if exists public._collab_padrao_mes_antes();
alter table public.collab_parceiros drop column if exists padrao_desde;
