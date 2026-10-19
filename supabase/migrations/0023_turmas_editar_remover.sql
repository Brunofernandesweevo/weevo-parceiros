-- Turmas: corrige "Seu usuário não tem permissão" ao criar ou mudar o horário e permite remover turma. Pedido do Bruno em 19/10/2026.
--
-- 1) O gatilho que escreve o texto do horário ("9h") chamava _hora_texto, que só o dono do banco pode usar.
--    Pelo CRM, qualquer gravação com início dava "permission denied". Agora o gatilho roda como dono do banco.
-- 2) Admin e Operação podem remover turma. As marcas de Lista D-2 / Relatório D+1 da turma saem junto.
--    Turma com convidados continua sem poder ser removida (o banco recusa; o CRM avisa antes).
-- Para desfazer: supabase/reverter/0023_turmas_editar_remover.sql

alter function public._edicao_horario() security definer;

alter table public.edicao_anfitriao drop constraint edicao_anfitriao_edicao_id_fkey;
alter table public.edicao_anfitriao add constraint edicao_anfitriao_edicao_id_fkey
  foreign key (edicao_id) references public.edicoes(id) on delete cascade;

create policy "operacao apaga" on public.edicoes for delete to authenticated using ((select public.eh_operacao()));
