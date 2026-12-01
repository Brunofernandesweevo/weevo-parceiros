-- Desfaz a 0030: os cards voltam a usar só o checklist padrão do POP (itens criados ou editados se perdem).
alter table public.collab_parceiros drop column if exists checklist_itens;
