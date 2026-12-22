-- Fatura (bill_month) x competência (reference_month) no cartão, pela preferência do dono.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000132a01', 'Davi', 'davi-132@example.com', 'x', now(), now()),
  ('019a0000-0000-7000-8000-000000132a02', 'Josy', 'josy-132@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_date, closing_day, due_day,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000132d01', '019a0000-0000-7000-8000-000000132a01',
   '019ab000-0000-7000-8000-000000000002', 'credit_card', 'Cartão do Davi', '2031-01-01', 1, 8,
   now(), '019a0000-0000-7000-8000-000000132a01', now(), '019a0000-0000-7000-8000-000000132a01'),
  ('019a0000-0000-7000-8000-000000132d02', '019a0000-0000-7000-8000-000000132a02',
   '019ab000-0000-7000-8000-000000000002', 'credit_card', 'Cartão da Josy', '2031-01-01', 29, 5,
   now(), '019a0000-0000-7000-8000-000000132a02', now(), '019a0000-0000-7000-8000-000000132a02'),
  ('019a0000-0000-7000-8000-000000132d03', '019a0000-0000-7000-8000-000000132a01',
   '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta do Davi', '2031-01-01', null, null,
   now(), '019a0000-0000-7000-8000-000000132a01', now(), '019a0000-0000-7000-8000-000000132a01');

create function pg_temp.tx(p_id uuid, p_account uuid, p_month date, p_bill date)
returns void language plpgsql as $f$
begin
  insert into public.transactions
    (id, account_id, transaction_date, reference_month, bill_month, amount_cents, type,
     description, created_at, created_by, updated_at, updated_by)
  values (p_id, p_account, p_month, p_month, p_bill, -1000, 'adjustment', 'x',
          now(), '019a0000-0000-7000-8000-000000132a01', now(), '019a0000-0000-7000-8000-000000132a01');
end;
$f$;

create function pg_temp.months(p_id uuid)
returns text language sql as $f$
  select coalesce(bill_month::text, '-') || ' / ' || reference_month::text
    from public.transactions where id = p_id;
$f$;

-- Sem fatura informada, a competência mandada vale como fatura (como antes).
select pg_temp.tx('019a0000-0000-7000-8000-000000132f01', '019a0000-0000-7000-8000-000000132d01',
                  '2031-12-01', null);
select is(pg_temp.months('019a0000-0000-7000-8000-000000132f01'), '2031-12-01 / 2031-12-01',
          'sem fatura: a competência vira a fatura');

-- Com fatura, a competência sai dela (padrão: o mês do vencimento).
select pg_temp.tx('019a0000-0000-7000-8000-000000132f02', '019a0000-0000-7000-8000-000000132d01',
                  '2031-05-01', '2032-01-01');
select is(pg_temp.months('019a0000-0000-7000-8000-000000132f02'), '2032-01-01 / 2032-01-01',
          'padrão: conta no mês do vencimento, ignorando a competência mandada');

-- Fora do cartão não há fatura.
select pg_temp.tx('019a0000-0000-7000-8000-000000132f03', '019a0000-0000-7000-8000-000000132d03',
                  '2031-12-01', '2032-01-01');
select is(pg_temp.months('019a0000-0000-7000-8000-000000132f03'), '- / 2031-12-01',
          'conta corrente: sem fatura, competência como veio');

select pg_temp.tx('019a0000-0000-7000-8000-000000132f04', '019a0000-0000-7000-8000-000000132d02',
                  '2031-12-01', '2032-01-01');

set local role service_role;

select lives_ok(
  $$ select public.set_card_competence('019a0000-0000-7000-8000-000000132a01',
                                       'month_before_due', now()) $$,
  'o Davi passa a contar as compras no mês anterior ao vencimento'
);

select is(pg_temp.months('019a0000-0000-7000-8000-000000132f02'), '2032-01-01 / 2031-12-01',
          'a fatura de janeiro passa a contar em dezembro');
select is(pg_temp.months('019a0000-0000-7000-8000-000000132f04'), '2032-01-01 / 2032-01-01',
          'o cartão da Josy não muda');
select is(pg_temp.months('019a0000-0000-7000-8000-000000132f03'), '- / 2031-12-01',
          'a conta corrente não muda');

select results_eq(
  $$ select reference_month from public.get_card_months('019a0000-0000-7000-8000-000000132d01') $$,
  $$ values ('2031-12-01'::date), ('2032-01-01'::date) $$,
  'as faturas seguem pelo mês do vencimento'
);

reset role;
select pg_temp.tx('019a0000-0000-7000-8000-000000132f05', '019a0000-0000-7000-8000-000000132d01',
                  '2031-05-01', '2032-03-01');
select is(pg_temp.months('019a0000-0000-7000-8000-000000132f05'), '2032-03-01 / 2032-02-01',
          'um lançamento novo já segue a escolha');

select * from finish();
rollback;
