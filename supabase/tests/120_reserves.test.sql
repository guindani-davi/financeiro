-- Reservas: vínculos com vigência, limite de 100%, saldo na data e destinação até o aporte.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000120a01', 'Ana', 'ana-120@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_cents, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000120d01', '019a0000-0000-7000-8000-000000120a01',
   '019ab000-0000-7000-8000-000000000001', 'investment', 'Caixinha 120', 100000, '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000120a01', now(), '019a0000-0000-7000-8000-000000120a01'),
  ('019a0000-0000-7000-8000-000000120d02', '019a0000-0000-7000-8000-000000120a01',
   '019ab000-0000-7000-8000-000000000001', 'investment', 'Outra 120', 50000, '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000120a01', now(), '019a0000-0000-7000-8000-000000120a01'),
  ('019a0000-0000-7000-8000-000000120d03', '019a0000-0000-7000-8000-000000120a01',
   '019ab000-0000-7000-8000-000000000001', 'checking', 'Conta 120', 0, '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000120a01', now(), '019a0000-0000-7000-8000-000000120a01');

insert into public.reserves (id, name, target_cents, created_at, created_by, updated_at, updated_by) values
  ('019a0000-0000-7000-8000-000000120e01', 'Emergência 120', 300000,
   now(), '019a0000-0000-7000-8000-000000120a01', now(), '019a0000-0000-7000-8000-000000120a01'),
  ('019a0000-0000-7000-8000-000000120e02', 'Viagem 120', null,
   now(), '019a0000-0000-7000-8000-000000120a01', now(), '019a0000-0000-7000-8000-000000120a01');

create function pg_temp.link(p_reserve uuid, p_account uuid, p_kind text, p_value bigint,
                             p_from date, p_to date default null) returns void language plpgsql as $f$
begin
  insert into public.reserve_accounts
    (id, reserve_id, account_id, share_kind, share_value, valid_from, valid_to,
     created_at, created_by, updated_at, updated_by)
  values (gen_random_uuid(), p_reserve, p_account, p_kind::public.reserve_share_kind, p_value,
          p_from, p_to, now(), '019a0000-0000-7000-8000-000000120a01',
          now(), '019a0000-0000-7000-8000-000000120a01');
  set constraints all immediate;
  set constraints all deferred;
end;
$f$;

-- Emergência: a caixinha integral até março; de março em diante, 60% dela (e a Viagem 40%).
select pg_temp.link('019a0000-0000-7000-8000-000000120e01', '019a0000-0000-7000-8000-000000120d01',
                    'full', null, '2031-01-01', '2031-03-01');
select pg_temp.link('019a0000-0000-7000-8000-000000120e01', '019a0000-0000-7000-8000-000000120d01',
                    'percent', 6000, '2031-03-01');
select pg_temp.link('019a0000-0000-7000-8000-000000120e02', '019a0000-0000-7000-8000-000000120d01',
                    'percent', 4000, '2031-03-01');
-- Emergência também com R$ 200 fixos da outra conta (que só tem R$ 500).
select pg_temp.link('019a0000-0000-7000-8000-000000120e01', '019a0000-0000-7000-8000-000000120d02',
                    'amount', 20000, '2031-01-01');

select throws_ok(
  $$ select pg_temp.link('019a0000-0000-7000-8000-000000120e02', '019a0000-0000-7000-8000-000000120d01',
                         'percent', 1, '2031-04-01') $$,
  'P0001', 'RESERVE_ACCOUNT_INVALID',
  'a mesma reserva e conta não se sobrepõem'
);

select throws_ok(
  $$ select pg_temp.link('019a0000-0000-7000-8000-000000120e02', '019a0000-0000-7000-8000-000000120d01',
                         'percent', 1, '2031-02-01', '2031-03-01') $$,
  'P0001', 'RESERVE_ACCOUNT_INVALID',
  'o integral não divide a conta'
);

select throws_ok(
  $$ select pg_temp.link('019a0000-0000-7000-8000-000000120e02', '019a0000-0000-7000-8000-000000120d02',
                         'full', null, '2031-02-01') $$,
  'P0001', 'RESERVE_ACCOUNT_INVALID',
  'integral junto com outro vínculo no mesmo dia não pode'
);

select throws_ok(
  $$ select pg_temp.link('019a0000-0000-7000-8000-000000120e02', '019a0000-0000-7000-8000-000000120d03',
                         'full', null, '2031-02-01') $$,
  'P0001', 'RESERVE_ACCOUNT_INVALID',
  'só conta de investimento'
);

set local role service_role;

select results_eq(
  $$ select reserve_id, balance_cents from public.reserve_balances_at('2031-02-15')
      where reserve_id::text like '019a0000-0000-7000-8000-000000120e%' order by 1 $$,
  $$ values ('019a0000-0000-7000-8000-000000120e01'::uuid, 120000::bigint),
            ('019a0000-0000-7000-8000-000000120e02'::uuid, 0::bigint) $$,
  'fevereiro: a caixinha integral + R$ 200 da outra'
);

select results_eq(
  $$ select reserve_id, balance_cents from public.reserve_balances_at('2031-03-15')
      where reserve_id::text like '019a0000-0000-7000-8000-000000120e%' order by 1 $$,
  $$ values ('019a0000-0000-7000-8000-000000120e01'::uuid, 80000::bigint),
            ('019a0000-0000-7000-8000-000000120e02'::uuid, 40000::bigint) $$,
  'março: 60% e 40% da caixinha; o histórico de fevereiro não muda'
);

select is(
  (select balance_cents from public.get_reserve_months('2031-01-01', '2031-03-01')
    where reserve_id = '019a0000-0000-7000-8000-000000120e01' and reference_month = '2031-02-01'),
  120000::bigint,
  'mês a mês pelo fim do mês'
);

reset role;

-- Um aporte de R$ 100 na caixinha em março e duas destinações (a segunda passa do aporte).
insert into public.investment_movements
  (id, account_id, kind, movement_date, gross_cents, transfer_id,
   created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000120f01', '019a0000-0000-7000-8000-000000120d01', 'deposit',
        '2031-03-10', 10000, gen_random_uuid(),
        now(), '019a0000-0000-7000-8000-000000120a01', now(), '019a0000-0000-7000-8000-000000120a01');

create function pg_temp.allocate(p_amount bigint) returns void language plpgsql as $f$
begin
  insert into public.allowance_allocations
    (id, user_id, reserve_id, investment_movement_id, amount_cents, allocated_on,
     created_at, created_by, updated_at, updated_by)
  values (gen_random_uuid(), '019a0000-0000-7000-8000-000000120a01',
          '019a0000-0000-7000-8000-000000120e01', '019a0000-0000-7000-8000-000000120f01',
          p_amount, '2031-03-11', now(), '019a0000-0000-7000-8000-000000120a01',
          now(), '019a0000-0000-7000-8000-000000120a01');
  set constraints all immediate;
  set constraints all deferred;
end;
$f$;

select lives_ok($$ select pg_temp.allocate(6000) $$, 'destinar parte do aporte');
select throws_ok(
  $$ select pg_temp.allocate(4001) $$,
  'P0001', 'ALLOWANCE_ALLOCATION_INVALID',
  'as destinações não passam do aporte'
);

select * from finish();
rollback;
