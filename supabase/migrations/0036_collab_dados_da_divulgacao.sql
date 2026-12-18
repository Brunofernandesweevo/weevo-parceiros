-- 0036: CRM novo do Workshop em Collab. O card passa a guardar o que as imagens de divulgação precisam
-- (pedido do Márcio, 18/12/2026):
--   artigo:      "A" ou "O" (a Weevo em parceria com A Empresa / O Escritório). Vazio = ainda não preenchido.
--   logo_url:    endereço público do logo do parceiro, enviado para a pasta "logos-parceiros".
--   instagram:   @ do perfil da empresa, sem link.
--   site:        endereço do site oficial.
--   hora_inicio e hora_fim: substituem o campo único de hora. A hora de hoje (hora_collab) é copiada para hora_inicio.
-- Só acrescenta: hora_collab continua no banco, com o valor de sempre. Nada é apagado.
-- Para desfazer: supabase/reverter/0036_collab_dados_da_divulgacao.sql

alter table public.collab_parceiros add column if not exists artigo text not null default '' check (artigo in ('', 'A', 'O'));
alter table public.collab_parceiros add column if not exists logo_url text not null default '';
alter table public.collab_parceiros add column if not exists instagram text not null default '';
alter table public.collab_parceiros add column if not exists site text not null default '';
alter table public.collab_parceiros add column if not exists hora_inicio text not null default '';
alter table public.collab_parceiros add column if not exists hora_fim text not null default '';

-- Copia a hora atual para a hora de início (só onde a de início ainda está vazia: rodar de novo não estraga nada).
update public.collab_parceiros set hora_inicio = hora_collab where hora_inicio = '' and hora_collab <> '';

-- Pasta pública dos logos: qualquer pessoa com o endereço vê a imagem (ela vai nas peças de divulgação).
-- Enviar, trocar e apagar: só o time de operação, como o resto do CRM novo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos-parceiros', 'logos-parceiros', true, 5242880, array['image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy "operacao envia logos" on storage.objects for insert to authenticated
  with check (bucket_id = 'logos-parceiros' and (select public.eh_operacao()));
create policy "operacao troca logos" on storage.objects for update to authenticated
  using (bucket_id = 'logos-parceiros' and (select public.eh_operacao()));
create policy "operacao apaga logos" on storage.objects for delete to authenticated
  using (bucket_id = 'logos-parceiros' and (select public.eh_operacao()));

notify pgrst, 'reload schema';
