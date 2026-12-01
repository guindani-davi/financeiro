-- Cartões manuais: dias só no cartão; soma por competência com pagamentos e sem arquivados.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000118a01', 'Ana', 'ana-118@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_date, closing_day, due_day,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000118d01', '019a0000-0000-7000-8000-000000118a01',
   '019ab000-0000-7000-8000-000000000002', 'credit_card', 'Cartão 118', '2031-01-01', 3, 10,
   now(), '019a0000-0000-7000-8000-000000118a01', now(), '019a0000-0000-7000-8000-000000118a01'),
  ('019a0000-0000-7000-8000-000000118d02', '019a0000-0000-7000-8000-000000118a01',
   '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta 118', '2031-01-01', null, null,
   now(), '019a0000-0000-7000-8000-000000118a01', now(), '019a0000-0000-7000-8000-000000118a01');

-- Lançamento sem itens (ajuste), com o tipo e a competência dados.
create function pg_temp.tx(p_account uuid, p_type text, p_month date, p_amount bigint,
                           p_archived boolean default false, p_transfer uuid default null)
returns void language plpgsql as $f$
begin
  insert into public.transactions
    (id, account_id, transaction_date, reference_month, amount_cents, type,
     description, transfer_id, archived_at, created_at, created_by, updated_at, updated_by)
  values (gen_random_uuid(), p_account, p_month, p_month, p_amount, p_type::public.transaction_type,
          'x', p_transfer, case when p_archived then now() end,
          now(), '019a0000-0000-7000-8000-000000118a01', now(), '019a0000-0000-7000-8000-000000118a01');
end;
$f$;

select throws_ok(
  $$ update public.accounts set closing_day = 3, due_day = 10
      where id = '019a0000-0000-7000-8000-000000118d02' $$,
  '23514', null,
  'dias de fechamento e vencimento só no cartão'
);

select throws_ok(
  $$ update public.accounts set due_day = null where id = '019a0000-0000-7000-8000-000000118d01' $$,
  '23514', null,
  'os dois dias vão juntos'
);

-- Outubro: compra de 500 e estorno de 50; novembro: compra de 300 (e uma arquivada de 999).
-- Pagamento de 450 (ponta de transferência que entra no cartão) em novembro.
select pg_temp.tx('019a0000-0000-7000-8000-000000118d01', 'adjustment', '2031-10-01', -50000);
select pg_temp.tx('019a0000-0000-7000-8000-000000118d01', 'adjustment', '2031-10-01', 5000);
select pg_temp.tx('019a0000-0000-7000-8000-000000118d01', 'adjustment', '2031-11-01', -30000);
select pg_temp.tx('019a0000-0000-7000-8000-000000118d01', 'adjustment', '2031-11-01', -99900, true);
select pg_temp.tx('019a0000-0000-7000-8000-000000118d02', 'transfer', '2031-11-01', -45000, false,
                  '019a0000-0000-7000-8000-000000118f01');
select pg_temp.tx('019a0000-0000-7000-8000-000000118d01', 'transfer', '2031-11-01', 45000, false,
                  '019a0000-0000-7000-8000-000000118f01');

set local role service_role;

select results_eq(
  $$ select reference_month, charges_cents, payments_cents
       from public.get_card_months('019a0000-0000-7000-8000-000000118d01') $$,
  $$ values ('2031-10-01'::date, 45000::bigint, 0::bigint),
            ('2031-11-01'::date, 30000::bigint, 45000::bigint) $$,
  'por competência: compras menos estornos e os pagamentos que entram no cartão'
);

select is(
  (select count(*)::int from public.get_card_months('019a0000-0000-7000-8000-000000118d02')
    where payments_cents > 0),
  0,
  'a saída da conta corrente não é pagamento dela'
);

reset role;
select throws_ok(
  $$ select pg_temp.tx('019a0000-0000-7000-8000-000000118d01', 'card_bill_payment', '2031-11-01', 100) $$,
  '23514', null,
  'pagamento de fatura é transferência: o tipo legado card_bill_payment é recusado'
);

select * from finish();
rollback;
