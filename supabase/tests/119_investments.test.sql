-- Investimentos manuais: retrato por dia, saldo pelo retrato e movimentos, meses e pontas.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000119a01', 'Ana', 'ana-119@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_cents, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000119d01', '019a0000-0000-7000-8000-000000119a01',
   '019ab000-0000-7000-8000-000000000001', 'investment', 'Caixinha 119', 100000, '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000119a01', now(), '019a0000-0000-7000-8000-000000119a01'),
  ('019a0000-0000-7000-8000-000000119d02', '019a0000-0000-7000-8000-000000119a01',
   '019ab000-0000-7000-8000-000000000001', 'checking', 'Conta 119', 0, '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000119a01', now(), '019a0000-0000-7000-8000-000000119a01');

create function pg_temp.snap(p_date date, p_cents bigint) returns void language sql as $f$
  insert into public.investment_snapshots
    (id, account_id, snapshot_date, balance_cents, created_at, created_by, updated_at, updated_by)
  values (gen_random_uuid(), '019a0000-0000-7000-8000-000000119d01', p_date, p_cents,
          now(), '019a0000-0000-7000-8000-000000119a01', now(), '019a0000-0000-7000-8000-000000119a01');
$f$;

-- Aporte (d) ou resgate (w) com as pontas; ajuste (a) sem pontas.
create function pg_temp.move(p_kind text, p_date date, p_gross bigint, p_ir bigint default 0,
                             p_iof bigint default 0) returns uuid language plpgsql as $f$
declare
  v_transfer uuid := case when p_kind = 'adjustment' then null else gen_random_uuid() end;
  v_type text := case p_kind when 'deposit' then 'investment_deposit' else 'investment_withdrawal' end;
  v_net bigint := p_gross - p_ir - p_iof;
  v_amount bigint := case p_kind when 'deposit' then p_gross else v_net end;
  v_from uuid := case p_kind when 'deposit' then '019a0000-0000-7000-8000-000000119d02'::uuid
                             else '019a0000-0000-7000-8000-000000119d01'::uuid end;
  v_to uuid := case p_kind when 'deposit' then '019a0000-0000-7000-8000-000000119d01'::uuid
                           else '019a0000-0000-7000-8000-000000119d02'::uuid end;
  v_user uuid := '019a0000-0000-7000-8000-000000119a01';
  leg jsonb := jsonb_build_object(
    'transaction_date', p_date, 'reference_month', date_trunc('month', p_date)::date,
    'type', v_type, 'original_description', 'x', 'description', 'x', 'transfer_id', v_transfer,
    'created_at', now(), 'created_by', v_user, 'updated_at', now(), 'updated_by', v_user);
begin
  return public.create_investment_movement(
    jsonb_build_object('id', gen_random_uuid(), 'account_id', '019a0000-0000-7000-8000-000000119d01',
      'kind', p_kind, 'movement_date', p_date, 'gross_cents', p_gross, 'income_tax_cents', p_ir,
      'iof_cents', p_iof, 'transfer_id', v_transfer,
      'created_at', now(), 'created_by', v_user, 'updated_at', now(), 'updated_by', v_user),
    case when v_transfer is null then null
         else leg || jsonb_build_object('id', gen_random_uuid(), 'account_id', v_from,
                                        'amount_cents', -v_amount) end,
    case when v_transfer is null then null
         else leg || jsonb_build_object('id', gen_random_uuid(), 'account_id', v_to,
                                        'amount_cents', v_amount) end);
end;
$f$;

-- Janeiro: aporte de 500 no dia 10, retrato de 1.520 no dia 31 (rendeu 20).
select pg_temp.move('deposit', '2031-01-10', 50000);
select pg_temp.snap('2031-01-31', 152000);
-- Fevereiro: resgate de 300 bruto (IR 10, IOF 2) no dia 5; nenhum retrato.
select pg_temp.move('withdrawal', '2031-02-05', 30000, 1000, 200);
-- Março: retrato de 1.240 no dia 31.
select pg_temp.snap('2031-03-31', 124000);

select throws_ok(
  $$ select pg_temp.snap('2031-03-31', 1) $$,
  '23505', null,
  'um retrato por conta e dia'
);

select throws_ok(
  $$ insert into public.investment_snapshots
       (id, account_id, snapshot_date, balance_cents, created_at, created_by, updated_at, updated_by)
     values (gen_random_uuid(), '019a0000-0000-7000-8000-000000119d02', '2031-03-01', 1,
             now(), '019a0000-0000-7000-8000-000000119a01', now(), '019a0000-0000-7000-8000-000000119a01') $$,
  'P0001', 'VALIDATION_FAILED',
  'retrato só em conta de investimento'
);

select is(
  (select net_cents from public.investment_movements where kind = 'withdrawal'
     and account_id = '019a0000-0000-7000-8000-000000119d01'),
  28800::bigint,
  'líquido = bruto − IR − IOF'
);

-- Aporte importado do Open Finance (arquivado na virada) não tem transfer_id; um ativo precisa.
select lives_ok(
  $$ insert into public.transactions
       (id, account_id, transaction_date, reference_month, amount_cents, type,
        original_description, description, archived_at, created_at, created_by, updated_at, updated_by)
     values (gen_random_uuid(), '019a0000-0000-7000-8000-000000119d02', '2031-01-05', '2031-01-01',
             -1000, 'investment_deposit', 'x', 'x', now(), now(),
             '019a0000-0000-7000-8000-000000119a01', now(), '019a0000-0000-7000-8000-000000119a01') $$,
  'aporte arquivado sem vínculo (importado) continua válido'
);

select throws_ok(
  $$ insert into public.transactions
       (id, account_id, transaction_date, reference_month, amount_cents, type,
        original_description, description, created_at, created_by, updated_at, updated_by)
     values (gen_random_uuid(), '019a0000-0000-7000-8000-000000119d02', '2031-01-05', '2031-01-01',
             -1000, 'investment_deposit', 'x', 'x', now(),
             '019a0000-0000-7000-8000-000000119a01', now(), '019a0000-0000-7000-8000-000000119a01') $$,
  '23514', null,
  'aporte ativo precisa do vínculo'
);

set local role service_role;

select is(
  (select balance_cents from public.get_account_balances()
    where account_id = '019a0000-0000-7000-8000-000000119d02'),
  -50000::bigint + 28800,
  'a conta corrente sai no aporte e recebe o líquido do resgate'
);

select is(
  (select balance_cents from public.get_account_balances()
    where account_id = '019a0000-0000-7000-8000-000000119d01'),
  124000::bigint,
  'a caixinha vale o último retrato'
);

select results_eq(
  $$ select reference_month, start_cents, end_cents, deposits_cents, withdrawals_cents,
            income_tax_cents, iof_cents, end_snapshot_date
       from public.get_investment_months('2030-12-01', '2031-03-01')
      where account_id = '019a0000-0000-7000-8000-000000119d01' $$,
  $$ values ('2031-01-01'::date, 100000::bigint, 152000::bigint, 50000::bigint, 0::bigint, 0::bigint, 0::bigint, '2031-01-31'::date),
            ('2031-02-01'::date, 152000::bigint, 122000::bigint, 0::bigint, 30000::bigint, 1000::bigint, 200::bigint, null::date),
            ('2031-03-01'::date, 122000::bigint, 124000::bigint, 0::bigint, 0::bigint, 0::bigint, 0::bigint, '2031-03-31'::date) $$,
  'por mês: saldos pelo retrato e movimentos depois dele; mês sem retrato sem data'
);

reset role;

-- Ajuste depois do último retrato soma com o sinal.
select pg_temp.move('adjustment', '2031-04-02', -4000);
set local role service_role;
select is(
  (select balance_cents from public.get_account_balances()
    where account_id = '019a0000-0000-7000-8000-000000119d01'),
  120000::bigint,
  'ajuste depois do retrato corrige o saldo'
);
reset role;

-- Excluir o resgate arquiva as duas pontas.
select public.archive_investment_movement(
  (select id from public.investment_movements where kind = 'withdrawal'
     and account_id = '019a0000-0000-7000-8000-000000119d01'),
  now(), '019a0000-0000-7000-8000-000000119a01');
select is(
  (select count(*)::int from public.transactions t
     join public.investment_movements m on m.transfer_id = t.transfer_id
    where m.kind = 'withdrawal' and m.account_id = '019a0000-0000-7000-8000-000000119d01'
      and t.archived_at is null),
  0,
  'excluir o movimento arquiva as pontas'
);

select throws_ok(
  $$ update public.transactions set amount_cents = amount_cents - 1
      where id = (select t.id from public.transactions t
                    join public.investment_movements m on m.transfer_id = t.transfer_id
                   where m.kind = 'deposit' and t.amount_cents > 0
                     and m.account_id = '019a0000-0000-7000-8000-000000119d01');
     set constraints all immediate $$,
  'P0001', 'TRANSFER_LEGS_INVALID',
  'as pontas do aporte continuam opostas'
);

select * from finish();
rollback;
