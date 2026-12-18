-- Desfaz a 0036: tira os campos de divulgação do card (o que foi preenchido neles se perde; hora_collab fica intacta).
-- A pasta "logos-parceiros" e os arquivos dela ficam: apague pelo painel do Supabase se quiser.
drop policy if exists "operacao envia logos" on storage.objects;
drop policy if exists "operacao troca logos" on storage.objects;
drop policy if exists "operacao apaga logos" on storage.objects;
alter table public.collab_parceiros drop column if exists hora_fim;
alter table public.collab_parceiros drop column if exists hora_inicio;
alter table public.collab_parceiros drop column if exists site;
alter table public.collab_parceiros drop column if exists instagram;
alter table public.collab_parceiros drop column if exists logo_url;
alter table public.collab_parceiros drop column if exists artigo;
notify pgrst, 'reload schema';
