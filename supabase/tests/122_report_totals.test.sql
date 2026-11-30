-- Totais dos relatórios (UC-61, G36): intervalo de competências, parte do casal líquida da
-- divisão, arquivados e transferências fora, mês, conta e dono em cada linha.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000122a01', 'Ana', 'ana-122@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_cents, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000122c01', '019a0000-0000-7000-8000-000000122a01',
   '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta Ana 122', 0, '2032-01-01',
   now(), '019a0000-0000-7000-8000-000000122a01', now(), '019a0000-0000-7000-8000-000000122a01'),
  ('019a0000-0000-7000-8000-000000122c02', null,
   '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta casal 122', 0, '2032-01-01',
   now(), '019a0000-0000-7000-8000-000000122a01', now(), '019a0000-0000-7000-8000-000000122a01');

insert into public.people (id, name, created_at, created_by, updated_at, updated_by) values
  ('019a0000-0000-7000-8000-000000122b01', 'Pai 122',
   now(), '019a0000-0000-7000-8000-000000122a01', now(), '019a0000-0000-7000-8000-000000122a01');

create function pg_temp.add(p_id text, p_account text, p_type text, p_amount bigint,
                            p_month text, p_sub text, p_archived boolean default false)
returns void language plpgsql as $f$
begin
  insert into public.transactions
    (id, account_id, transaction_date, reference_month, amount_cents, type, original_description,
     description, archived_at, created_at, created_by, updated_at, updated_by)
  values (p_id::uuid, p_account::uuid, p_month::date, p_month::date, p_amount,
          p_type::public.transaction_type, 'x', 'x', case when p_archived then now() end,
          now(), '019a0000-0000-7000-8000-000000122a01', now(), '019a0000-0000-7000-8000-000000122a01');
  insert into public.transaction_items
    (id, transaction_id, subcategory_id, amount_cents, created_at, created_by, updated_at, updated_by)
  values (('019a0000-0000-7000-8000-0000001229' || right(p_id, 2))::uuid, p_id::uuid,
          (select id from public.subcategories where name = p_sub limit 1), abs(p_amount),
          now(), '019a0000-0000-7000-8000-000000122a01', now(), '019a0000-0000-7000-8000-000000122a01');
end;
$f$;

-- Janeiro: mercado de 300 na conta da Ana, dividido com o Pai (100 dele) e um arquivado.
select pg_temp.add('019a0000-0000-7000-8000-000000122e01', '019a0000-0000-7000-8000-000000122c01',
                   'expense', -30000, '2032-01-01', 'Mercado');
insert into public.split_shares
  (id, transaction_item_id, person_id, expected_amount_cents, created_at, created_by, updated_at, updated_by)
values (gen_random_uuid(), '019a0000-0000-7000-8000-000000122901',
        '019a0000-0000-7000-8000-000000122b01', 10000,
        now(), '019a0000-0000-7000-8000-000000122a01', now(), '019a0000-0000-7000-8000-000000122a01');
select pg_temp.add('019a0000-0000-7000-8000-000000122e02', '019a0000-0000-7000-8000-000000122c01',
                   'expense', -9999, '2032-01-01', 'Mercado', true);
-- Fevereiro: salário na conta da Ana e luz na conta do casal. Março: fora do intervalo.
select pg_temp.add('019a0000-0000-7000-8000-000000122e03', '019a0000-0000-7000-8000-000000122c01',
                   'income', 500000, '2032-02-01', 'Salário Davi');
select pg_temp.add('019a0000-0000-7000-8000-000000122e04', '019a0000-0000-7000-8000-000000122c02',
                   'expense', -15000, '2032-02-01', 'Luz');
select pg_temp.add('019a0000-0000-7000-8000-000000122e05', '019a0000-0000-7000-8000-000000122c02',
                   'expense', -7000, '2032-03-01', 'Luz');
set constraints all immediate;

set local role service_role;

select results_eq(
  $$ select reference_month, subcategory_name, owner_id, account_id, total_cents
       from public.get_report_totals('2032-01-01', '2032-02-01')
      where kind = 'expense' and account_id::text like '019a0000-0000-7000-8000-000000122c%' $$,
  $$ values ('2032-01-01'::date, 'Mercado'::text, '019a0000-0000-7000-8000-000000122a01'::uuid,
             '019a0000-0000-7000-8000-000000122c01'::uuid, 20000::bigint),
            ('2032-02-01'::date, 'Luz'::text, null::uuid,
             '019a0000-0000-7000-8000-000000122c02'::uuid, 15000::bigint) $$,
  'despesas por mês, conta e dono: a parte do casal (sem a do Pai), sem arquivados nem fora do período'
);

select is(
  (select total_cents from public.get_report_totals('2032-01-01', '2032-02-01')
    where kind = 'income' and account_id = '019a0000-0000-7000-8000-000000122c01'),
  500000::bigint,
  'receitas no intervalo'
);

select is(
  (select sum(total_cents)::bigint from public.get_report_totals('2032-03-01', '2032-03-01')
    where account_id::text like '019a0000-0000-7000-8000-000000122c%'),
  7000::bigint,
  'um mês só'
);

select is(
  (select sum(total_cents)::bigint from public.get_report_totals('2032-02-01', '2032-02-01')
    where account_id::text like '019a0000-0000-7000-8000-000000122c%' and kind = 'expense'),
  (select sum(total_cents)::bigint from public.get_month_totals('2032-02-01')
    where kind = 'expense' and owner_id is null and subcategory_name = 'Luz'),
  'mesma base do painel (get_month_totals)'
);

select * from finish();
rollback;
