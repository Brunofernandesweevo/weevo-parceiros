-- Desfaz a migração 0022. Os códigos ligados a ponto de contato voltam para pendente em Anfitriões não identificados.

delete from public.codigos_externos where situacao = 'ponto';
drop function if exists public.ligar_codigo_ponto(text, text, text);
alter table public.codigos_externos drop constraint if exists codigos_externos_check;
alter table public.codigos_externos drop constraint if exists codigos_externos_situacao_check;
alter table public.codigos_externos drop column if exists ponto_contato;
alter table public.codigos_externos add constraint codigos_externos_situacao_check check (situacao in ('anfitriao', 'ignorado'));
alter table public.codigos_externos add constraint codigos_externos_check check ((situacao = 'anfitriao') = (anfitriao_id is not null));
