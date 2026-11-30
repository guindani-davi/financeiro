-- Financiamento: partes da parcela, saldo devedor (G33) com parcelas pagas e amortização extra.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000121a01', 'Ana', 'ana-121@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_cents, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000121d01', null, '019ab000-0000-7000-8000-000000000001',
   'financing', 'Apartamento 121', 0, '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000121a01', now(), '019a0000-0000-7000-8000-000000121a01'),
  ('019a0000-0000-7000-8000-000000121d02', null, '019ab000-0000-7000-8000-000000000001',
   'checking', 'Conta 121', 0, '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000121a01', now(), '019a0000-0000-7000-8000-000000121a01');

select throws_ok(
  $$ insert into public.financing_contracts
       (id, account_id, principal_cents, contract_date, annual_rate_bp, term_months,
        initial_balance_cents, first_installment_number, first_due_date,
        created_at, created_by, updated_at, updated_by)
     values (gen_random_uuid(), '019a0000-0000-7000-8000-000000121d02', 1, '2030-01-01', 950, 360,
             1, 1, '2031-01-10', now(), '019a0000-0000-7000-8000-000000121a01',
             now(), '019a0000-0000-7000-8000-000000121a01') $$,
  'P0001', 'VALIDATION_FAILED',
  'contrato só em conta de financiamento'
);

-- Começou a acompanhar na parcela 13, com R$ 200.000 de saldo devedor.
insert into public.financing_contracts
  (id, account_id, principal_cents, contract_date, annual_rate_bp, term_months,
   initial_balance_cents, first_installment_number, first_due_date,
   created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000121c01', '019a0000-0000-7000-8000-000000121d01',
        25000000, '2030-01-01', 950, 360, 20000000, 13, '2031-01-10',
        now(), '019a0000-0000-7000-8000-000000121a01', now(), '019a0000-0000-7000-8000-000000121a01');

create function pg_temp.installment(p_number int, p_due date, p_amort bigint, p_interest bigint,
                                    p_paid date default null) returns void language sql as $f$
  insert into public.financing_installments
    (id, contract_id, number, due_date, total_cents, amortization_cents, interest_cents,
     insurance_cents, fees_cents, paid_on, created_at, created_by, updated_at, updated_by)
  values (gen_random_uuid(), '019a0000-0000-7000-8000-000000121c01', p_number, p_due,
          p_amort + p_interest + 5000 + 2500, p_amort, p_interest, 5000, 2500, p_paid,
          now(), '019a0000-0000-7000-8000-000000121a01', now(), '019a0000-0000-7000-8000-000000121a01');
$f$;

select pg_temp.installment(13, '2031-01-10', 57971, 151000, '2031-01-09');
select pg_temp.installment(14, '2031-02-10', 57971, 150500, '2031-02-10');
select pg_temp.installment(15, '2031-03-10', 57971, 150000);

select throws_ok(
  $$ insert into public.financing_installments
       (id, contract_id, number, due_date, total_cents, amortization_cents, interest_cents,
        insurance_cents, fees_cents, created_at, created_by, updated_at, updated_by)
     values (gen_random_uuid(), '019a0000-0000-7000-8000-000000121c01', 16, '2031-04-10', 100,
             50, 40, 5, 4, now(), '019a0000-0000-7000-8000-000000121a01',
             now(), '019a0000-0000-7000-8000-000000121a01') $$,
  '23514', null,
  'as partes da parcela somam o total'
);

select throws_ok(
  $$ select pg_temp.installment(13, '2031-01-10', 1, 1) $$,
  '23505', null,
  'número da parcela único no contrato'
);

set local role service_role;

select is(
  public.financing_balance_at('019a0000-0000-7000-8000-000000121c01', '2031-02-28'),
  20000000::bigint - 2 * 57971,
  'saldo devedor: inicial − amortizações das parcelas pagas (a 15 ainda não)'
);

select is(
  (select balance_cents from public.get_account_balances()
    where account_id = '019a0000-0000-7000-8000-000000121d01'),
  -(20000000::bigint - 2 * 57971),
  'a conta do financiamento mostra o saldo devedor, negativo'
);

reset role;

-- Amortização extra de R$ 10.000 em 15/02, com a transferência da conta corrente.
select public.create_financing_prepayment(
  jsonb_build_object('id', '019a0000-0000-7000-8000-000000121e01',
    'contract_id', '019a0000-0000-7000-8000-000000121c01', 'prepaid_on', '2031-02-15',
    'amount_cents', 1000000, 'mode', 'reduce_term', 'reported_balance_cents', 18880000,
    'transfer_id', '019a0000-0000-7000-8000-000000121f01',
    'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000121a01',
    'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000121a01'),
  jsonb_build_object('id', gen_random_uuid(), 'account_id', '019a0000-0000-7000-8000-000000121d02',
    'transaction_date', '2031-02-15', 'reference_month', '2031-02-01', 'amount_cents', -1000000,
    'type', 'transfer', 'original_description', 'x', 'description', 'x',
    'transfer_id', '019a0000-0000-7000-8000-000000121f01',
    'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000121a01',
    'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000121a01'),
  jsonb_build_object('id', gen_random_uuid(), 'account_id', '019a0000-0000-7000-8000-000000121d01',
    'transaction_date', '2031-02-15', 'reference_month', '2031-02-01', 'amount_cents', 1000000,
    'type', 'transfer', 'original_description', 'x', 'description', 'x',
    'transfer_id', '019a0000-0000-7000-8000-000000121f01',
    'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000121a01',
    'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000121a01'));

set local role service_role;

select is(
  public.financing_balance_at('019a0000-0000-7000-8000-000000121c01', '2031-02-28'),
  20000000::bigint - 2 * 57971 - 1000000,
  'a amortização extra reduz o saldo devedor (a transferência não conta de novo)'
);

select is(
  (select balance_cents from public.get_account_balances()
    where account_id = '019a0000-0000-7000-8000-000000121d02'),
  -1000000::bigint,
  'a conta corrente sai na amortização extra'
);

reset role;

select public.archive_financing_prepayment('019a0000-0000-7000-8000-000000121e01', now(),
                                           '019a0000-0000-7000-8000-000000121a01');
set local role service_role;
select is(
  (select balance_cents from public.get_account_balances()
    where account_id = '019a0000-0000-7000-8000-000000121d02'),
  0::bigint,
  'excluir a amortização extra arquiva a transferência'
);

select * from finish();
rollback;
