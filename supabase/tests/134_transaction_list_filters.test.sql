-- Lista de lançamentos (UC-16): filtros de categoria, faixa de valor e pessoa, e a soma do
-- resultado, com a privacidade da mesada (UC-17).
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000134a01', 'Ana', 'ana-134@example.com', 'x', now(), now()),
  ('019a0000-0000-7000-8000-000000134a02', 'Bia', 'bia-134@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_cents, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000134c01', '019a0000-0000-7000-8000-000000134a01',
   '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta Ana 134', 0, '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000134a01', now(), '019a0000-0000-7000-8000-000000134a01'),
  ('019a0000-0000-7000-8000-000000134c02', null,
   '019ab000-0000-7000-8000-000000000006', 'checking', 'Conta casal 134', 0, '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000134a01', now(), '019a0000-0000-7000-8000-000000134a01');

insert into public.people (id, name, created_at, created_by, updated_at, updated_by) values
  ('019a0000-0000-7000-8000-000000134f01', 'Mario 134', now(),
   '019a0000-0000-7000-8000-000000134a01', now(), '019a0000-0000-7000-8000-000000134a01');

-- Cria uma despesa com um item (e a parte de uma pessoa, se houver) e força as checagens
-- adiadas, como o commit faria.
create function pg_temp.expense(
  p_id text, p_account text, p_subcategory text, p_cents bigint, p_person text default null
)
returns void language plpgsql as $f$
declare
  v_item text := replace(p_id, '134e', '134b');
begin
  perform public.create_transaction_with_items(
    jsonb_build_object(
      'id', p_id, 'account_id', p_account, 'transaction_date', '2031-02-10',
      'reference_month', '2031-02-01', 'amount_cents', -p_cents, 'type', 'expense',
      'description', 'Teste 134',
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000134a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000134a01'),
    jsonb_build_array(jsonb_build_object(
      'id', v_item, 'transaction_id', p_id,
      'subcategory_id', (select s.id from public.subcategories s where s.name = p_subcategory),
      'amount_cents', p_cents,
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000134a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000134a01',
      'shares', case when p_person is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object(
        'id', replace(p_id, '134e', '134d'), 'person_id', p_person,
        'expected_amount_cents', p_cents / 2)) end)));
  set constraints all immediate;
  set constraints all deferred;
end;
$f$;

select pg_temp.expense('019a0000-0000-7000-8000-000000134e01', '019a0000-0000-7000-8000-000000134c01',
                       'Mercado', 10000, '019a0000-0000-7000-8000-000000134f01');
select pg_temp.expense('019a0000-0000-7000-8000-000000134e02', '019a0000-0000-7000-8000-000000134c02',
                       'Gasolina', 3000);
select pg_temp.expense('019a0000-0000-7000-8000-000000134e03', '019a0000-0000-7000-8000-000000134c01',
                       'Mesada básica', 2000);
select pg_temp.expense('019a0000-0000-7000-8000-000000134e04', '019a0000-0000-7000-8000-000000134c02',
                       'Restaurante', 500);

create function pg_temp.ids(p_viewer text, p_filters jsonb)
returns setof text language sql as $f$
  select jsonb_array_elements(public.list_transactions(
           p_viewer::uuid, p_filters || '{"referenceMonth": "2031-02-01"}', 1, 50) -> 'items') ->> 'id'
   order by 1
$f$;

select results_eq(
  $$ select pg_temp.ids('019a0000-0000-7000-8000-000000134a01',
       jsonb_build_object('categoryId', (select id from public.categories where name = 'Alimentação'))) $$,
  $$ values ('019a0000-0000-7000-8000-000000134e01'), ('019a0000-0000-7000-8000-000000134e04') $$,
  'categoria: os lançamentos com algum item numa subcategoria dela'
);

select results_eq(
  $$ select pg_temp.ids('019a0000-0000-7000-8000-000000134a01',
       '{"amountMinCents": 2500, "amountMaxCents": 10000}') $$,
  $$ values ('019a0000-0000-7000-8000-000000134e01'), ('019a0000-0000-7000-8000-000000134e02') $$,
  'faixa de valor: pelo valor sem sinal, com os dois limites incluídos'
);

select results_eq(
  $$ select pg_temp.ids('019a0000-0000-7000-8000-000000134a01', '{"amountMinCents": 2500}') $$,
  $$ values ('019a0000-0000-7000-8000-000000134e01'), ('019a0000-0000-7000-8000-000000134e02') $$,
  'faixa de valor: só o mínimo'
);

select results_eq(
  $$ select pg_temp.ids('019a0000-0000-7000-8000-000000134a02',
       '{"personId": "019a0000-0000-7000-8000-000000134f01"}') $$,
  $$ values ('019a0000-0000-7000-8000-000000134e01') $$,
  'pessoa: os lançamentos em que o Mario tem parte'
);

select is(
  (public.list_transactions('019a0000-0000-7000-8000-000000134a02',
     jsonb_build_object('referenceMonth', '2031-02-01',
       'categoryId', (select id from public.categories where name = 'Mesada')), 1, 50) ->> 'total')::int,
  0,
  'categoria privada: nada da mesada da Ana para a Bia'
);

select is(
  (public.list_transactions('019a0000-0000-7000-8000-000000134a01',
     '{"referenceMonth": "2031-02-01"}', 1, 2) ->> 'sum_cents')::bigint,
  -15500::bigint,
  'soma: tudo o que o filtro encontrou, não só a página'
);

select is(
  (public.list_transactions('019a0000-0000-7000-8000-000000134a01',
     jsonb_build_object('referenceMonth', '2031-02-01',
       'categoryId', (select id from public.categories where name = 'Alimentação')), 1, 50)
   ->> 'sum_cents')::bigint,
  -10500::bigint,
  'soma: com o filtro de categoria'
);

select * from finish();
rollback;
