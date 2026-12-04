-- 0032: CRM novo do Workshop em Collab. Parceiros padrão divididos em internos e externos.
-- padrao_tipo vazio = ainda não classificado (aparece em "Sem tipo" na aba Parceiros padrão).
-- Fica guardado mesmo se o parceiro deixar de ser padrão, para os gráficos dos meses antigos.

alter table public.collab_parceiros add column padrao_tipo text
  check (padrao_tipo in ('interno', 'externo'));
