-- 0027: CRM novo do Workshop em Collab ganha a etapa "Pediu para colocar para depois" ('depois').
-- Fica fora da sequência do POP, como "Não seguiu": o parceiro não disse não, só pediu para falar mais tarde.
-- A planilha nunca tira o parceiro dessa etapa (regra em src/lib/collab.ts).

alter table public.collab_parceiros drop constraint if exists collab_parceiros_etapa_check;
alter table public.collab_parceiros add constraint collab_parceiros_etapa_check check (etapa in
  ('a_abordar', 'abordado', 'reuniao', 'acordo', 'kit', 'presenca', 'workshop', 'pos', 'concluido', 'depois', 'descartado'));
