-- Transações com itens: regras de integridade (04, 14.4), funções RPC e privacidade da lista (UC-17).
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);


insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000101a01', 'Ana', 'ana-101@example.com', 'x', now(), now()),
  ('019a0000-0000-7000-8000-000000101a02', 'Bia', 'bia-101@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_cents, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000101c01', '019a0000-0000-7000-8000-000000101a01',
   '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta Ana 101', 100000, '2026-11-01',
   now(), '019a0000-0000-7000-8000-000000101a01', now(), '019a0000-0000-7000-8000-000000101a01'),
  ('019a0000-0000-7000-8000-000000101c02', null,
   '019ab000-0000-7000-8000-000000000006', 'checking', 'Conta casal 101', 0, '2026-11-01',
   now(), '019a0000-0000-7000-8000-000000101a01', now(), '019a0000-0000-7000-8000-000000101a01');

-- Monta o JSON de uma transação e dos itens como o back-end faz.
create function pg_temp.tx(p_id text, p_account text, p_type text, p_amount bigint)
returns jsonb language sql as $$
  select jsonb_build_object(
    'id', p_id, 'account_id', p_account, 'transaction_date', '2026-11-10',
    'reference_month', '2026-11-01', 'amount_cents', p_amount, 'type', p_type,
    'original_description', 'Teste', 'description', 'Teste',
    'created_at', '2026-11-10T12:00:00Z', 'created_by', '019a0000-0000-7000-8000-000000101a01',
    'updated_at', '2026-11-10T12:00:00Z', 'updated_by', '019a0000-0000-7000-8000-000000101a01')
$$;

create function pg_temp.item(p_id text, p_tx text, p_subcategory text, p_amount bigint)
returns jsonb language sql as $$
  select jsonb_build_object(
    'id', p_id, 'transaction_id', p_tx,
    'subcategory_id', (select s.id from public.subcategories s where s.name = p_subcategory limit 1),
    'amount_cents', p_amount,
    'created_at', '2026-11-10T12:00:00Z', 'created_by', '019a0000-0000-7000-8000-000000101a01',
    'updated_at', '2026-11-10T12:00:00Z', 'updated_by', '019a0000-0000-7000-8000-000000101a01')
$$;

-- Os triggers de integridade são adiados (rodam no commit, que o teste nunca faz). Os wrappers
-- chamam a função e forçam a checagem logo depois, como o commit faria.
create function pg_temp.create_tx(p_transaction jsonb, p_items jsonb)
returns uuid language plpgsql as $f$
declare created uuid;
begin
  created := public.create_transaction_with_items(p_transaction, p_items);
  set constraints all immediate;
  set constraints all deferred;
  return created;
end;
$f$;

create function pg_temp.update_tx(p_transaction jsonb, p_items jsonb, p_expected timestamptz)
returns boolean language plpgsql as $f$
declare updated boolean;
begin
  updated := public.update_transaction_with_items(p_transaction, p_items, p_expected);
  set constraints all immediate;
  set constraints all deferred;
  return updated;
end;
$f$;

grant execute on function pg_temp.create_tx(jsonb, jsonb) to service_role;
grant execute on function pg_temp.update_tx(jsonb, jsonb, timestamptz) to service_role;
grant execute on function pg_temp.tx(text, text, text, bigint) to service_role;
grant execute on function pg_temp.item(text, text, text, bigint) to service_role;

-- Daqui em diante, com o mesmo papel que a API usa.
set local role service_role;

select lives_ok(
  $$ select pg_temp.create_tx(
       pg_temp.tx('019a0000-0000-7000-8000-000000101e01', '019a0000-0000-7000-8000-000000101c01', 'expense', -15000),
       jsonb_build_array(
         pg_temp.item('019a0000-0000-7000-8000-000000101f01', '019a0000-0000-7000-8000-000000101e01', 'Mercado', 10000),
         pg_temp.item('019a0000-0000-7000-8000-000000101f02', '019a0000-0000-7000-8000-000000101e01', 'Mesada básica', 5000))) $$,
  'cria despesa mista (mercado + mesada) na conta da Ana'
);

select throws_ok(
  $$ select pg_temp.create_tx(
       pg_temp.tx('019a0000-0000-7000-8000-000000101e02', '019a0000-0000-7000-8000-000000101c01', 'expense', -15000),
       jsonb_build_array(pg_temp.item('019a0000-0000-7000-8000-000000101f03', '019a0000-0000-7000-8000-000000101e02', 'Mercado', 10000))) $$,
  'P0001', 'TRANSACTION_ITEMS_SUM_MISMATCH',
  'soma dos itens diferente do valor é recusada'
);

select is(
  (select count(*)::int from public.transactions where id = '019a0000-0000-7000-8000-000000101e02'),
  0,
  'atomicidade: a transação recusada não fica gravada'
);

select throws_ok(
  $$ select pg_temp.create_tx(
       pg_temp.tx('019a0000-0000-7000-8000-000000101e03', '019a0000-0000-7000-8000-000000101c01', 'income', 500),
       '[]'::jsonb) $$,
  'P0001', 'TRANSACTION_ITEMS_SUM_MISMATCH',
  'receita sem itens é recusada'
);

select throws_ok(
  $$ select pg_temp.create_tx(
       pg_temp.tx('019a0000-0000-7000-8000-000000101e04', '019a0000-0000-7000-8000-000000101c01', 'adjustment', -300),
       jsonb_build_array(pg_temp.item('019a0000-0000-7000-8000-000000101f04', '019a0000-0000-7000-8000-000000101e04', 'Mercado', 300))) $$,
  'P0001', 'TRANSACTION_ITEMS_NOT_ALLOWED',
  'ajuste não tem itens'
);

select throws_ok(
  $$ select pg_temp.create_tx(
       pg_temp.tx('019a0000-0000-7000-8000-000000101e05', '019a0000-0000-7000-8000-000000101c01', 'expense', -300),
       jsonb_build_array(pg_temp.item('019a0000-0000-7000-8000-000000101f05', '019a0000-0000-7000-8000-000000101e05', 'Cashback', 300))) $$,
  'P0001', 'SUBCATEGORY_KIND_MISMATCH',
  'despesa não usa subcategoria de receita'
);

select throws_ok(
  $$ select pg_temp.create_tx(
       pg_temp.tx('019a0000-0000-7000-8000-000000101e06', '019a0000-0000-7000-8000-000000101c02', 'expense', -300),
       jsonb_build_array(pg_temp.item('019a0000-0000-7000-8000-000000101f06', '019a0000-0000-7000-8000-000000101e06', 'Mesada extra', 300))) $$,
  'P0001', 'PRIVATE_ITEM_ON_SHARED_ACCOUNT',
  'item de mesada não entra em conta do casal'
);

select throws_ok(
  $$ select pg_temp.create_tx(
       pg_temp.tx('019a0000-0000-7000-8000-000000101e07', '019a0000-0000-7000-8000-000000101c01', 'expense', 300),
       jsonb_build_array(pg_temp.item('019a0000-0000-7000-8000-000000101f07', '019a0000-0000-7000-8000-000000101e07', 'Mercado', 300))) $$,
  '23514', null,
  'despesa com valor positivo viola o sinal por tipo'
);

-- Mais lançamentos para os testes seguintes
select pg_temp.create_tx(
  pg_temp.tx('019a0000-0000-7000-8000-000000101e08', '019a0000-0000-7000-8000-000000101c01', 'expense', -2000),
  jsonb_build_array(pg_temp.item('019a0000-0000-7000-8000-000000101f08', '019a0000-0000-7000-8000-000000101e08', 'Mesada extra', 2000)));
select pg_temp.create_tx(
  pg_temp.tx('019a0000-0000-7000-8000-000000101e09', '019a0000-0000-7000-8000-000000101c01', 'adjustment', 700),
  '[]'::jsonb);

select is(
  pg_temp.update_tx(
    pg_temp.tx('019a0000-0000-7000-8000-000000101e09', '019a0000-0000-7000-8000-000000101c01', 'adjustment', 900),
    '[]'::jsonb,
    '2000-01-01T00:00:00Z'),
  false,
  'edição com updated_at antigo devolve false (conflito) e não altera'
);

select is(
  pg_temp.update_tx(
    pg_temp.tx('019a0000-0000-7000-8000-000000101e01', '019a0000-0000-7000-8000-000000101c01', 'expense', -12000)
      || jsonb_build_object('updated_at', '2026-11-11T12:00:00Z'),
    jsonb_build_array(
      pg_temp.item('019a0000-0000-7000-8000-000000101f11', '019a0000-0000-7000-8000-000000101e01', 'Mercado', 9000),
      pg_temp.item('019a0000-0000-7000-8000-000000101f12', '019a0000-0000-7000-8000-000000101e01', 'Mesada básica', 3000)),
    '2026-11-10T12:00:00Z'),
  true,
  'edição com o updated_at lido troca valor e itens'
);

select results_eq(
  $$ select amount_cents from public.transaction_items
     where transaction_id = '019a0000-0000-7000-8000-000000101e01' order by amount_cents $$,
  $$ values (3000::bigint), (9000::bigint) $$,
  'os itens antigos foram substituídos'
);

select results_eq(
  $$ select balance_cents from public.get_account_balances()
     where account_id = '019a0000-0000-7000-8000-000000101c01' $$,
  $$ values ((100000 - 12000 - 2000 + 700)::bigint) $$,
  'saldo = saldo inicial + transações ativas (inclui a mesada)'
);

-- Privacidade da lista (UC-17)
select results_eq(
  $$ select jsonb_array_elements(public.list_transactions(
       '019a0000-0000-7000-8000-000000101a02',
       '{"accountId": "019a0000-0000-7000-8000-000000101c01"}', 1, 50) -> 'items') ->> 'id'
     order by 1 $$,
  $$ values ('019a0000-0000-7000-8000-000000101e01'), ('019a0000-0000-7000-8000-000000101e09') $$,
  'a Bia vê a mista e o ajuste, mas não a transação só de mesada da Ana'
);

select is(
  (public.list_transactions('019a0000-0000-7000-8000-000000101a02',
     '{"accountId": "019a0000-0000-7000-8000-000000101c01"}', 1, 50) ->> 'total')::int,
  2,
  'o total da paginação também não conta a transação só de mesada'
);

select is(
  (public.list_transactions('019a0000-0000-7000-8000-000000101a01',
     '{"accountId": "019a0000-0000-7000-8000-000000101c01"}', 1, 50) ->> 'total')::int,
  3,
  'a Ana, dona da conta, vê as três'
);

select is(
  (public.list_transactions('019a0000-0000-7000-8000-000000101a02',
     jsonb_build_object('subcategoryId',
       (select id from public.subcategories where name = 'Mesada básica')), 1, 50) ->> 'total')::int,
  0,
  'filtrar pela subcategoria privada não traz nada da Ana para a Bia'
);

select results_eq(
  $$ select jsonb_array_elements(public.list_transactions(
       '019a0000-0000-7000-8000-000000101a01',
       '{"accountId": "019a0000-0000-7000-8000-000000101c01", "page": 1}', 2, 2) -> 'items') ->> 'id' $$,
  $$ values ('019a0000-0000-7000-8000-000000101e01') $$,
  'paginação: a página 2 de tamanho 2 tem a terceira transação'
);

-- Reclassificação: só as contas do dono informado
select is(
  public.reclassify_subcategory_items(
    (select id from public.subcategories where name = 'Mesada extra'),
    (select id from public.subcategories where name = 'Mesada básica'),
    '019a0000-0000-7000-8000-000000101a02', now(), '019a0000-0000-7000-8000-000000101a02'),
  0,
  'a Bia não move itens privados das contas da Ana'
);

-- Tornar privada uma subcategoria usada em conta do casal
reset role;
select pg_temp.create_tx(
  pg_temp.tx('019a0000-0000-7000-8000-000000101e10', '019a0000-0000-7000-8000-000000101c02', 'expense', -100),
  jsonb_build_array(pg_temp.item('019a0000-0000-7000-8000-000000101f10', '019a0000-0000-7000-8000-000000101e10', 'Gás', 100)));
select throws_ok(
  $$ update public.subcategories set is_private = true where name = 'Gás' $$,
  'P0001', 'SUBCATEGORY_USED_ON_SHARED_ACCOUNT',
  'subcategoria usada em conta do casal não vira privada'
);

select * from finish();
rollback;
