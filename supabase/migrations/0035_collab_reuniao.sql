-- 0035: CRM novo do Workshop em Collab. Dia e hora da reunião de fechamento (pedido do Márcio, 15/12/2026).
-- Com os dois preenchidos no card, a reunião entra sozinha no topo da aba Rotina, no horário marcado.
-- Só acrescenta: não altera nem apaga dados. Para desfazer: supabase/reverter/0035_collab_reuniao.sql

alter table public.collab_parceiros add column if not exists reuniao_data date;
alter table public.collab_parceiros add column if not exists reuniao_hora text not null default '';

-- Faz o site enxergar os campos novos na hora.
notify pgrst, 'reload schema';
