-- Backfill da migração 0017: cria o anfitrião (e os cupons) de quem JÁ estava em etapa de anfitrião antes da regra.
-- Rodar só depois das migrações 0017 e 0018. Pedido do Bruno em 16/10/2026 (caso: Ricardo Sousa).
-- Não muda etapa de ninguém, não mexe em quem já tem cadastro e não apaga nada. Pode rodar mais de uma vez.
--
-- PARTE 1 — SIMULAÇÃO (só lê). Mostra quem seria criado, com o nome no código e os cupons previstos.

select c.id, c.nome, c.status, c.ponto_contato, c.tipo,
       case when c.tipo = 'Cliente' then 'cliente' else 'parceiro' end as programa,
       public._base_codigo_livre(c.nome) as nome_no_codigo,
       'Convidados_' || public._base_codigo_livre(c.nome) || '_01 ... _' ||
         lpad((case when c.tipo = 'Cliente' then cfg.presentes_cliente else cfg.cortesias_parceiro end)::text, 2, '0') as cupons_previstos
  from public.contatos c
  cross join public.config_programa cfg
 where cfg.id = 1
   and c.removido_em is null
   and c.status in ('Anfitrião ativo', 'Já indicou pessoas', 'Indicado comprou a imersão')
   and not exists (select 1 from public.anfitrioes a where a.contato_id = c.id)
 order by c.nome;

-- PARTE 2 — APLICAR (só depois do ok do Bruno). Tire os dois traços do começo das 4 linhas abaixo e rode.
-- select c.id, c.nome, (public._garantir_anfitriao(c.id)).base_codigo as nome_no_codigo
--   from public.contatos c
--  where c.removido_em is null and c.status in ('Anfitrião ativo', 'Já indicou pessoas', 'Indicado comprou a imersão')
--    and not exists (select 1 from public.anfitrioes a where a.contato_id = c.id);

-- PARA DESFAZER (sem apagar): deixa inativos os anfitriões criados, pelos ids que a simulação mostrou.
-- Os cupons ficam guardados; os que já foram para o site continuam lá até o fim do mês.
-- update public.anfitrioes set situacao = 'inativo'
--  where motivo_parceria like 'Cadastro automático:%' and contato_id in ('ricardo-sousa-4707');
