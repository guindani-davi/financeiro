-- Histórico no registro (UC-63): o próprio registro e os filhos pela coluna do pai, do mais
-- recente ao mais antigo, com o limite.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000123a01', 'Ana', 'ana-123@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_cents, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000123c01', null, '019ab000-0000-7000-8000-000000000002',
   'checking', 'Conta 123', 0, '2035-01-01',
   now(), '019a0000-0000-7000-8000-000000123a01', now(), '019a0000-0000-7000-8000-000000123a01');

insert into public.transactions
  (id, account_id, transaction_date, reference_month, amount_cents, type, original_description,
   description, created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000123e01', '019a0000-0000-7000-8000-000000123c01',
        '2035-01-05', '2035-01-01', -1000, 'expense', 'x', 'Antes',
        now(), '019a0000-0000-7000-8000-000000123a01', now(), '019a0000-0000-7000-8000-000000123a01');
insert into public.transaction_items
  (id, transaction_id, subcategory_id, amount_cents, created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000123f01', '019a0000-0000-7000-8000-000000123e01',
        (select id from public.subcategories where name = 'Mercado' limit 1), 1000,
        now(), '019a0000-0000-7000-8000-000000123a01', now(), '019a0000-0000-7000-8000-000000123a01');
set constraints all immediate;
update public.transactions set description = 'Depois', updated_at = now() + interval '1 second'
 where id = '019a0000-0000-7000-8000-000000123e01';
-- Arquivado o lançamento, o item sai: o histórico continua achando o item pelo pai.
update public.transactions set archived_at = now(), updated_at = now() + interval '2 seconds'
 where id = '019a0000-0000-7000-8000-000000123e01';
delete from public.transaction_items where id = '019a0000-0000-7000-8000-000000123f01';

set local role service_role;

select results_eq(
  $$ select table_name, operation
       from public.get_record_history(
         '[{"table_name": "transactions", "id": "019a0000-0000-7000-8000-000000123e01"},
           {"table_name": "transaction_items", "parent": "transaction_id",
            "id": "019a0000-0000-7000-8000-000000123e01"}]') $$,
  $$ values ('transaction_items'::text, 'delete'::text),
            ('transactions'::text, 'update'::text),
            ('transactions'::text, 'update'::text),
            ('transaction_items'::text, 'insert'::text),
            ('transactions'::text, 'insert'::text) $$,
  'o registro e os filhos (inclusive o excluído), do mais recente ao mais antigo'
);

select is(
  (select count(*)::int from public.get_record_history(
     '[{"table_name": "transactions", "id": "019a0000-0000-7000-8000-000000123e01"}]', 1)),
  1,
  'respeita o limite'
);

select is(
  (select count(*)::int from public.get_record_history(
     '[{"table_name": "accounts", "id": "019a0000-0000-7000-8000-000000123e01"}]')),
  0,
  'só a tabela pedida'
);

select * from finish();
rollback;
