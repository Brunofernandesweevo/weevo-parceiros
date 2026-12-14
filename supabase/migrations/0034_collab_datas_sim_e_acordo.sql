-- 0034: CRM novo do Workshop em Collab. Duas datas que o Gantt precisa e o site não guardava (pedido do Márcio, 14/12/2026):
--   sim_em:    dia em que o parceiro disse sim à reunião de fechamento (abre o prazo de 7 dias para fechar a data).
--   acordo_em: dia em que o acordo foi fechado (abre o prazo de 2 dias úteis do kit).
-- O sistema preenche sozinho quando o card entra na coluna (Reunião de fechamento ou Acordo fechado) e a data está vazia.
-- Dá para corrigir à mão no card. Cards antigos ficam vazios ("sem registro") até alguém preencher: nada é inventado.
-- Card que chega pela planilha não ganha data automática (a data seria a do envio da planilha, não a real).
-- Só acrescenta: não altera nem apaga dados. Para desfazer: supabase/reverter/0034_collab_datas_sim_e_acordo.sql

alter table public.collab_parceiros add column sim_em date;
alter table public.collab_parceiros add column acordo_em date;

-- Mesma função da 0026, com o preenchimento das duas datas no fim.
create or replace function public._collab_antes() returns trigger
language plpgsql set search_path = '' as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  entrou boolean := (tg_op = 'UPDATE' and new.etapa is distinct from old.etapa) or (tg_op = 'INSERT' and new.origem <> 'planilha');
begin
  new.atualizado_em := now();
  new.atualizado_por := coalesce(nullif(auth.jwt() ->> 'email', ''), new.atualizado_por, '');
  if tg_op = 'UPDATE' and new.etapa is distinct from old.etapa then
    new.etapa_desde := now();
  end if;
  if entrou and new.etapa = 'reuniao' and new.sim_em is null then
    new.sim_em := hoje;
  end if;
  if entrou and new.etapa = 'acordo' and new.acordo_em is null then
    new.acordo_em := hoje;
  end if;
  return new;
end $$;

revoke execute on function public._collab_antes() from public, anon, authenticated;
