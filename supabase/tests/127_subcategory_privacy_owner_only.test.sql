-- G39: cada um só muda a marcação de privada de subcategoria sem lançamentos da outra pessoa.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000127a01', 'Ana', 'ana-127@example.com', 'x', now(), now()),
  ('019a0000-0000-7000-8000-000000127a02', 'Bia', 'bia-127@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000127d01', '019a0000-0000-7000-8000-000000127a01',
        '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta Ana 127', '2031-01-01',
        now(), '019a0000-0000-7000-8000-000000127a01', now(), '019a0000-0000-7000-8000-000000127a01');

insert into public.subcategories (id, category_id, name, is_private, created_at, updated_at)
select v.id, (select category_id from public.subcategories where name = 'Mesada básica' limit 1),
       v.name, v.is_private, now(), now()
  from (values ('019a0000-0000-7000-8000-000000127c01'::uuid, 'Teste 127 privada', true),
               ('019a0000-0000-7000-8000-000000127c02'::uuid, 'Teste 127 pública', false),
               ('019a0000-0000-7000-8000-000000127c03'::uuid, 'Teste 127 vazia', true)) v(id, name, is_private);

-- Um lançamento da Ana em cada uma das duas primeiras.
create function pg_temp.expense(p_id uuid, p_sub uuid) returns void language plpgsql as $f$
begin
  perform public.create_transaction_with_items(
    jsonb_build_object(
      'id', p_id, 'account_id', '019a0000-0000-7000-8000-000000127d01',
      'transaction_date', '2031-02-10', 'reference_month', '2031-02-01',
      'amount_cents', -1000, 'type', 'expense', 'description', 'Compra 127',
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000127a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000127a01'),
    jsonb_build_array(jsonb_build_object(
      'id', gen_random_uuid(), 'transaction_id', p_id, 'subcategory_id', p_sub,
      'amount_cents', 1000,
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000127a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000127a01')));
  set constraints all immediate;
  set constraints all deferred;
end;
$f$;
grant execute on function pg_temp.expense(uuid, uuid) to service_role;

set local role service_role;

select pg_temp.expense('019a0000-0000-7000-8000-000000127e01', '019a0000-0000-7000-8000-000000127c01');
select pg_temp.expense('019a0000-0000-7000-8000-000000127e02', '019a0000-0000-7000-8000-000000127c02');

select throws_ok(
  $$ update public.subcategories set is_private = false, updated_by = '019a0000-0000-7000-8000-000000127a02'
      where id = '019a0000-0000-7000-8000-000000127c01' $$,
  'P0001', 'SUBCATEGORY_USED_BY_OTHER_OWNER',
  'a Bia não desmarca a privada com lançamento da Ana'
);

select throws_ok(
  $$ update public.subcategories set is_private = true, updated_by = '019a0000-0000-7000-8000-000000127a02'
      where id = '019a0000-0000-7000-8000-000000127c02' $$,
  'P0001', 'SUBCATEGORY_USED_BY_OTHER_OWNER',
  'a Bia não marca como privada com lançamento da Ana'
);

select lives_ok(
  $$ update public.subcategories set name = 'Teste 127 renomeada', updated_by = '019a0000-0000-7000-8000-000000127a02'
      where id = '019a0000-0000-7000-8000-000000127c01' $$,
  'outras mudanças da Bia continuam permitidas'
);

select lives_ok(
  $$ update public.subcategories set is_private = false, updated_by = '019a0000-0000-7000-8000-000000127a01'
      where id = '019a0000-0000-7000-8000-000000127c01' $$,
  'a Ana muda a marcação quando só ela tem lançamentos'
);

select lives_ok(
  $$ update public.subcategories set is_private = false, updated_by = '019a0000-0000-7000-8000-000000127a02'
      where id = '019a0000-0000-7000-8000-000000127c03' $$,
  'sem lançamentos de ninguém, qualquer um muda'
);

update public.transactions set archived_at = now() where id = '019a0000-0000-7000-8000-000000127e02';
select lives_ok(
  $$ update public.subcategories set is_private = true, updated_by = '019a0000-0000-7000-8000-000000127a02'
      where id = '019a0000-0000-7000-8000-000000127c02' $$,
  'lançamento arquivado da outra pessoa não trava'
);

select * from finish();
rollback;
