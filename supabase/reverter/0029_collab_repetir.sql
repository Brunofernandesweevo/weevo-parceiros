-- Desfaz a migração 0029. Os cards de repetição continuam no funil, só perdem a marca de rodada.
drop index if exists public.collab_parceiros_repete_de;
alter table public.collab_parceiros drop column if exists repete_de, drop column if exists rodada;
