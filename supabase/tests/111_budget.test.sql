-- Orçamento: só categoria de despesa (e não a da mesada), versões e ajuste do mês.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000111a01', 'Ana', 'ana-111@example.com', 'x', now(), now());

create function pg_temp.category(p_name text) returns uuid language sql as $f$
  select id from public.categories where name = p_name limit 1
$f$;

create function pg_temp.line(p_category text, p_amount bigint, p_emergency bigint, p_from date)
returns void language sql as $f$
  insert into public.budget_lines
    (id, category_id, amount_cents, emergency_amount_cents, valid_from,
     created_at, created_by, updated_at, updated_by)
  values (gen_random_uuid(), pg_temp.category(p_category), p_amount, p_emergency, p_from,
          now(), '019a0000-0000-7000-8000-000000111a01', now(), '019a0000-0000-7000-8000-000000111a01')
$f$;

grant execute on function pg_temp.category(text) to service_role;
grant execute on function pg_temp.line(text, bigint, bigint, date) to service_role;

set local role service_role;

select lives_ok(
  $$ select pg_temp.line('Alimentação', 200000, 150000, '2029-01-01') $$,
  'linha de uma categoria de despesa'
);

select throws_ok(
  $$ select pg_temp.line('Salário', 100000, 100000, '2029-01-01') $$,
  'P0001', 'BUDGET_CATEGORY_INVALID',
  'categoria de receita não tem orçamento'
);

select throws_ok(
  $$ select pg_temp.line('Mesada', 50000, 0, '2029-01-01') $$,
  'P0001', 'BUDGET_CATEGORY_INVALID',
  'a mesada não tem linha manual (vem das mesadas)'
);

select throws_ok(
  $$ select pg_temp.line('Alimentação', 210000, 150000, '2029-01-01') $$,
  '23505', null,
  'uma versão por categoria e mês'
);

select throws_ok(
  $$ select pg_temp.line('Alimentação', 210000, null, '2029-02-01') $$,
  '23514', null,
  'os dois valores juntos (ou os dois nulos para encerrar)'
);

select lives_ok(
  $$ select pg_temp.line('Alimentação', null, null, '2029-03-01') $$,
  'versão nula encerra a linha'
);

select * from finish();
rollback;
