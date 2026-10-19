-- Desfaz a migração 0023.
drop policy if exists "operacao apaga" on public.edicoes;
alter table public.edicao_anfitriao drop constraint edicao_anfitriao_edicao_id_fkey;
alter table public.edicao_anfitriao add constraint edicao_anfitriao_edicao_id_fkey
  foreign key (edicao_id) references public.edicoes(id);
alter function public._edicao_horario() security invoker;
