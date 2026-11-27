-- 0029: CRM novo do Workshop em Collab. "Repetir" num card concluído cria um card novo da mesma pessoa,
-- para a próxima collab. rodada = 1 na primeira collab, 2 na repetição, e assim por diante;
-- repete_de aponta para o card da collab anterior. O card novo não tem chave_planilha: a planilha não mexe nele.

alter table public.collab_parceiros
  add column rodada int not null default 1 check (rodada >= 1),
  add column repete_de uuid references public.collab_parceiros(id) on delete set null;

create index collab_parceiros_repete_de on public.collab_parceiros (repete_de);
