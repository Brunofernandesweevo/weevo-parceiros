-- Desfaz a migração 0019 (agradecimento semanal). Perde só a data do último agradecimento de cada anfitrião.

alter table public.anfitrioes drop column if exists agradecido_em;
