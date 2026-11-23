-- Regras de segurança que valem para TODAS as tabelas e funções de public, inclusive as futuras.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0,
  'RLS ligado em todas as tabelas de public'
);

select is(
  (
    select count(*)::int
    from pg_tables t
    cross join (values ('anon'), ('authenticated')) as r(role_name)
    cross join (values ('select'), ('insert'), ('update'), ('delete'), ('truncate'), ('references'), ('trigger')) as p(privilege)
    where t.schemaname = 'public'
      and has_table_privilege(r.role_name, format('%I.%I', t.schemaname, t.tablename), p.privilege)
  ),
  0,
  'anon e authenticated não têm nenhum privilégio nas tabelas'
);

select is(
  (
    select count(*)::int
    from pg_tables t
    where t.schemaname = 'public'
      and has_table_privilege('service_role', format('%I.%I', t.schemaname, t.tablename), 'delete')
      and exists (
        select 1 from information_schema.columns c
        where c.table_schema = 'public' and c.table_name = t.tablename and c.column_name = 'archived_at'
      )
  ),
  0,
  'service_role não apaga tabelas com histórico (archived_at)'
);

select is(
  (
    select count(*)::int
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and (has_function_privilege('anon', p.oid, 'execute')
        or has_function_privilege('authenticated', p.oid, 'execute'))
  ),
  0,
  'funções de public não podem ser executadas por anon ou authenticated'
);

select is(
  (select count(*)::int from pg_extension where extname = 'pg_graphql'),
  0,
  'pg_graphql não está instalado'
);

select ok(
  not has_schema_privilege('anon', 'private', 'usage')
    and not has_schema_privilege('authenticated', 'private', 'usage')
    and not has_schema_privilege('service_role', 'private', 'usage'),
  'schema private não é acessível pelos papéis da API'
);

select * from finish();
rollback;
