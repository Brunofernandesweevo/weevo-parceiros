-- 0030: CRM novo do Workshop em Collab. Checklist editável em cada card: adicionar, editar e remover itens.
-- checklist_itens guarda, só para as etapas que a pessoa mudou, a lista de itens daquele card:
-- { "<coluna>:<etapa do POP>": [ { "id": "...", "texto": "...", "dono": "..." } ] }.
-- Etapa que não aparece aqui usa o checklist padrão do POP. O que já foi marcado continua em "checklist".

alter table public.collab_parceiros
  add column checklist_itens jsonb not null default '{}';
