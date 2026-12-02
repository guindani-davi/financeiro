-- Correções da auditoria de segurança (run-1): leitores que revelavam a parte privada (mesada)
-- de compras de outro dono, a troca para privada com rateios e a reserva atômica do login.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000126a01', 'Ana', 'ana-126@example.com', 'x', now(), now()),
  ('019a0000-0000-7000-8000-000000126a02', 'Bia', 'bia-126@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000126d01', '019a0000-0000-7000-8000-000000126a01',
   '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta Ana 126', '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000126a01', now(), '019a0000-0000-7000-8000-000000126a01'),
  ('019a0000-0000-7000-8000-000000126d02', '019a0000-0000-7000-8000-000000126a02',
   '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta Bia 126', '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000126a02', now(), '019a0000-0000-7000-8000-000000126a02');

insert into public.people (id, name, created_at, created_by, updated_at, updated_by) values
  ('019a0000-0000-7000-8000-000000126b01', 'Pai 126', now(),
   '019a0000-0000-7000-8000-000000126a01', now(), '019a0000-0000-7000-8000-000000126a01');

-- Duas subcategorias públicas só deste teste, para a troca de privacidade.
insert into public.subcategories (id, category_id, name, created_at, updated_at)
select v.id, (select category_id from public.subcategories where name = 'Mercado' limit 1),
       v.name, now(), now()
  from (values ('019a0000-0000-7000-8000-000000126c01'::uuid, 'Teste 126 com rateio'),
               ('019a0000-0000-7000-8000-000000126c02'::uuid, 'Teste 126 sem rateio')) v(id, name);

create function pg_temp.sub(p_name text) returns uuid language sql as $f$
  select id from public.subcategories where name = p_name limit 1
$f$;

-- Despesa da Ana na conta dela com os itens dados: [[subcategoria, valor, parte do pai]].
create function pg_temp.expense(p_id uuid, p_date date, p_items jsonb) returns void
language plpgsql as $f$
begin
  perform public.create_transaction_with_items(
    jsonb_build_object(
      'id', p_id, 'account_id', '019a0000-0000-7000-8000-000000126d01',
      'transaction_date', p_date, 'reference_month', date_trunc('month', p_date)::date,
      'amount_cents', -(select sum((x ->> 1)::bigint) from jsonb_array_elements(p_items) x),
      'type', 'expense', 'description', 'Compra 126',
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000126a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000126a01'),
    (select jsonb_agg(jsonb_build_object(
       'id', gen_random_uuid(), 'transaction_id', p_id,
       'subcategory_id', pg_temp.sub(x ->> 0), 'amount_cents', (x ->> 1)::bigint,
       'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000126a01',
       'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000126a01',
       'shares', case when coalesce((x ->> 2)::bigint, 0) = 0 then '[]'::jsonb
                 else jsonb_build_array(jsonb_build_object(
                   'id', gen_random_uuid(), 'person_id', '019a0000-0000-7000-8000-000000126b01',
                   'expected_amount_cents', (x ->> 2)::bigint,
                   'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000126a01',
                   'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000126a01'))
                 end))
       from jsonb_array_elements(p_items) x));
  set constraints all immediate;
  set constraints all deferred;
end;
$f$;
grant execute on function pg_temp.sub(text) to service_role;
grant execute on function pg_temp.expense(uuid, date, jsonb) to service_role;

set local role service_role;

-- 1. find_refund_purchases: compra mista da Ana (2.000 Mercado + 50.000 Mesada) vista pela Bia.
select pg_temp.expense('019a0000-0000-7000-8000-000000126e01', '2031-03-10',
  '[["Mercado", 2000], ["Mesada básica", 50000]]');

insert into public.transactions
  (id, account_id, transaction_date, reference_month, amount_cents, type,
   description, created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000126e02', '019a0000-0000-7000-8000-000000126d02',
        '2031-03-20', '2031-03-01', 1000, 'refund', 'Reembolso 126',
        now(), '019a0000-0000-7000-8000-000000126a02', now(), '019a0000-0000-7000-8000-000000126a02');

select is(
  (select transaction_amount_cents from public.find_refund_purchases(
     '019a0000-0000-7000-8000-000000126a02', '019a0000-0000-7000-8000-000000126e02')
    where transaction_id = '019a0000-0000-7000-8000-000000126e01'),
  2000::bigint,
  'compra mista de outro dono: total = só os itens visíveis'
);

select is(
  (select transaction_amount_cents from public.find_refund_purchases(
     '019a0000-0000-7000-8000-000000126a01', '019a0000-0000-7000-8000-000000126e02')
    where transaction_id = '019a0000-0000-7000-8000-000000126e01'),
  52000::bigint,
  'a dona vê o total da própria compra'
);

-- 2. Compromisso estimado: a média não inclui a parte privada da transação paga.
insert into public.commitments
  (id, name, kind, subcategory_id, due_day, amount_type, start_month,
   created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000126f01', 'Luz 126', 'expense', pg_temp.sub('Luz'), 10,
        'estimated', '2031-01-01',
        now(), '019a0000-0000-7000-8000-000000126a01', now(), '019a0000-0000-7000-8000-000000126a01');

select public.ensure_commitment_occurrences('2031-01-01', '2031-01-01',
  jsonb_build_object('at', now(), 'by', null));

select pg_temp.expense('019a0000-0000-7000-8000-000000126e03', '2031-01-09',
  '[["Luz", 6000], ["Mesada básica", 4000]]');

update public.commitment_occurrences
   set status = 'settled', transaction_id = '019a0000-0000-7000-8000-000000126e03'
 where commitment_id = '019a0000-0000-7000-8000-000000126f01' and reference_month = '2031-01-01';
set constraints all immediate;
set constraints all deferred;

select public.ensure_commitment_occurrences('2031-02-01', '2031-02-01',
  jsonb_build_object('at', now(), 'by', null));

select is(
  (select expected_amount_cents from public.commitment_occurrences
    where commitment_id = '019a0000-0000-7000-8000-000000126f01' and reference_month = '2031-02-01'),
  6000::bigint,
  'estimado: média sem os itens privados'
);

-- Transação sem item privado: mesmo valor de antes (média do total).
select pg_temp.expense('019a0000-0000-7000-8000-000000126e04', '2031-02-09', '[["Luz", 8000]]');
update public.commitment_occurrences
   set status = 'settled', transaction_id = '019a0000-0000-7000-8000-000000126e04'
 where commitment_id = '019a0000-0000-7000-8000-000000126f01' and reference_month = '2031-02-01';
set constraints all immediate;
set constraints all deferred;
select public.ensure_commitment_occurrences('2031-03-01', '2031-03-01',
  jsonb_build_object('at', now(), 'by', null));

select is(
  (select expected_amount_cents from public.commitment_occurrences
    where commitment_id = '019a0000-0000-7000-8000-000000126f01' and reference_month = '2031-03-01'),
  7000::bigint,
  'estimado: (6.000 + 8.000) / 2'
);

-- 3. Tornar privada uma subcategoria com rateio é recusado; sem rateio continua permitido.
select pg_temp.expense('019a0000-0000-7000-8000-000000126e05', '2031-03-11',
  '[["Teste 126 com rateio", 3000, 1500]]');
select pg_temp.expense('019a0000-0000-7000-8000-000000126e06', '2031-03-11',
  '[["Teste 126 sem rateio", 3000]]');

select throws_ok(
  $$ update public.subcategories set is_private = true
      where id = '019a0000-0000-7000-8000-000000126c01' $$,
  'P0001', 'SUBCATEGORY_HAS_SHARES',
  'subcategoria com rateio não vira privada'
);

select lives_ok(
  $$ update public.subcategories set is_private = true
      where id = '019a0000-0000-7000-8000-000000126c02' $$,
  'subcategoria sem rateio vira privada'
);

-- 4. Reserva atômica do login: 5 por e-mail, contando as em andamento; sucesso zera o e-mail.
create function pg_temp.reserve(p_email text, p_ip text) returns boolean language sql as $f$
  select public.reserve_login_attempt(gen_random_uuid(), p_email, p_ip::inet, clock_timestamp(),
                                      now() - interval '15 minutes', 5, 20)
$f$;
grant execute on function pg_temp.reserve(text, text) to service_role;

select is(
  (select count(*)::int from generate_series(1, 5) g
    where pg_temp.reserve('alvo-126@example.com', '10.126.0.1')),
  5,
  'cinco reservas pendentes do mesmo e-mail são aceitas'
);

select is(
  pg_temp.reserve('alvo-126@example.com', '10.126.0.2'),
  false,
  'a sexta é recusada: as pendentes contam como falha'
);

select is(
  (select count(*)::int from public.login_attempts where email = 'alvo-126@example.com'),
  5,
  'a recusa não grava linha'
);

select lives_ok(
  $$ select public.complete_login_attempt(id, true, '019a0000-0000-7000-8000-000000126a01')
       from public.login_attempts where email = 'alvo-126@example.com'
      order by attempted_at desc limit 1 $$,
  'completa uma tentativa como sucesso'
);

select is(
  pg_temp.reserve('alvo-126@example.com', '10.126.0.3'),
  true,
  'depois do sucesso, o e-mail volta a aceitar'
);

select is(
  (select count(*)::int from generate_series(1, 25) g
    where pg_temp.reserve('ip-' || g || '-126@example.com', '10.126.9.9')),
  20,
  'no máximo 20 por IP'
);

select is(
  (select count(*)::int from public.login_attempts
    where email = 'alvo-126@example.com' and succeeded),
  1,
  'só a tentativa completada como sucesso tem succeeded = true'
);

select * from finish();
rollback;
