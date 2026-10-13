-- Sincronização automática a cada 5 minutos com o weevoedu.com. Pedido do Bruno em 07/10/2026.
-- O plano gratuito da Vercel só roda rotina uma vez por dia; o agendador do Supabase (pg_cron) chama
-- GET <crm_url>/api/cron/sincronizar com o CRON_SECRET. Só acrescenta: não altera nem apaga nada que já existe.
--
-- ANTES de rodar este arquivo, guarde no cofre do Supabase (troque os textos entre aspas, uma vez só):
--   select vault.create_secret('https://weevo-parceiro-atualizado.vercel.app', 'crm_url');
--   select vault.create_secret('<o mesmo CRON_SECRET cadastrado na Vercel>', 'cron_secret');
-- Para trocar depois: select vault.update_secret((select id from vault.secrets where name = 'crm_url'), 'https://novo-endereco');

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Recriar sem duplicar, se o arquivo for rodado de novo.
select cron.unschedule(jobid) from cron.job where jobname = 'weevo-sincronizar';

select cron.schedule('weevo-sincronizar', '*/5 * * * *', $$
  select net.http_get(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'crm_url') || '/api/cron/sincronizar',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    timeout_milliseconds := 60000
  );
$$);
