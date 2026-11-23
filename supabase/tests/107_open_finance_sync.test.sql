-- Sincronização: upsert idempotente (G11), pendentes que mudam ou somem (G12), privacidade da
-- caixa de entrada (G13) e integridade das importadas sem itens.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000107a01', 'Ana', 'ana-107@example.com', 'x', now(), now()),
  ('019a0000-0000-7000-8000-000000107a02', 'Bia', 'bia-107@example.com', 'x', now(), now());

insert into public.open_finance_connections
  (id, user_id, provider, external_item_id, institution_id, webhook_token,
   created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000107c01', '019a0000-0000-7000-8000-000000107a01', 'pluggy',
        'item-107', '019ab000-0000-7000-8000-000000000001', repeat('t', 43),
        now(), '019a0000-0000-7000-8000-000000107a01', now(), '019a0000-0000-7000-8000-000000107a01');

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_cents, opening_balance_date,
   source, connection_id, external_id, created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000107d01', '019a0000-0000-7000-8000-000000107a01',
        '019ab000-0000-7000-8000-000000000001', 'checking', 'Nubank Ana 107', 100000, '2026-11-01',
        'open_finance', '019a0000-0000-7000-8000-000000107c01', 'acc-107',
        now(), '019a0000-0000-7000-8000-000000107a01', now(), '019a0000-0000-7000-8000-000000107a01');

create function pg_temp.row(p_id text, p_ext text, p_amount bigint, p_status text, p_date text)
returns jsonb language sql as $f$
  select jsonb_build_object(
    'id', p_id, 'external_id', p_ext, 'transaction_date', p_date, 'reference_month', '2026-11-01',
    'amount_cents', p_amount, 'type', case when p_amount < 0 then 'expense' else 'income' end,
    'description', 'Compra ' || p_ext, 'bank_status', p_status,
    'counterparty', null, 'provider_category', 'Shopping', 'provider_category_id', '08000000',
    'operation_type', 'PAGAMENTO')
$f$;

-- O trigger de integridade é adiado: o wrapper força a checagem, como o commit faria.
create function pg_temp.upsert(p_rows jsonb)
returns jsonb language plpgsql as $f$
declare result jsonb;
begin
  result := public.upsert_open_finance_transactions(
    '019a0000-0000-7000-8000-000000107d01', p_rows, '2026-11-10',
    jsonb_build_object('at', now(), 'by', '019a0000-0000-7000-8000-000000107a01'));
  set constraints all immediate;
  set constraints all deferred;
  return result;
end;
$f$;

create function pg_temp.check_now()
returns void language plpgsql as $f$
begin
  set constraints all immediate;
  set constraints all deferred;
end;
$f$;

grant execute on function pg_temp.row(text, text, bigint, text, text) to service_role;
grant execute on function pg_temp.upsert(jsonb) to service_role;
grant execute on function pg_temp.check_now() to service_role;

set local role service_role;

select is(
  pg_temp.upsert(jsonb_build_array(
    pg_temp.row('019a0000-0000-7000-8000-000000107e01', 'ext-1', -5000, 'posted', '2026-11-12'),
    pg_temp.row('019a0000-0000-7000-8000-000000107e02', 'ext-2', 20000, 'posted', '2026-11-13'),
    pg_temp.row('019a0000-0000-7000-8000-000000107e03', 'ext-3', -3000, 'pending', '2026-11-20'))),
  '{"inserted": 3, "updated": 0, "canceled": 0}'::jsonb,
  'importa as novas sem itens, como não revisadas'
);

select is(
  (select count(*)::int from public.transactions
    where account_id = '019a0000-0000-7000-8000-000000107d01'
      and source = 'open_finance' and review_status = 'pending'),
  3,
  'as importadas chegam na revisão'
);

select is(
  pg_temp.upsert(jsonb_build_array(
    pg_temp.row('019a0000-0000-7000-8000-000000107e11', 'ext-1', -5000, 'posted', '2026-11-12'),
    pg_temp.row('019a0000-0000-7000-8000-000000107e12', 'ext-2', 20000, 'posted', '2026-11-13'),
    pg_temp.row('019a0000-0000-7000-8000-000000107e13', 'ext-3', -3000, 'pending', '2026-11-20'))),
  '{"inserted": 0, "updated": 0, "canceled": 0}'::jsonb,
  'rodar de novo não duplica nada (G11)'
);

-- Ana classifica a pendente.
insert into public.transaction_items
  (id, transaction_id, subcategory_id, amount_cents, created_at, created_by, updated_at, updated_by)
select '019a0000-0000-7000-8000-000000107f01', '019a0000-0000-7000-8000-000000107e03', s.id, 3000,
       now(), '019a0000-0000-7000-8000-000000107a01', now(), '019a0000-0000-7000-8000-000000107a01'
  from public.subcategories s
  join public.categories c on c.id = s.category_id
 where c.kind = 'expense' and not s.is_private
 order by s.id
 limit 1;
update public.transactions set review_status = 'reviewed'
 where id = '019a0000-0000-7000-8000-000000107e03';
select lives_ok($$ select pg_temp.check_now() $$, 'a pendente classificada passa na integridade');

select is(
  pg_temp.upsert(jsonb_build_array(
    pg_temp.row('019a0000-0000-7000-8000-000000107e21', 'ext-1', -5000, 'posted', '2026-11-12'),
    pg_temp.row('019a0000-0000-7000-8000-000000107e22', 'ext-2', 20000, 'posted', '2026-11-13'),
    pg_temp.row('019a0000-0000-7000-8000-000000107e23', 'ext-3', -3500, 'posted', '2026-11-21'))),
  '{"inserted": 0, "updated": 1, "canceled": 0}'::jsonb,
  'a pendente que mudou de valor é atualizada'
);

select results_eq(
  $$ select amount_cents, bank_status::text, review_status::text,
            (select count(*) from public.transaction_items i where i.transaction_id = t.id)
       from public.transactions t where id = '019a0000-0000-7000-8000-000000107e03' $$,
  $$ values (-3500::bigint, 'posted', 'pending', 0::bigint) $$,
  'valor novo: os itens saem e ela volta para a revisão'
);

select is(
  pg_temp.upsert(jsonb_build_array(
    pg_temp.row('019a0000-0000-7000-8000-000000107e31', 'ext-4', -700, 'pending', '2026-11-22'))),
  '{"inserted": 1, "updated": 0, "canceled": 0}'::jsonb,
  'uma pendente nova entra'
);

select is(
  pg_temp.upsert(jsonb_build_array(
    pg_temp.row('019a0000-0000-7000-8000-000000107e41', 'ext-1', -5000, 'posted', '2026-11-12'))),
  '{"inserted": 0, "updated": 0, "canceled": 1}'::jsonb,
  'a pendente que sumiu do banco é cancelada; as lançadas ficam (G12)'
);

select is(
  (select balance_cents from public.get_account_balances()
    where account_id = '019a0000-0000-7000-8000-000000107d01'),
  100000::bigint - 5000 + 20000 - 3500,
  'a cancelada sai do saldo'
);

select is(
  (public.list_transactions('019a0000-0000-7000-8000-000000107a01',
     jsonb_build_object('accountId', '019a0000-0000-7000-8000-000000107d01'), 1, 50) ->> 'total')::int,
  3,
  'a dona vê as importadas não revisadas, sem a cancelada'
);

select is(
  (public.list_transactions('019a0000-0000-7000-8000-000000107a02',
     jsonb_build_object('accountId', '019a0000-0000-7000-8000-000000107d01'), 1, 50) ->> 'total')::int,
  0,
  'a outra pessoa não vê a caixa de entrada (G13)'
);

select throws_ok(
  $$ update public.transactions set review_status = 'reviewed'
      where id = '019a0000-0000-7000-8000-000000107e01';
     select pg_temp.check_now() $$,
  'P0001', 'TRANSACTION_ITEMS_SUM_MISMATCH',
  'revisada, a despesa volta a exigir itens'
);

select throws_ok(
  $$ update public.transactions set source = 'manual', external_id = null
      where id = '019a0000-0000-7000-8000-000000107e02' $$,
  '23514', null,
  'transação manual não fica pendente de revisão'
);

select throws_ok(
  $$ insert into public.transactions
       (id, account_id, transaction_date, reference_month, amount_cents, type,
        original_description, description, source, external_id, review_status,
        created_at, created_by, updated_at, updated_by)
     values ('019a0000-0000-7000-8000-000000107e51', '019a0000-0000-7000-8000-000000107d01',
             '2026-11-12', '2026-11-01', -5000, 'expense', 'x', 'x', 'open_finance', 'ext-1', 'pending',
             now(), '019a0000-0000-7000-8000-000000107a01', now(), '019a0000-0000-7000-8000-000000107a01') $$,
  '23505', null,
  'o mesmo id externo não entra duas vezes'
);

select * from finish();
rollback;
