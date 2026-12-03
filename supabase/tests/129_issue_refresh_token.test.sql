-- issue_refresh_token: sessão nova numa transação que trava o usuário (redefinição de senha).
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000129a01', 'Ana', 'ana-129@example.com', 'senha-antiga', now(), now());

insert into public.password_reset_tokens
  (id, user_id, hashed_token, expires_at, created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000129c01', '019a0000-0000-7000-8000-000000129a01', 'reset-129',
        now() + interval '1 hour', now(), '019a0000-0000-7000-8000-000000129a01', now(),
        '019a0000-0000-7000-8000-000000129a01');

create function pg_temp.issue(p_id uuid, p_rotate uuid, p_password text) returns text language sql as $f$
  select public.issue_refresh_token(p_id, '019a0000-0000-7000-8000-000000129a01', p_id::text,
                                    now() + interval '30 days', now(), p_rotate, p_password)
$f$;
grant execute on function pg_temp.issue(uuid, uuid, text) to service_role;

set local role service_role;

select is(pg_temp.issue('019a0000-0000-7000-8000-000000129b01', null, 'senha-antiga'), 'issued',
          'login com a senha atual grava a sessão');
select is(pg_temp.issue('019a0000-0000-7000-8000-000000129b02', '019a0000-0000-7000-8000-000000129b01', null),
          'issued', 'renovação troca o token');
select is((select revoked_at is not null from public.refresh_tokens
            where id = '019a0000-0000-7000-8000-000000129b01'), true, 'o token trocado fica revogado');
select is(pg_temp.issue('019a0000-0000-7000-8000-000000129b03', '019a0000-0000-7000-8000-000000129b01', null),
          'reused', 'trocar de novo um token revogado é reuso');

select public.complete_password_reset('019a0000-0000-7000-8000-000000129a01',
  '019a0000-0000-7000-8000-000000129c01', 'senha-nova', now());

select is(pg_temp.issue('019a0000-0000-7000-8000-000000129b04', '019a0000-0000-7000-8000-000000129b02', null),
          'reused', 'depois da redefinição, a renovação com o token antigo não cria sessão');
select is(pg_temp.issue('019a0000-0000-7000-8000-000000129b05', null, 'senha-antiga'), 'invalid',
          'login conferido com a senha antiga não cria sessão');
select is((select count(*)::int from public.refresh_tokens
            where user_id = '019a0000-0000-7000-8000-000000129a01' and revoked_at is null), 0,
          'nenhuma sessão sobrevive à redefinição');

select * from finish();
rollback;
