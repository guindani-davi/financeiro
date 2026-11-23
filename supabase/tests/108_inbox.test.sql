-- Caixa de entrada: filtro por revisão, "A classificar" no painel e salvar = revisar.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000108a01', 'Ana', 'ana-108@example.com', 'x', now(), now());

insert into public.open_finance_connections
  (id, user_id, provider, external_item_id, institution_id, webhook_token,
   created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000108c01', '019a0000-0000-7000-8000-000000108a01', 'pluggy',
        'item-108', '019ab000-0000-7000-8000-000000000001', repeat('t', 43),
        now(), '019a0000-0000-7000-8000-000000108a01', now(), '019a0000-0000-7000-8000-000000108a01');

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_date,
   source, connection_id, external_id, created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000108d01', '019a0000-0000-7000-8000-000000108a01',
        '019ab000-0000-7000-8000-000000000001', 'checking', 'Nubank Ana 108', '2026-01-01',
        'open_finance', '019a0000-0000-7000-8000-000000108c01', 'acc-108',
        now(), '019a0000-0000-7000-8000-000000108a01', now(), '019a0000-0000-7000-8000-000000108a01');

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
grant execute on function pg_temp.update_tx(jsonb, jsonb, timestamptz) to service_role;

set local role service_role;

-- Um mês que nenhum outro teste usa, para os totais do painel serem só destas.
select public.upsert_open_finance_transactions(
  '019a0000-0000-7000-8000-000000108d01',
  jsonb_build_array(
    jsonb_build_object('id', '019a0000-0000-7000-8000-000000108e01', 'external_id', 'ext-108-1',
      'transaction_date', '2026-02-10', 'reference_month', '2026-02-01', 'amount_cents', -4000,
      'type', 'expense', 'description', 'Mercado', 'bank_status', 'posted'),
    jsonb_build_object('id', '019a0000-0000-7000-8000-000000108e02', 'external_id', 'ext-108-2',
      'transaction_date', '2026-02-11', 'reference_month', '2026-02-01', 'amount_cents', -1000,
      'type', 'expense', 'description', 'Padaria', 'bank_status', 'posted'),
    jsonb_build_object('id', '019a0000-0000-7000-8000-000000108e03', 'external_id', 'ext-108-3',
      'transaction_date', '2026-02-12', 'reference_month', '2026-02-01', 'amount_cents', 9000,
      'type', 'income', 'description', 'Pix', 'bank_status', 'posted')),
  '2026-02-01',
  jsonb_build_object('at', now(), 'by', '019a0000-0000-7000-8000-000000108a01'));

select results_eq(
  $$ select kind::text, total_cents, transaction_count
       from public.get_unclassified_totals('2026-02-01')
      where owner_id = '019a0000-0000-7000-8000-000000108a01'
      order by kind $$,
  $$ values ('expense', 5000::bigint, 2), ('income', 9000::bigint, 1) $$,
  'as importadas sem itens aparecem como "a classificar", por tipo'
);

select is(
  (public.list_transactions('019a0000-0000-7000-8000-000000108a01',
     jsonb_build_object('accountId', '019a0000-0000-7000-8000-000000108d01', 'reviewStatus', 'pending'),
     1, 50) ->> 'total')::int,
  3,
  'o filtro reviewStatus = pending é a caixa de entrada'
);

select ok(
  pg_temp.update_tx(
    (select to_jsonb(t) || jsonb_build_object('description', 'Mercado do mês')
       from public.transactions t where id = '019a0000-0000-7000-8000-000000108e01'),
    (select jsonb_build_array(jsonb_build_object(
       'id', '019a0000-0000-7000-8000-000000108f01',
       'transaction_id', '019a0000-0000-7000-8000-000000108e01',
       'subcategory_id', s.id, 'amount_cents', 4000,
       'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000108a01',
       'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000108a01'))
       from public.subcategories s join public.categories c on c.id = s.category_id
      where c.kind = 'expense' and not s.is_private order by s.id limit 1),
    (select updated_at from public.transactions where id = '019a0000-0000-7000-8000-000000108e01')),
  'salvar com itens grava'
);

select is(
  (select review_status::text from public.transactions where id = '019a0000-0000-7000-8000-000000108e01'),
  'reviewed',
  'salvar pela tela marca como revisada'
);

select is(
  (select total_cents from public.get_unclassified_totals('2026-02-01')
    where owner_id = '019a0000-0000-7000-8000-000000108a01' and kind = 'expense'),
  1000::bigint,
  'a revisada sai do "a classificar"'
);

select * from finish();
rollback;
