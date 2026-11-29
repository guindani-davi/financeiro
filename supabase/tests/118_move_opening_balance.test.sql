-- Recuar o saldo inicial: a data volta e o valor desconta o que entrou no meio; o saldo não muda.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000118a01', 'Ana', 'ana-118@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_cents, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000118d01', '019a0000-0000-7000-8000-000000118a01',
        '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta 118', 100000, '2031-11-24',
        now(), '019a0000-0000-7000-8000-000000118a01', now(), '019a0000-0000-7000-8000-000000118a01');

-- Já no saldo inicial: compra de 30,08 no dia 24 e Pix recebido de 200 no dia 10. Depois: 50 no dia 25.
insert into public.transactions
  (id, account_id, transaction_date, reference_month, amount_cents, type, original_description,
   description, created_at, created_by, updated_at, updated_by)
values
  (gen_random_uuid(), '019a0000-0000-7000-8000-000000118d01', '2031-11-24', '2031-11-01', -3008,
   'adjustment', 'x', 'x', now(), '019a0000-0000-7000-8000-000000118a01', now(), '019a0000-0000-7000-8000-000000118a01'),
  (gen_random_uuid(), '019a0000-0000-7000-8000-000000118d01', '2031-11-10', '2031-11-01', 20000,
   'adjustment', 'x', 'x', now(), '019a0000-0000-7000-8000-000000118a01', now(), '019a0000-0000-7000-8000-000000118a01'),
  (gen_random_uuid(), '019a0000-0000-7000-8000-000000118d01', '2031-11-25', '2031-11-01', -5000,
   'adjustment', 'x', 'x', now(), '019a0000-0000-7000-8000-000000118a01', now(), '019a0000-0000-7000-8000-000000118a01');

set local role service_role;

select throws_ok(
  $$ select public.move_opening_balance('019a0000-0000-7000-8000-000000118d01', '2031-11-24',
       '2031-11-24', jsonb_build_object('at', now(), 'by', '019a0000-0000-7000-8000-000000118a01')) $$,
  'P0001', 'OPENING_BALANCE_DATE_INVALID',
  'só recua'
);

select is(
  public.move_opening_balance('019a0000-0000-7000-8000-000000118d01', '2031-11-24', '2031-10-31',
    jsonb_build_object('at', now(), 'by', '019a0000-0000-7000-8000-000000118a01')),
  100000::bigint - (20000 - 3008),
  'o saldo inicial desconta o que entrou entre as datas'
);

select is(
  (select balance_cents from public.get_account_balances()
    where account_id = '019a0000-0000-7000-8000-000000118d01'),
  -- Antes: 100000 + só o dia 25 (−5000). Depois: o mesmo.
  95000::bigint,
  'o saldo de hoje não muda'
);

select is(
  public.move_opening_balance('019a0000-0000-7000-8000-000000118d01', '2031-11-24', '2031-10-01',
    jsonb_build_object('at', now(), 'by', '019a0000-0000-7000-8000-000000118a01')),
  null,
  'com a data já mudada, nada acontece (versão antiga)'
);

select * from finish();
rollback;
