-- Limite de pedidos de redefinição de senha por usuário (3 por hora, 5 por dia).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000128a01', 'Ana', 'ana-128@example.com', 'x', now(), now());

create function pg_temp.start(p_at timestamptz) returns boolean language sql as $f$
  select public.start_password_reset(gen_random_uuid(), '019a0000-0000-7000-8000-000000128a01',
                                     gen_random_uuid()::text, p_at + interval '1 hour', p_at, 3, 5)
$f$;
grant execute on function pg_temp.start(timestamptz) to service_role;

set local role service_role;

select is(
  (select count(*)::int from generate_series(1, 4) g where pg_temp.start(now())),
  3,
  'três pedidos na mesma hora; o quarto é recusado'
);

select is(
  (select count(*)::int from public.password_reset_tokens
    where user_id = '019a0000-0000-7000-8000-000000128a01' and used_at is null),
  1,
  'só o link mais recente fica válido'
);

select is(
  (select count(*)::int from public.password_reset_tokens
    where user_id = '019a0000-0000-7000-8000-000000128a01'),
  3,
  'o pedido recusado não grava nada'
);

select is(pg_temp.start(now() + interval '61 minutes'), true, 'na hora seguinte volta a aceitar');
select is(pg_temp.start(now() + interval '62 minutes'), true, 'quinto pedido do dia');
select is(pg_temp.start(now() + interval '125 minutes'), false, 'o sexto do dia é recusado');

select * from finish();
rollback;
