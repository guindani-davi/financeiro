-- complete_password_reset: troca a senha, consome o token e revoga as sessões, tudo ou nada.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into public.users (id, name, email, hashed_password, created_at, updated_at)
values ('019a0000-0000-7000-8000-0000000000a1', 'Ana', 'ana@example.com', 'hash-antigo', now(), now());

insert into public.refresh_tokens
  (id, user_id, hashed_token, expires_at, created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-0000000000b1', '019a0000-0000-7000-8000-0000000000a1', 'rt-1',
   now() + interval '30 days', now(), '019a0000-0000-7000-8000-0000000000a1', now(), '019a0000-0000-7000-8000-0000000000a1'),
  ('019a0000-0000-7000-8000-0000000000b2', '019a0000-0000-7000-8000-0000000000a1', 'rt-2',
   now() + interval '30 days', now(), '019a0000-0000-7000-8000-0000000000a1', now(), '019a0000-0000-7000-8000-0000000000a1');

insert into public.password_reset_tokens
  (id, user_id, hashed_token, expires_at, created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-0000000000c1', '019a0000-0000-7000-8000-0000000000a1', 'reset-ok',
   now() + interval '1 hour', now(), '019a0000-0000-7000-8000-0000000000a1', now(), '019a0000-0000-7000-8000-0000000000a1'),
  ('019a0000-0000-7000-8000-0000000000c2', '019a0000-0000-7000-8000-0000000000a1', 'reset-expirado',
   now() - interval '1 minute', now(), '019a0000-0000-7000-8000-0000000000a1', now(), '019a0000-0000-7000-8000-0000000000a1');

select throws_ok(
  $$ select public.complete_password_reset('019a0000-0000-7000-8000-0000000000a1',
       '019a0000-0000-7000-8000-0000000000c2', 'hash-novo', now()) $$,
  'P0001', 'INVALID_PASSWORD_RESET_TOKEN',
  'token expirado é rejeitado'
);

select is(
  (select hashed_password from public.users where id = '019a0000-0000-7000-8000-0000000000a1'),
  'hash-antigo',
  'falha não altera a senha'
);

select lives_ok(
  $$ select public.complete_password_reset('019a0000-0000-7000-8000-0000000000a1',
       '019a0000-0000-7000-8000-0000000000c1', 'hash-novo', now()) $$,
  'token válido conclui a redefinição'
);

select is(
  (select hashed_password from public.users where id = '019a0000-0000-7000-8000-0000000000a1'),
  'hash-novo',
  'senha trocada'
);

select is(
  (select count(*)::int from public.refresh_tokens
    where user_id = '019a0000-0000-7000-8000-0000000000a1' and revoked_at is null),
  0,
  'todas as sessões revogadas'
);

select isnt(
  (select used_at from public.password_reset_tokens where id = '019a0000-0000-7000-8000-0000000000c1'),
  null,
  'token marcado como usado'
);

select throws_ok(
  $$ select public.complete_password_reset('019a0000-0000-7000-8000-0000000000a1',
       '019a0000-0000-7000-8000-0000000000c1', 'hash-de-novo', now()) $$,
  'P0001', 'INVALID_PASSWORD_RESET_TOKEN',
  'token não pode ser usado duas vezes'
);

select * from finish();
rollback;
