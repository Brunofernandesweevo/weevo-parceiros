-- Desfaz a 0033: some a lista de cupons do parceiro no CRM novo.
alter table public.collab_parceiros drop column if exists cupons;
