-- Base de segurança e auditoria (docs/arquitetura/04-banco-de-dados.md, seções 6 e 7).

-- 1. Nada é exposto automaticamente pela Data API: cada tabela/função recebe grant explícito.
alter default privileges for role postgres in schema public
  revoke select, insert, update, delete on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke usage, select on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public
  revoke execute on functions from public;

-- 2. O app não usa GraphQL; a introspecção revelaria o schema.
drop extension if exists pg_graphql;

-- 3. Schema interno, fora da Data API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;

-- 4. Log de auditoria: grava o estado anterior e o novo de cada linha alterada.
--    Argumentos do trigger: nomes de colunas omitidas do log (ex.: hashed_password).
create function private.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  omitted text[] := coalesce(tg_argv::text[], '{}');
  old_row jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - omitted end;
  new_row jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - omitted end;
begin
  if tg_op = 'UPDATE' and old_row = new_row then
    return null;
  end if;

  insert into public.audit_logs
    (table_name, record_id, operation, user_id, occurred_at, old_data, new_data)
  values (
    tg_table_name,
    coalesce(new_row, old_row) ->> 'id',
    lower(tg_op),
    coalesce(new_row ->> 'updated_by', old_row ->> 'updated_by')::uuid,
    now(),
    old_row,
    new_row
  );
  return null;
end;
$$;

-- 5. Impede reescrever a criação de um registro.
create function private.protect_immutable_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.created_at is distinct from old.created_at
     or new.created_by is distinct from old.created_by then
    raise exception using
      errcode = 'P0001',
      message = 'IMMUTABLE_COLUMN_CHANGED',
      detail = format('Tabela %s: id, created_at e created_by não podem mudar.', tg_table_name);
  end if;
  return new;
end;
$$;

-- 6. Liga os dois triggers numa tabela (chamado em toda migration de tabela de negócio).
create function private.enable_auditing(target regclass, omitted_columns text[] default '{}')
returns void
language plpgsql
set search_path = ''
as $$
declare
  trigger_args text := (
    select coalesce(string_agg(quote_literal(column_name), ', '), '')
    from unnest(omitted_columns) as column_name
  );
begin
  execute format(
    'create trigger audit_log after insert or update or delete on %s '
    'for each row execute function private.write_audit_log(%s)',
    target, trigger_args
  );
  execute format(
    'create trigger protect_immutable_columns before update on %s '
    'for each row execute function private.protect_immutable_columns()',
    target
  );
end;
$$;
