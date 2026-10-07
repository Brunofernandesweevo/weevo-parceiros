-- Quem usou cada cupom no weevoedu.com (landing page). Pedido do Bruno em 06/10/2026.
-- Chega de dois jeitos: importação do CSV de leads do admin/dash e o aviso automático da landing page
-- (POST /api/integracao/lp). Só acrescenta: não altera nem apaga nada que já existe.

create table public.usos_cupom (
  id bigint generated always as identity primary key,
  -- Uma linha por pessoa por código: lower(codigo) | e-mail (ou 8 últimos dígitos do WhatsApp).
  chave text not null unique,
  codigo text not null,
  nome text not null default '',
  email text not null default '',
  whatsapp text not null default '',
  empresa text not null default '',
  situacao text not null default '',
  valor_pago numeric,
  turma text not null default '',
  usado_em timestamptz,
  origem text not null default 'importacao' check (origem in ('importacao', 'landing_page')),
  registrado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index usos_cupom_codigo on public.usos_cupom (lower(codigo));

alter table public.usos_cupom enable row level security;
-- Admin e Operação veem tudo; cada pessoa vê os usos dos cupons da própria carteira e das cortesias que criou.
create policy "carteira le" on public.usos_cupom for select to authenticated
  using ((select public.eh_autorizado()) and (
    (select public.ve_tudo())
    or exists (select 1 from public.contatos c where lower(c.cupom) = lower(codigo) and c.ponto_contato = (select public.meu_responsavel()))
    or exists (select 1 from public.cupons_avulsos a where lower(a.codigo) = lower(codigo) and a.criado_por = (select auth.uid()))
  ));
-- Gravação só pelo servidor (chave secreta), depois de conferir quem pede.
revoke all on public.usos_cupom from anon;
revoke insert, update, delete on public.usos_cupom from authenticated;
