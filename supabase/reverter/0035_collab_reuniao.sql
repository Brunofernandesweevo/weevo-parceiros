-- Desfaz a 0035: tira o dia e a hora da reunião dos cards (o que foi preenchido se perde).
alter table public.collab_parceiros drop column if exists reuniao_hora;
alter table public.collab_parceiros drop column if exists reuniao_data;
notify pgrst, 'reload schema';
