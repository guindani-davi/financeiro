-- Benefícios: os totais do mês separam o que passou por contas de benefício (UC-45).
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000117a01', 'Josy', 'josy-117@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000117d01', '019a0000-0000-7000-8000-000000117a01',
   '019ab000-0000-7000-8000-000000000002', 'benefit', 'Caju 117', '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000117a01', now(), '019a0000-0000-7000-8000-000000117a01'),
  ('019a0000-0000-7000-8000-000000117d02', '019a0000-0000-7000-8000-000000117a01',
   '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta 117', '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000117a01', now(), '019a0000-0000-7000-8000-000000117a01');

-- Transação de um item, sem partes.
create function pg_temp.tx(p_account uuid, p_type text, p_sub text, p_amount bigint)
returns void language plpgsql as $f$
declare
  v_id uuid := gen_random_uuid();
begin
  perform public.create_transaction_with_items(
    jsonb_build_object(
      'id', v_id, 'account_id', p_account, 'transaction_date', '2031-05-10',
      'reference_month', '2031-05-01',
      'amount_cents', case when p_type = 'expense' then -p_amount else p_amount end, 'type', p_type,
      'original_description', 'Teste', 'description', 'Teste',
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000117a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000117a01'),
    jsonb_build_array(jsonb_build_object(
      'id', gen_random_uuid(), 'transaction_id', v_id,
      'subcategory_id', (select s.id from public.subcategories s where s.name = p_sub limit 1),
      'amount_cents', p_amount,
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000117a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000117a01',
      'shares', '[]'::jsonb)));
end;
$f$;

select pg_temp.tx('019a0000-0000-7000-8000-000000117d01', 'income', 'Caju', 200000);
select pg_temp.tx('019a0000-0000-7000-8000-000000117d01', 'expense', 'Mercado', 150000);
select pg_temp.tx('019a0000-0000-7000-8000-000000117d02', 'expense', 'Mercado', 30000);

set local role service_role;

select results_eq(
  $$ select subcategory_name, is_benefit, total_cents from public.get_month_totals('2031-05-01')
      where owner_id = '019a0000-0000-7000-8000-000000117a01' and kind = 'expense'
      order by is_benefit desc $$,
  $$ values ('Mercado', true, 150000::bigint), ('Mercado', false, 30000::bigint) $$,
  'a despesa da mesma subcategoria sai separada: benefício e bolso'
);

select results_eq(
  $$ select subcategory_name, is_benefit, total_cents from public.get_month_totals('2031-05-01')
      where owner_id = '019a0000-0000-7000-8000-000000117a01' and kind = 'income' $$,
  $$ values ('Caju', true, 200000::bigint) $$,
  'o crédito do Caju é receita de benefício'
);

select * from finish();
rollback;
