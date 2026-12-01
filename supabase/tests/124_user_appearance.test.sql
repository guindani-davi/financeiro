-- Aparência por usuário: padrão automático (light/dark) e modo só auto ou fixed.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000124a01', 'Ana', 'ana-124@example.com', 'x', now(), now());

select results_eq(
  $$ select theme_mode, theme_light, theme_dark, theme_fixed from public.users
      where id = '019a0000-0000-7000-8000-000000124a01' $$,
  $$ values ('auto'::text, 'light'::text, 'dark'::text, 'light'::text) $$,
  'usuário novo começa no automático, com light e dark'
);

select throws_ok(
  $$ update public.users set theme_mode = 'system' where id = '019a0000-0000-7000-8000-000000124a01' $$,
  '23514', null,
  'modo só auto ou fixed'
);

select throws_ok(
  $$ update public.users set theme_fixed = '' where id = '019a0000-0000-7000-8000-000000124a01' $$,
  '23514', null,
  'tema não pode ficar vazio'
);

select * from finish();
rollback;
