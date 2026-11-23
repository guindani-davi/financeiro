-- Transferências: as duas pontas juntas (UC-14, 04 seção 14.4).
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000102a01', 'Ana', 'ana-102@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_cents, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000102c01', '019a0000-0000-7000-8000-000000102a01',
   '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta 102 A', 10000, '2026-11-01',
   now(), '019a0000-0000-7000-8000-000000102a01', now(), '019a0000-0000-7000-8000-000000102a01'),
  ('019a0000-0000-7000-8000-000000102c02', null,
   '019ab000-0000-7000-8000-000000000006', 'checking', 'Conta 102 B', 0, '2026-11-01',
   now(), '019a0000-0000-7000-8000-000000102a01', now(), '019a0000-0000-7000-8000-000000102a01');

create function pg_temp.leg(p_id text, p_account text, p_amount bigint, p_date text default '2026-11-10')
returns jsonb language sql as $$
  select jsonb_build_object(
    'id', p_id, 'account_id', p_account, 'transaction_date', p_date,
    'reference_month', '2026-11-01', 'amount_cents', p_amount, 'type', 'transfer',
    'transfer_id', '019a0000-0000-7000-8000-000000102d01',
    'original_description', 'Pix', 'description', 'Pix',
    'created_at', '2026-11-10T12:00:00Z', 'created_by', '019a0000-0000-7000-8000-000000102a01',
    'updated_at', '2026-11-10T12:00:00Z', 'updated_by', '019a0000-0000-7000-8000-000000102a01')
$$;

-- Os triggers são adiados: os wrappers forçam a checagem, como o commit faria.
create function pg_temp.create_transfer(p_out jsonb, p_in jsonb)
returns uuid language plpgsql as $f$
declare created uuid;
begin
  created := public.create_transfer(p_out, p_in);
  set constraints all immediate;
  set constraints all deferred;
  return created;
end;
$f$;

create function pg_temp.update_transfer(p_out jsonb, p_in jsonb, p_expected timestamptz)
returns boolean language plpgsql as $f$
declare updated boolean;
begin
  updated := public.update_transfer(p_out, p_in, p_expected);
  set constraints all immediate;
  set constraints all deferred;
  return updated;
end;
$f$;

grant execute on function pg_temp.leg(text, text, bigint, text) to service_role;
grant execute on function pg_temp.create_transfer(jsonb, jsonb) to service_role;
grant execute on function pg_temp.update_transfer(jsonb, jsonb, timestamptz) to service_role;

set local role service_role;

select throws_ok(
  $$ select pg_temp.create_transfer(
       pg_temp.leg('019a0000-0000-7000-8000-000000102e01', '019a0000-0000-7000-8000-000000102c01', -500),
       pg_temp.leg('019a0000-0000-7000-8000-000000102e02', '019a0000-0000-7000-8000-000000102c02', 400)) $$,
  'P0001', 'TRANSFER_LEGS_INVALID',
  'valores que não se anulam são recusados'
);

select throws_ok(
  $$ select pg_temp.create_transfer(
       pg_temp.leg('019a0000-0000-7000-8000-000000102e01', '019a0000-0000-7000-8000-000000102c01', -500),
       pg_temp.leg('019a0000-0000-7000-8000-000000102e02', '019a0000-0000-7000-8000-000000102c01', 500)) $$,
  'P0001', 'TRANSFER_LEGS_INVALID',
  'as duas pontas na mesma conta são recusadas'
);

select throws_ok(
  $$ select pg_temp.create_transfer(
       pg_temp.leg('019a0000-0000-7000-8000-000000102e01', '019a0000-0000-7000-8000-000000102c01', -500),
       pg_temp.leg('019a0000-0000-7000-8000-000000102e02', '019a0000-0000-7000-8000-000000102c02', 500, '2026-11-11')) $$,
  'P0001', 'TRANSFER_LEGS_INVALID',
  'pontas em datas diferentes são recusadas'
);

select lives_ok(
  $$ select pg_temp.create_transfer(
       pg_temp.leg('019a0000-0000-7000-8000-000000102e01', '019a0000-0000-7000-8000-000000102c01', -500),
       pg_temp.leg('019a0000-0000-7000-8000-000000102e02', '019a0000-0000-7000-8000-000000102c02', 500)) $$,
  'cria as duas pontas'
);

select results_eq(
  $$ select balance_cents from public.get_account_balances()
     where account_id in ('019a0000-0000-7000-8000-000000102c01', '019a0000-0000-7000-8000-000000102c02')
     order by account_id $$,
  $$ values (9500::bigint), (500::bigint) $$,
  'o dinheiro sai de uma conta e entra na outra'
);

select is(
  pg_temp.update_transfer(
    pg_temp.leg('019a0000-0000-7000-8000-000000102e01', '019a0000-0000-7000-8000-000000102c01', -800)
      || jsonb_build_object('updated_at', '2026-11-11T12:00:00Z'),
    pg_temp.leg('019a0000-0000-7000-8000-000000102e02', '019a0000-0000-7000-8000-000000102c02', 800)
      || jsonb_build_object('updated_at', '2026-11-11T12:00:00Z'),
    '2026-11-10T12:00:00Z'),
  true,
  'edita as duas pontas juntas'
);

select is(
  pg_temp.update_transfer(
    pg_temp.leg('019a0000-0000-7000-8000-000000102e01', '019a0000-0000-7000-8000-000000102c01', -900),
    pg_temp.leg('019a0000-0000-7000-8000-000000102e02', '019a0000-0000-7000-8000-000000102c02', 900),
    '2026-11-10T12:00:00Z'),
  false,
  'updated_at antigo devolve false (conflito)'
);

reset role;
update public.transactions
   set archived_at = now(), updated_at = now()
 where transfer_id = '019a0000-0000-7000-8000-000000102d01';
select lives_ok(
  $$ set constraints all immediate $$,
  'arquivar as duas pontas juntas é aceito'
);

select * from finish();
rollback;
