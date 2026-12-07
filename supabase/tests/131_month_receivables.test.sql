-- A receber do mês e atrasado no Início (get_month_receivables).
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000131a01', 'Ana', 'ana-131@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000131d01', '019a0000-0000-7000-8000-000000131a01',
   '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta Ana 131', '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000131a01', now(), '019a0000-0000-7000-8000-000000131a01'),
  ('019a0000-0000-7000-8000-000000131d02', '019a0000-0000-7000-8000-000000131a01',
   '019ab000-0000-7000-8000-000000000002', 'credit_card', 'Cartão Ana 131', '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000131a01', now(), '019a0000-0000-7000-8000-000000131a01');

insert into public.people (id, name, created_at, created_by, updated_at, updated_by) values
  ('019a0000-0000-7000-8000-000000131b01', 'Pai 131', now(),
   '019a0000-0000-7000-8000-000000131a01', now(), '019a0000-0000-7000-8000-000000131a01');

-- Despesa de um item (com partes opcionais), no mês dado.
create function pg_temp.expense(p_id uuid, p_item uuid, p_account uuid, p_date date, p_sub text,
                                p_amount bigint, p_shares jsonb)
returns void language plpgsql as $f$
begin
  perform public.create_transaction_with_items(
    jsonb_build_object(
      'id', p_id, 'account_id', p_account, 'transaction_date', p_date,
      'reference_month', date_trunc('month', p_date)::date,
      'amount_cents', -p_amount, 'type', 'expense',
      'description', 'Compra',
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000131a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000131a01'),
    jsonb_build_array(jsonb_build_object(
      'id', p_item, 'transaction_id', p_id,
      'subcategory_id', (select s.id from public.subcategories s where s.name = p_sub limit 1),
      'amount_cents', p_amount,
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000131a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000131a01',
      'shares', (select coalesce(jsonb_agg(x || jsonb_build_object('id', gen_random_uuid())), '[]'::jsonb)
                   from jsonb_array_elements(p_shares) x))));
  set constraints all immediate;
  set constraints all deferred;
end;
$f$;

-- Entrada sem itens (reembolso ou ajuste), lançada à mão.
create function pg_temp.inflow(p_id uuid, p_account uuid, p_date date, p_type text, p_amount bigint)
returns void language plpgsql as $f$
begin
  insert into public.transactions
    (id, account_id, transaction_date, reference_month, amount_cents, type,
     description, created_at, created_by, updated_at, updated_by)
  values (p_id, p_account, p_date, date_trunc('month', p_date)::date, p_amount,
          p_type::public.transaction_type, 'Entrada',
          now(), '019a0000-0000-7000-8000-000000131a01', now(), '019a0000-0000-7000-8000-000000131a01');
end;
$f$;

-- Grava os vínculos de um reembolso e força a checagem adiada.
create function pg_temp.link(p_refund uuid, p_links jsonb)
returns boolean language plpgsql as $f$
declare
  v_ok boolean;
begin
  select public.save_refund_links(
    p_refund,
    (select coalesce(jsonb_agg(x || jsonb_build_object('id', gen_random_uuid())), '[]'::jsonb)
       from jsonb_array_elements(p_links) x),
    (select updated_at from public.transactions where id = p_refund),
    jsonb_build_object('at', clock_timestamp(), 'by', '019a0000-0000-7000-8000-000000131a01'))
    into v_ok;
  set constraints all immediate;
  set constraints all deferred;
  return v_ok;
end;
$f$;

grant execute on function pg_temp.expense(uuid, uuid, uuid, date, text, bigint, jsonb) to service_role;
grant execute on function pg_temp.inflow(uuid, uuid, date, text, bigint) to service_role;
grant execute on function pg_temp.link(uuid, jsonb) to service_role;

-- O que já havia (carga local): os testes medem a diferença.
create temp table base as select * from public.get_month_receivables('2032-05-01');
grant select on base to service_role;

create function pg_temp.delta()
returns table (month_open bigint, overdue_open bigint) language sql as $f$
  select r.month_open_cents - b.month_open_cents, r.overdue_open_cents - b.overdue_open_cents
    from public.get_month_receivables('2032-05-01') r, base b;
$f$;
grant execute on function pg_temp.delta() to service_role;

set local role service_role;

-- Mai/2032: 100 do pai. Abr/2032: 40 do pai. Jun/2032 (futuro): 70 do pai.
select pg_temp.expense('019a0000-0000-7000-8000-000000131e01', '019a0000-0000-7000-8000-000000131f01',
  '019a0000-0000-7000-8000-000000131d01', '2032-05-10', 'Remédios', 30000,
  '[{"person_id": "019a0000-0000-7000-8000-000000131b01", "expected_amount_cents": 10000}]');
select pg_temp.expense('019a0000-0000-7000-8000-000000131e02', '019a0000-0000-7000-8000-000000131f02',
  '019a0000-0000-7000-8000-000000131d01', '2032-04-10', 'Remédios', 8000,
  '[{"person_id": "019a0000-0000-7000-8000-000000131b01", "expected_amount_cents": 4000}]');
select pg_temp.expense('019a0000-0000-7000-8000-000000131e03', '019a0000-0000-7000-8000-000000131f03',
  '019a0000-0000-7000-8000-000000131d01', '2032-06-10', 'Remédios', 9000,
  '[{"person_id": "019a0000-0000-7000-8000-000000131b01", "expected_amount_cents": 7000}]');

select results_eq(
  'select * from pg_temp.delta()',
  $$ values (10000::bigint, 4000::bigint) $$,
  'do mês só a competência; atrasado as anteriores; o mês futuro não entra'
);

-- Reembolso parcial de 30 na parte de maio.
select pg_temp.inflow('019a0000-0000-7000-8000-000000131e04', '019a0000-0000-7000-8000-000000131d01',
  '2032-05-20', 'refund', 3000);
select pg_temp.link('019a0000-0000-7000-8000-000000131e04',
  (select jsonb_build_array(jsonb_build_object('kind', 'share', 'split_share_id', sh.id,
                                               'amount_cents', 3000))
     from public.split_shares sh
    where sh.transaction_item_id = '019a0000-0000-7000-8000-000000131f01'));

select results_eq(
  'select * from pg_temp.delta()',
  $$ values (7000::bigint, 4000::bigint) $$,
  'o reembolso ativo abate a parte'
);

update public.transactions set archived_at = now()
 where id = '019a0000-0000-7000-8000-000000131e04';

select results_eq(
  'select * from pg_temp.delta()',
  $$ values (10000::bigint, 4000::bigint) $$,
  'reembolso arquivado: a parte volta a ficar em aberto'
);

-- Baixa de 15 na parte de abril.
insert into public.refund_write_offs
  (id, split_share_id, amount_cents, subcategory_id, reference_month, reason,
   created_at, created_by, updated_at, updated_by)
select gen_random_uuid(), sh.id, 1500,
       (select s.id from public.subcategories s where s.name = 'Remédios' limit 1), '2032-05-01',
       'Não vai pagar', now(), '019a0000-0000-7000-8000-000000131a01', now(),
       '019a0000-0000-7000-8000-000000131a01'
  from public.split_shares sh
 where sh.transaction_item_id = '019a0000-0000-7000-8000-000000131f02';
set constraints all immediate;
set constraints all deferred;

select results_eq(
  'select * from pg_temp.delta()',
  $$ values (10000::bigint, 2500::bigint) $$,
  'a baixa abate o atrasado'
);

update public.transactions set archived_at = now()
 where id = '019a0000-0000-7000-8000-000000131e01';

select results_eq(
  'select * from pg_temp.delta()',
  $$ values (0::bigint, 2500::bigint) $$,
  'lançamento arquivado: a parte dele sai'
);

select * from finish();
rollback;
