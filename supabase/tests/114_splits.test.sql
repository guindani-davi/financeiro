-- Rateio: partes de pessoas nos itens de despesa e a parte do casal nos totais.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000114a01', 'Ana', 'ana-114@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000114d01', '019a0000-0000-7000-8000-000000114a01',
        '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta Ana 114', '2031-01-01',
        now(), '019a0000-0000-7000-8000-000000114a01', now(), '019a0000-0000-7000-8000-000000114a01');

insert into public.people (id, name, created_at, created_by, updated_at, updated_by) values
  ('019a0000-0000-7000-8000-000000114b01', 'Pai 114', now(), '019a0000-0000-7000-8000-000000114a01',
   now(), '019a0000-0000-7000-8000-000000114a01'),
  ('019a0000-0000-7000-8000-000000114b02', 'Mãe 114', now(), '019a0000-0000-7000-8000-000000114a01',
   now(), '019a0000-0000-7000-8000-000000114a01');

-- Transação de um item, com as partes dadas; checagem adiada forçada na hora.
create function pg_temp.tx(p_id uuid, p_type text, p_sub text, p_amount bigint, p_shares jsonb)
returns void language plpgsql as $f$
declare
  v_item uuid := gen_random_uuid();
begin
  perform public.create_transaction_with_items(
    jsonb_build_object(
      'id', p_id, 'account_id', '019a0000-0000-7000-8000-000000114d01', 'transaction_date', '2031-03-10',
      'reference_month', '2031-03-01',
      'amount_cents', case when p_type = 'expense' then -p_amount else p_amount end, 'type', p_type,
      'original_description', 'Teste', 'description', 'Teste',
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000114a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000114a01'),
    jsonb_build_array(jsonb_build_object(
      'id', v_item, 'transaction_id', p_id,
      'subcategory_id', (select s.id from public.subcategories s where s.name = p_sub limit 1),
      'amount_cents', p_amount,
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000114a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000114a01',
      'shares', (select coalesce(jsonb_agg(x || jsonb_build_object('id', gen_random_uuid())), '[]'::jsonb)
                   from jsonb_array_elements(p_shares) x))));
  set constraints all immediate;
  set constraints all deferred;
end;
$f$;
grant execute on function pg_temp.tx(uuid, text, text, bigint, jsonb) to service_role;

set local role service_role;

select lives_ok(
  $$ select pg_temp.tx('019a0000-0000-7000-8000-000000114e01', 'expense', 'Remédios', 90000,
       '[{"person_id": "019a0000-0000-7000-8000-000000114b01", "expected_amount_cents": 30000},
         {"person_id": "019a0000-0000-7000-8000-000000114b02", "expected_amount_cents": 30000}]') $$,
  'despesa dividida com duas pessoas'
);

select is(
  (select count(*)::int from public.split_shares sh
     join public.transaction_items i on i.id = sh.transaction_item_id
    where i.transaction_id = '019a0000-0000-7000-8000-000000114e01'),
  2,
  'as partes ficam gravadas com o item'
);

select throws_ok(
  $$ select pg_temp.tx('019a0000-0000-7000-8000-000000114e02', 'expense', 'Mercado', 10000,
       '[{"person_id": "019a0000-0000-7000-8000-000000114b01", "expected_amount_cents": 10001}]') $$,
  'P0001', 'SPLIT_SHARES_INVALID',
  'as partes não passam do item'
);

select throws_ok(
  $$ select pg_temp.tx('019a0000-0000-7000-8000-000000114e03', 'expense', 'Mesada básica', 10000,
       '[{"person_id": "019a0000-0000-7000-8000-000000114b01", "expected_amount_cents": 5000}]') $$,
  'P0001', 'SPLIT_SHARES_INVALID',
  'item de mesada não tem rateio (G23)'
);

select throws_ok(
  $$ select pg_temp.tx('019a0000-0000-7000-8000-000000114e04', 'income', 'Outros', 10000,
       '[{"person_id": "019a0000-0000-7000-8000-000000114b01", "expected_amount_cents": 5000}]') $$,
  'P0001', 'SPLIT_SHARES_INVALID',
  'receita não tem rateio'
);

-- Um item todo do pai: nada para o casal.
select pg_temp.tx('019a0000-0000-7000-8000-000000114e05', 'expense', 'Ração', 20000,
  '[{"person_id": "019a0000-0000-7000-8000-000000114b01", "expected_amount_cents": 20000}]');

select results_eq(
  $$ select subcategory_name, total_cents from public.get_month_totals('2031-03-01')
      where owner_id = '019a0000-0000-7000-8000-000000114a01' order by subcategory_name $$,
  $$ values ('Remédios', 30000::bigint) $$,
  'totais do mês: só a parte do casal; item todo de outras pessoas não aparece (G22)'
);

-- Reclassificar o item dividido para a mesada é recusado.
select throws_ok(
  $$ update public.transaction_items
        set subcategory_id = (select id from public.subcategories where name = 'Mesada extra' limit 1)
      where transaction_id = '019a0000-0000-7000-8000-000000114e01';
     set constraints all immediate $$,
  'P0001', 'SPLIT_SHARES_INVALID',
  'item dividido não vira mesada'
);

select * from finish();
rollback;
