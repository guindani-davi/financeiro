-- Compra parcelada: toda parcela diz de que compra é (installment_group_id), e só parcela tem.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000133a01', 'Davi', 'davi-133@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_date, closing_day, due_day,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000133d01', '019a0000-0000-7000-8000-000000133a01',
   '019ab000-0000-7000-8000-000000000002', 'credit_card', 'Cartão do Davi', '2031-01-01', 1, 8,
   now(), '019a0000-0000-7000-8000-000000133a01', now(), '019a0000-0000-7000-8000-000000133a01');

create function pg_temp.parcel(p_id uuid, p_group uuid, p_number smallint, p_count smallint)
returns void language plpgsql as $f$
begin
  insert into public.transactions
    (id, account_id, transaction_date, reference_month, amount_cents, type, description,
     installment_number, installment_count, purchase_date, installment_group_id,
     created_at, created_by, updated_at, updated_by)
  values (p_id, '019a0000-0000-7000-8000-000000133d01', '2031-02-10', '2031-03-01', -1000,
          'expense', 'Compra', p_number, p_count, '2031-02-10', p_group,
          now(), '019a0000-0000-7000-8000-000000133a01', now(), '019a0000-0000-7000-8000-000000133a01');
end;
$f$;

select lives_ok(
  $$ select pg_temp.parcel('019a0000-0000-7000-8000-000000133e01',
                           '019a0000-0000-7000-8000-000000133e01', 1::smallint, 3::smallint) $$,
  'parcela com o identificador da compra é aceita'
);

select throws_ok(
  $$ select pg_temp.parcel('019a0000-0000-7000-8000-000000133e02', null, 1::smallint, 3::smallint) $$,
  '23514', null,
  'parcela sem o identificador da compra é recusada'
);

select throws_ok(
  $$ select pg_temp.parcel('019a0000-0000-7000-8000-000000133e03',
                           '019a0000-0000-7000-8000-000000133e03', null, null) $$,
  '23514', null,
  'lançamento fora de parcelamento não tem identificador de compra'
);

select * from finish();
rollback;
