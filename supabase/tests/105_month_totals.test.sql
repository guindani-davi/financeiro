-- Totais do painel (UC-60): só despesa e receita ativas da competência, por subcategoria e dono.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000105a01', 'Ana', 'ana-105@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_cents, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000105c01', '019a0000-0000-7000-8000-000000105a01',
   '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta 105', 0, '2026-01-01',
   now(), '019a0000-0000-7000-8000-000000105a01', now(), '019a0000-0000-7000-8000-000000105a01');

create function pg_temp.add(p_id text, p_type text, p_amount bigint, p_month text, p_subs text[], p_archived boolean default false)
returns void language plpgsql as $f$
declare
  sub text;
  item_amount bigint := abs(p_amount) / array_length(p_subs, 1);
  n integer := 0;
begin
  insert into public.transactions
    (id, account_id, transaction_date, reference_month, amount_cents, type, original_description,
     description, archived_at, created_at, created_by, updated_at, updated_by)
  values (p_id::uuid, '019a0000-0000-7000-8000-000000105c01', p_month::date, p_month::date, p_amount,
          p_type::public.transaction_type, 'x', 'x', case when p_archived then now() end,
          now(), '019a0000-0000-7000-8000-000000105a01', now(), '019a0000-0000-7000-8000-000000105a01');
  foreach sub in array p_subs loop
    n := n + 1;
    insert into public.transaction_items
      (id, transaction_id, subcategory_id, amount_cents, created_at, created_by, updated_at, updated_by)
    values (gen_random_uuid(), p_id::uuid, (select id from public.subcategories where name = sub limit 1),
            item_amount, now(), '019a0000-0000-7000-8000-000000105a01', now(), '019a0000-0000-7000-8000-000000105a01');
  end loop;
end;
$f$;

-- Mês de teste longe dos outros testes: 2030-05.
select pg_temp.add('019a0000-0000-7000-8000-000000105e01', 'expense', -20000, '2030-05-01', array['Mercado', 'Mesada básica']);
select pg_temp.add('019a0000-0000-7000-8000-000000105e02', 'income', 500000, '2030-05-01', array['Salário Davi']);
select pg_temp.add('019a0000-0000-7000-8000-000000105e03', 'expense', -9999, '2030-05-01', array['Mercado'], true);
select pg_temp.add('019a0000-0000-7000-8000-000000105e04', 'expense', -7000, '2030-06-01', array['Mercado']);
set constraints all immediate;

select results_eq(
  $$ select subcategory_name, is_private, total_cents from public.get_month_totals('2030-05-01')
     where kind = 'expense' order by subcategory_name $$,
  $$ values ('Mercado'::text, false, 10000::bigint), ('Mesada básica'::text, true, 10000::bigint) $$,
  'despesas da competência por subcategoria, com a marcação de privada'
);

select results_eq(
  $$ select total_cents from public.get_month_totals('2030-05-01') where kind = 'income' $$,
  $$ values (500000::bigint) $$,
  'receitas da competência'
);

select is(
  (select owner_id from public.get_month_totals('2030-05-01') limit 1),
  '019a0000-0000-7000-8000-000000105a01'::uuid,
  'cada linha traz o dono da conta (para juntar a mesada de cada um)'
);

select is(
  (select count(*)::int from public.get_month_totals('2030-05-01') where total_cents = 9999),
  0,
  'transação arquivada e de outra competência ficam de fora'
);

select * from finish();
rollback;
