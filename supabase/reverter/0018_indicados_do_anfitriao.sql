-- Desfaz a migração 0018 (indicados do anfitrião). Não apaga dados: os convidados e os contatos criados continuam.
-- A coluna convidados.contato_id fica (sem uso) para não perder quem foi ligado a quem. Para ver os ligados no Funil:
--   select anfitriao_id, contato_id, nome, etapa from public.convidados where contato_id is not null order by anfitriao_id;

drop trigger if exists atualiza_convidados on public.contatos;
drop trigger if exists liga_contato on public.convidados;
drop function if exists public._contato_atualiza_convidados();
drop function if exists public._convidado_liga_contato();
drop function if exists public.ligar_indicados(text, text[]);
drop function if exists public.indicar_novo(text, text, text);
drop function if exists public.tirar_indicado(uuid);
drop function if exists public._ligar_indicado(text, text);
drop function if exists public._anfitriao_para_indicar(text);
drop function if exists public._ordem_etapa_convidado(text);
drop function if exists public._etapa_convidado_do_contato(text);
