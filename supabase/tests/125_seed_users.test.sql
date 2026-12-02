-- Seed local: os dois usuários de teste existem e o hash segue o BcryptPepperPasswordHasher
-- (bcrypt de base64(HMAC-SHA256(pepper de desenvolvimento, senha))).
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select results_eq(
  $$ select email from public.users
      where id in ('019a0000-0000-7000-8000-00000000d001', '019a0000-0000-7000-8000-00000000d002')
        and archived_at is null
      order by email $$,
  $$ values ('davi@example.com'::text), ('josy@example.com'::text) $$,
  'o seed cria os dois usuários ativos'
);

select is(
  (select count(*)::int from public.users
    where id in ('019a0000-0000-7000-8000-00000000d001', '019a0000-0000-7000-8000-00000000d002')
      and hashed_password = extensions.crypt(
        encode(extensions.hmac('senha-local-123', 'pepper-de-desenvolvimento-local-nao-usar-em-producao', 'sha256'), 'base64'),
        hashed_password
      )),
  2,
  'o hash confere com a senha e o pepper de desenvolvimento'
);

select is(
  (select count(*)::int from public.users
    where id in ('019a0000-0000-7000-8000-00000000d001', '019a0000-0000-7000-8000-00000000d002')
      and hashed_password = extensions.crypt(
        encode(extensions.hmac('senha-local-123', 'outro-pepper-qualquer-com-32-caracteres', 'sha256'), 'base64'),
        hashed_password
      )),
  0,
  'com outro pepper o hash não confere'
);

select * from finish();
rollback;
