-- Mensagem de parceria para quem esteve no workshop e tem perfil de parceiro. Pedido do Bruno em 14/10/2026.
--
-- 1) Textos do convite para o Programa de Parceiros (áudio longo, áudio curto, texto que vai junto e 2 lembretes),
--    editáveis no CRM por Admin e Operação. {primeiro_nome}, {gancho} e {momento} são trocados pelo que a pesquisa
--    da rotina pós-workshop achou de cada pessoa; trecho entre [[ ]] some quando o que está dentro ficou vazio.
-- 2) Registro do envio de cada mensagem (evento no histórico), para o card avisar quando mandar os lembretes.
-- Só acrescenta: não altera nem apaga dados que já existem.

create table public.mensagens_parceria (
  chave text primary key check (chave in ('audio_longo', 'audio_curto', 'texto', 'lembrete1', 'lembrete2')),
  texto text not null,
  atualizado_em timestamptz not null default now(),
  atualizado_por text
);
alter table public.mensagens_parceria enable row level security;
create policy "time le" on public.mensagens_parceria for select to authenticated using ((select public.eh_autorizado()));
revoke all on public.mensagens_parceria from anon;
revoke insert, update, delete on public.mensagens_parceria from authenticated;

insert into public.mensagens_parceria (chave, texto) values
('audio_longo', 'Oi, {primeiro_nome}, tudo bem? Aqui é o Bruno, da Weevo. Antes de tudo, obrigado por ter vindo no workshop, foi muito bom ter você lá.

Te mandei esse áudio porque fiquei com a sensação de que você tem muito o perfil de um projeto que a gente tem aqui, o nosso Programa de Parceiros. {gancho}[[ Principalmente quando {momento}.]]

Funciona assim: o workshop que você fez custa R$ 797. Como parceiro, você pode convidar 3 clientes seus para participar, como um presente seu, sem custo para eles. Quem faz o convite é você, em seu nome. Você chega para o seu cliente com um presente de quase 800 reais, e isso fortalece muito a relação de vocês, porque o cliente sente que você lembrou dele.

E se algum desses clientes decidir fazer a nossa imersão depois, você recebe 10% do valor que ele pagar. A imersão custa R$ 3.997, então são cerca de 400 reais por cliente que fechar. Você não precisa vender nada: você faz o convite, e a gente cuida do resto.

E tem uma outra opção: basta um convidado seu fazer a imersão para você poder escolher, no lugar dos 10% desse cliente, 20% de desconto na sua própria imersão, o que dá cerca de 800 reais. Aí a escolha é sua.

Então, resumindo: você presenteia seus clientes, fortalece a relação com eles e ainda é recompensado se algum deles fizer a imersão, em dinheiro ou com desconto na sua própria imersão. Se fizer sentido para você, me responde aqui que eu te explico o próximo passo. É bem simples. Um abraço!'),
('audio_curto', 'Oi, {primeiro_nome}, tudo bem? Aqui é o Bruno, da Weevo. Obrigado por ter vindo no workshop!

Te chamei porque achei que você tem tudo a ver com o nosso Programa de Parceiros. {gancho}

Funciona assim: o workshop custa R$ 797, e como parceiro você pode convidar 3 clientes seus, sem custo para eles. É um presente que você dá, em seu nome.

E se algum deles fizer a nossa imersão depois, você recebe 10% do valor, cerca de 400 reais por cliente, sem precisar vender nada. Ou, se preferir, no lugar dos 10% desse cliente, você fica com 20% de desconto na sua própria imersão, cerca de 800 reais. Basta um convidado comprar.

Se fizer sentido, me responde aqui que eu te explico o próximo passo. Abraço!'),
('texto', 'Oi, {primeiro_nome}! Te mandei um áudio rapidinho sobre uma ideia que tive depois do workshop. Acho que tem tudo a ver com você.'),
('lembrete1', 'Oi, {primeiro_nome}! Conseguiu ouvir o áudio que te mandei? Sei que a rotina é corrida. Se preferir, posso te explicar em 5 minutinhos por ligação. Qual horário fica melhor para você?'),
('lembrete2', 'Oi, {primeiro_nome}! Não quero te encher de mensagens, então essa é a última sobre o assunto. Só lembrando: você pode presentear 3 clientes seus com o workshop (R$ 797 cada) e recebe 10% do valor de cada imersão que um deles fizer, ou, se preferir, 20% de desconto na sua própria imersão a partir do primeiro que comprar. Se um dia fizer sentido, é só me chamar aqui. Abraço!');

-- Edita um dos textos. Admin e Operação.
create or replace function public.salvar_mensagem_parceria(p_chave text, p_texto text) returns public.mensagens_parceria
language plpgsql security definer set search_path = '' as $$
declare v public.mensagens_parceria;
begin
  perform public._exigir_operacao();
  if coalesce(trim(p_texto), '') = '' then raise exception 'texto_vazio'; end if;
  update public.mensagens_parceria set texto = p_texto, atualizado_em = now(), atualizado_por = public.email_atual()
   where chave = p_chave returning * into v;
  if not found then raise exception 'chave_invalida'; end if;
  perform public._evento(null, 'mensagem_parceria', p_chave, left(p_texto, 200));
  return v;
end $$;

-- Marca no histórico que a mensagem foi enviada ao contato.
create or replace function public.registrar_parceria(p_id text, p_tipo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._exigir_carteira(p_id);
  if p_tipo not in ('parceria_audio', 'parceria_lembrete1', 'parceria_lembrete2') then raise exception 'acao_invalida'; end if;
  if not exists (select 1 from public.contatos where id = p_id and removido_em is null) then raise exception 'contato_nao_encontrado'; end if;
  perform public._evento(p_id, p_tipo, null, null);
end $$;

revoke execute on function public.salvar_mensagem_parceria(text, text), public.registrar_parceria(text, text) from public, anon;
grant execute on function public.salvar_mensagem_parceria(text, text), public.registrar_parceria(text, text) to authenticated;
