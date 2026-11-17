-- Auditoria: triggers presentes, log gravado, colunas sensíveis omitidas e log imutável.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- Tabelas sem trigger de log (04, seção 6.1).
create temporary table audit_exempt (table_name text) on commit drop;
insert into audit_exempt values
  ('audit_logs'), ('refresh_tokens'), ('password_reset_tokens'), ('sync_runs'), ('notifications');

select is(
  (
    select count(*)::int
    from information_schema.columns c
    where c.table_schema = 'public' and c.column_name = 'created_by'
      and c.table_name not in (select table_name from audit_exempt)
      and not exists (
        select 1 from pg_trigger tg
        where tg.tgrelid = format('public.%I', c.table_name)::regclass and tg.tgname = 'audit_log'
      )
  ),
  0,
  'toda tabela de negócio tem o trigger audit_log'
);

select is(
  (
    select count(*)::int
    from information_schema.columns c
    where c.table_schema = 'public' and c.column_name = 'created_by'
      and not exists (
        select 1 from pg_trigger tg
        where tg.tgrelid = format('public.%I', c.table_name)::regclass
          and tg.tgname = 'protect_immutable_columns'
      )
  ),
  0,
  'toda tabela com colunas de auditoria tem o trigger protect_immutable_columns'
);

-- Cenário: cadastro inicial e alteração de um usuário.
insert into public.users (id, name, email, hashed_password, created_at, updated_at)
values ('019a0000-0000-7000-8000-000000000001', 'Teste', 'teste@example.com', 'hash-secreto', now(), now());

select is(
  (select count(*)::int from public.audit_logs where table_name = 'users' and record_id = '019a0000-0000-7000-8000-000000000001' and operation = 'insert'),
  1,
  'insert gera uma linha no log'
);

select ok(
  not exists (
    select 1 from public.audit_logs
    where table_name = 'users' and (new_data ? 'hashed_password' or old_data ? 'hashed_password')
  ),
  'hashed_password não aparece no log'
);

update public.users
   set name = 'Teste Alterado', updated_by = '019a0000-0000-7000-8000-000000000001', updated_at = now()
 where id = '019a0000-0000-7000-8000-000000000001';

select is(
  (
    select user_id::text from public.audit_logs
    where table_name = 'users' and record_id = '019a0000-0000-7000-8000-000000000001' and operation = 'update'
  ),
  '019a0000-0000-7000-8000-000000000001',
  'o autor do log vem de updated_by'
);

update public.users set hashed_password = 'outro-hash' where id = '019a0000-0000-7000-8000-000000000001';

select is(
  (select count(*)::int from public.audit_logs where table_name = 'users' and record_id = '019a0000-0000-7000-8000-000000000001' and operation = 'update'),
  1,
  'mudar só coluna omitida não gera log'
);

select throws_ok(
  $$ update public.users set created_at = now() - interval '1 day'
     where id = '019a0000-0000-7000-8000-000000000001' $$,
  'P0001',
  'IMMUTABLE_COLUMN_CHANGED',
  'created_at não pode ser alterado'
);

select ok(
  not has_table_privilege('service_role', 'public.audit_logs', 'update')
    and not has_table_privilege('service_role', 'public.audit_logs', 'delete'),
  'service_role não altera nem apaga o log'
);

select ok(
  not has_table_privilege('service_role', 'public.audit_logs', 'insert'),
  'só o trigger grava no log'
);

select ok(
  has_table_privilege('service_role', 'public.audit_logs', 'select'),
  'o back-end consegue ler o log'
);

select * from finish();
rollback;
