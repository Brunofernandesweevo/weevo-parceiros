-- 0033: CRM novo do Workshop em Collab. Cupons que representam o parceiro (pode ser mais de um).
-- Servem para achar quem usou cada cupom e quando (tabela usos_cupom) na hora de preencher o controle do mês
-- dos parceiros padrão. Só acrescenta: não altera nem apaga dados.

alter table public.collab_parceiros add column cupons text[] not null default '{}';
