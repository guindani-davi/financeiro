-- Conexões do Open Finance: vínculo de contas só com o dono, unicidades e auditoria sem segredos.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000106a01', 'Ana', 'ana-106@example.com', 'x', now(), now()),
  ('019a0000-0000-7000-8000-000000106a02', 'Bia', 'bia-106@example.com', 'x', now(), now());

insert into public.provider_credentials
  (id, user_id, provider, client_id, encrypted_client_secret, created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000106b01', '019a0000-0000-7000-8000-000000106a01', 'pluggy',
        'client-ana', 'v1:CIFRADO-SECRETO', now(), '019a0000-0000-7000-8000-000000106a01',
        now(), '019a0000-0000-7000-8000-000000106a01');

insert into public.open_finance_connections
  (id, user_id, provider, external_item_id, institution_id, webhook_token,
   created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000106c01', '019a0000-0000-7000-8000-000000106a01', 'pluggy',
        'item-106', '019ab000-0000-7000-8000-000000000001', repeat('t', 43),
        now(), '019a0000-0000-7000-8000-000000106a01', now(), '019a0000-0000-7000-8000-000000106a01');

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000106d01', '019a0000-0000-7000-8000-000000106a01',
   '019ab000-0000-7000-8000-000000000001', 'checking', 'Nubank Ana 106', '2026-11-01',
   now(), '019a0000-0000-7000-8000-000000106a01', now(), '019a0000-0000-7000-8000-000000106a01'),
  ('019a0000-0000-7000-8000-000000106d02', '019a0000-0000-7000-8000-000000106a02',
   '019ab000-0000-7000-8000-000000000001', 'checking', 'Nubank Bia 106', '2026-11-01',
   now(), '019a0000-0000-7000-8000-000000106a02', now(), '019a0000-0000-7000-8000-000000106a02');

select lives_ok(
  $$ update public.accounts
        set source = 'open_finance', connection_id = '019a0000-0000-7000-8000-000000106c01',
            external_id = 'acc-1', updated_at = now()
      where id = '019a0000-0000-7000-8000-000000106d01' $$,
  'a conta da Ana se vincula à conexão da Ana'
);

select throws_ok(
  $$ update public.accounts
        set source = 'open_finance', connection_id = '019a0000-0000-7000-8000-000000106c01',
            external_id = 'acc-2', updated_at = now()
      where id = '019a0000-0000-7000-8000-000000106d02' $$,
  'P0001', 'ACCOUNT_LINK_OWNER_MISMATCH',
  'a conta da Bia não se vincula à conexão da Ana'
);

select throws_ok(
  $$ update public.accounts set source = 'open_finance', updated_at = now()
      where id = '019a0000-0000-7000-8000-000000106d02' $$,
  '23514', null,
  'origem open_finance exige conexão e id externo'
);

select throws_ok(
  $$ insert into public.open_finance_connections
       (id, user_id, provider, external_item_id, institution_id, webhook_token,
        created_at, created_by, updated_at, updated_by)
     values ('019a0000-0000-7000-8000-000000106c02', '019a0000-0000-7000-8000-000000106a02', 'pluggy',
             'item-106', '019ab000-0000-7000-8000-000000000001', repeat('u', 43),
             now(), '019a0000-0000-7000-8000-000000106a02', now(), '019a0000-0000-7000-8000-000000106a02') $$,
  '23505', null,
  'o mesmo item não é cadastrado duas vezes'
);

select is(
  (select count(*)::int from public.audit_logs
    where table_name = 'provider_credentials'
      and record_id = '019a0000-0000-7000-8000-000000106b01'
      and new_data ? 'encrypted_client_secret'),
  0,
  'o secret cifrado não vai para o audit_logs'
);

select is(
  (select count(*)::int from public.audit_logs
    where table_name = 'open_finance_connections'
      and record_id = '019a0000-0000-7000-8000-000000106c01'
      and new_data ? 'webhook_token'),
  0,
  'o token do webhook não vai para o audit_logs'
);

select * from finish();
rollback;
