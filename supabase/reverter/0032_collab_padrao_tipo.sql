-- Desfaz a 0032: some a divisão dos parceiros padrão em internos e externos.
alter table public.collab_parceiros drop column if exists padrao_tipo;
