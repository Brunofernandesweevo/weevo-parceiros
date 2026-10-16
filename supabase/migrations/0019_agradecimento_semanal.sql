-- Agradecimento semanal ao anfitrião (parceiro). Pedido do Bruno em 16/10/2026.
--
-- O agradecimento é feito no máximo uma vez por semana. Guarda o dia do último agradecimento de cada anfitrião:
-- a linha dele fica amarela na aba Parceiros quando tem convidado que foi ao workshop depois desse dia
-- e já passaram 7 dias (a regra fica em src/lib/parceiros.ts, agradecimentoPendente).
-- Só acrescenta: não apaga dados. Para desfazer: supabase/reverter/0019_agradecimento_semanal.sql

alter table public.anfitrioes add column if not exists agradecido_em date;
