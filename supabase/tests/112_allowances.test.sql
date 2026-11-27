-- Mesadas: versões e o gasto por pessoa (só itens privados, nas contas dela).
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000112a01', 'Ana', 'ana-112@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000112d01', '019a0000-0000-7000-8000-000000112a01',
        '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta Ana 112', '2030-01-01',
        now(), '019a0000-0000-7000-8000-000000112a01', now(), '019a0000-0000-7000-8000-000000112a01');

create function pg_temp.expense(p_id uuid, p_items jsonb, p_total bigint) returns void
language plpgsql as $f$
begin
  perform public.create_transaction_with_items(
    jsonb_build_object(
      'id', p_id, 'account_id', '019a0000-0000-7000-8000-000000112d01', 'transaction_date', '2030-03-10',
      'reference_month', '2030-03-01', 'amount_cents', -p_total, 'type', 'expense',
      'original_description', 'Teste', 'description', 'Teste',
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000112a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000112a01'),
    (select jsonb_agg(jsonb_build_object(
       'id', gen_random_uuid(), 'transaction_id', p_id,
       'subcategory_id', (select s.id from public.subcategories s where s.name = x ->> 'sub' limit 1),
       'amount_cents', (x ->> 'cents')::bigint,
       'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000112a01',
       'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000112a01'))
       from jsonb_array_elements(p_items) x));
  set constraints all immediate;
  set constraints all deferred;
end;
$f$;
grant execute on function pg_temp.expense(uuid, jsonb, bigint) to service_role;

set local role service_role;

insert into public.allowances
  (id, user_id, kind, amount_cents, valid_from, created_at, created_by, updated_at, updated_by)
values (gen_random_uuid(), '019a0000-0000-7000-8000-000000112a01', 'basic', 50000, '2030-01-01',
        now(), '019a0000-0000-7000-8000-000000112a01', now(), '019a0000-0000-7000-8000-000000112a01');

select throws_ok(
  $$ insert into public.allowances
       (id, user_id, kind, amount_cents, valid_from, created_at, created_by, updated_at, updated_by)
     values (gen_random_uuid(), '019a0000-0000-7000-8000-000000112a01', 'basic', 60000, '2030-01-01',
             now(), '019a0000-0000-7000-8000-000000112a01', now(), '019a0000-0000-7000-8000-000000112a01') $$,
  '23505', null,
  'uma versão por pessoa, tipo e mês'
);

select throws_ok(
  $$ insert into public.allowances
       (id, user_id, kind, amount_cents, valid_from, created_at, created_by, updated_at, updated_by)
     values (gen_random_uuid(), '019a0000-0000-7000-8000-000000112a01', 'extra', 10000, '2030-01-15',
             now(), '019a0000-0000-7000-8000-000000112a01', now(), '019a0000-0000-7000-8000-000000112a01') $$,
  '23514', null,
  'vigência sempre no dia 1'
);

-- Mercado misto (parte mesada) e um cinema só de mesada.
select pg_temp.expense('019a0000-0000-7000-8000-000000112e01',
  '[{"sub": "Mercado", "cents": 10000}, {"sub": "Mesada básica", "cents": 3000}]', 13000);
select pg_temp.expense('019a0000-0000-7000-8000-000000112e02',
  '[{"sub": "Mesada extra", "cents": 2000}]', 2000);

select results_eq(
  $$ select subcategory_name, total_cents from public.get_allowance_spending('2030-03-01', '2030-03-01')
      where owner_id = '019a0000-0000-7000-8000-000000112a01' order by subcategory_name $$,
  $$ values ('Mesada básica', 3000::bigint), ('Mesada extra', 2000::bigint) $$,
  'só os itens privados, por subcategoria'
);

select is_empty(
  $$ select 1 from public.get_allowance_spending('2030-04-01', '2030-12-01')
      where owner_id = '019a0000-0000-7000-8000-000000112a01' $$,
  'respeita o intervalo de competência'
);

select * from finish();
rollback;
