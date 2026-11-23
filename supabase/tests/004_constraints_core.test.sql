-- Restrições das tabelas do núcleo (fase 1). Cresce a cada PR da fase.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-0000000004a1', 'Ana', 'ana-004@example.com', 'x', now(), now()),
  ('019a0000-0000-7000-8000-0000000004a2', 'Bia', 'bia-004@example.com', 'x', now(), now());

-- Instituições
select is(
  (select count(*)::int from public.institutions where archived_at is null and created_by is null),
  6,
  'carga inicial: seis instituições ativas, sem autor'
);

select throws_ok(
  $$ insert into public.institutions (id, name, created_at, updated_at)
     values ('019a0000-0000-7000-8000-0000000004b1', 'nubank', now(), now()) $$,
  '23505', null,
  'nome de instituição é único entre as ativas, sem diferenciar maiúsculas'
);

update public.institutions set archived_at = now(), updated_at = now()
 where id = '019ab000-0000-7000-8000-000000000006';
select lives_ok(
  $$ insert into public.institutions (id, name, created_at, updated_at)
     values ('019a0000-0000-7000-8000-0000000004b2', 'Caixa', now(), now()) $$,
  'nome de instituição arquivada pode ser reutilizado'
);

-- Contas
insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_cents, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-0000000004c1', '019a0000-0000-7000-8000-0000000004a1',
   '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta Itaú', 10000, '2026-11-01',
   now(), '019a0000-0000-7000-8000-0000000004a1', now(), '019a0000-0000-7000-8000-0000000004a1'),
  ('019a0000-0000-7000-8000-0000000004c2', null,
   '019a0000-0000-7000-8000-0000000004b2', 'financing', 'Apartamento', -30000000, '2026-11-01',
   now(), '019a0000-0000-7000-8000-0000000004a1', now(), '019a0000-0000-7000-8000-0000000004a1');

select lives_ok(
  $$ insert into public.accounts
       (id, owner_id, institution_id, type, nickname, opening_balance_date,
        created_at, created_by, updated_at, updated_by)
     values ('019a0000-0000-7000-8000-0000000004c3', '019a0000-0000-7000-8000-0000000004a2',
       '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta Itaú', '2026-11-01',
       now(), '019a0000-0000-7000-8000-0000000004a2', now(), '019a0000-0000-7000-8000-0000000004a2') $$,
  'o mesmo apelido pode existir para outro dono'
);

select throws_ok(
  $$ insert into public.accounts
       (id, owner_id, institution_id, type, nickname, opening_balance_date,
        created_at, created_by, updated_at, updated_by)
     values ('019a0000-0000-7000-8000-0000000004c4', '019a0000-0000-7000-8000-0000000004a1',
       '019ab000-0000-7000-8000-000000000001', 'checking', 'CONTA ITAÚ', '2026-11-01',
       now(), '019a0000-0000-7000-8000-0000000004a1', now(), '019a0000-0000-7000-8000-0000000004a1') $$,
  '23505', null,
  'apelido é único por dono entre as ativas'
);

select throws_ok(
  $$ insert into public.accounts
       (id, owner_id, institution_id, type, nickname, opening_balance_date,
        created_at, created_by, updated_at, updated_by)
     values ('019a0000-0000-7000-8000-0000000004c5', null,
       '019ab000-0000-7000-8000-000000000001', 'financing', 'apartamento', '2026-11-01',
       now(), '019a0000-0000-7000-8000-0000000004a1', now(), '019a0000-0000-7000-8000-0000000004a1') $$,
  '23505', null,
  'apelido também é único entre as contas do casal (owner_id nulo)'
);

select throws_ok(
  $$ insert into public.accounts
       (id, owner_id, institution_id, type, nickname, opening_balance_date,
        created_at, created_by, updated_at, updated_by)
     values ('019a0000-0000-7000-8000-0000000004c6', null,
       '019ab000-0000-7000-8000-000000000001', 'checking', '   ', '2026-11-01',
       now(), '019a0000-0000-7000-8000-0000000004a1', now(), '019a0000-0000-7000-8000-0000000004a1') $$,
  '23514', null,
  'apelido em branco é rejeitado'
);

select results_eq(
  $$ select balance_cents from public.get_account_balances()
     where account_id = '019a0000-0000-7000-8000-0000000004c1' $$,
  $$ values (10000::bigint) $$,
  'saldo atual começa pelo saldo inicial'
);

-- Categorias e subcategorias
select results_eq(
  $$ select kind::text, count(*)::int from public.categories
     where archived_at is null and created_by is null group by kind order by kind $$,
  $$ values ('expense', 9), ('income', 5) $$,
  'carga inicial: 9 categorias de despesa e 5 de receita'
);

select results_eq(
  $$ select s.name from public.subcategories s join public.categories c on c.id = s.category_id
     where s.is_private order by s.sort_order $$,
  $$ values ('Mesada básica'), ('Mesada extra') $$,
  'só as duas subcategorias de Mesada são privadas'
);

select is(
  (select count(*)::int from public.subcategories where name = 'Remédios'),
  2,
  'o mesmo nome de subcategoria existe em categorias diferentes (Saúde e Pet Shop)'
);

select throws_ok(
  $$ insert into public.categories (id, kind, name, created_at, updated_at)
     values ('019a0000-0000-7000-8000-0000000004d1', 'expense', 'MORADIA', now(), now()) $$,
  '23505', null,
  'nome de categoria é único por tipo entre as ativas'
);

select lives_ok(
  $$ insert into public.categories (id, kind, name, created_at, updated_at)
     values ('019a0000-0000-7000-8000-0000000004d2', 'income', 'Moradia', now(), now()) $$,
  'o mesmo nome pode existir no outro tipo'
);

select throws_ok(
  $$ update public.categories set kind = 'income'
     where id = (select id from public.categories where name = 'Limpeza') $$,
  'P0001', 'CATEGORY_KIND_IMMUTABLE',
  'o tipo da categoria não muda'
);

select throws_ok(
  $$ update public.subcategories
        set category_id = (select id from public.categories where name = 'Saúde')
      where name = 'Ração' $$,
  'P0001', 'SUBCATEGORY_CATEGORY_IMMUTABLE',
  'a categoria da subcategoria não muda'
);

select * from finish();
rollback;
