-- Desfaz a migração 0027. Quem estava em "Pediu para colocar para depois" volta para "Abordado".
update public.collab_parceiros set etapa = 'abordado' where etapa = 'depois';
alter table public.collab_parceiros drop constraint if exists collab_parceiros_etapa_check;
alter table public.collab_parceiros add constraint collab_parceiros_etapa_check check (etapa in
  ('a_abordar', 'abordado', 'reuniao', 'acordo', 'kit', 'presenca', 'workshop', 'pos', 'concluido', 'descartado'));
