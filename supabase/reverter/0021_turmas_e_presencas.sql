-- Desfaz a migração 0021 (turmas e presenças). Perde as presenças registradas, o WhatsApp do questionário,
-- o telefone dos pontos de contato e os campos novos das turmas (as turmas em si ficam).

drop table if exists public.presencas;
drop trigger if exists horario on public.edicoes;
drop function if exists public._edicao_horario();
drop function if exists public._hora_texto(time);
alter table public.edicoes drop column if exists inicio, drop column if exists modalidade, drop column if exists status;
update public.edicoes set capacidade = 40 where capacidade is null;
alter table public.edicoes alter column capacidade set not null, alter column capacidade set default 40;
alter table public.usos_cupom drop column if exists whatsapp_questionario;
alter table public.responsaveis drop column if exists telefone;
