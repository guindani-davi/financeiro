-- Usuários do app e log de auditoria.

create table public.users (
  id               uuid        primary key,
  name             text        not null check (char_length(name) between 1 and 100),
  email            text        not null check (char_length(email) <= 254 and email = lower(email)),
  hashed_password  text        not null,
  archived_at      timestamptz,
  created_at       timestamptz not null,
  created_by       uuid        references public.users (id),  -- null só no cadastro inicial por script
  updated_at       timestamptz not null,
  updated_by       uuid        references public.users (id)
);

comment on table public.users is 'Os dois usuários do app. Não há cadastro público.';
comment on column public.users.hashed_password is 'bcrypt de (pepper + senha). Nunca vai para o audit_logs.';

create unique index users_email_key on public.users (email) where archived_at is null;
create index users_created_by_idx on public.users (created_by);
create index users_updated_by_idx on public.users (updated_by);

alter table public.users enable row level security;
revoke all on table public.users from public, anon, authenticated;
grant select, insert, update on table public.users to service_role;

create table public.audit_logs (
  id           bigint      generated always as identity primary key,
  table_name   text        not null,
  record_id    text        not null,
  operation    text        not null check (operation in ('insert', 'update', 'delete')),
  user_id      uuid        references public.users (id),
  occurred_at  timestamptz not null,
  old_data     jsonb,
  new_data     jsonb
);

comment on table public.audit_logs is
  'Estado anterior e novo de cada alteração. Só o trigger grava; ninguém altera nem apaga.';

create index audit_logs_table_name_record_id_idx on public.audit_logs (table_name, record_id);
create index audit_logs_user_id_idx on public.audit_logs (user_id);
create index audit_logs_occurred_at_idx on public.audit_logs (occurred_at desc);

alter table public.audit_logs enable row level security;
revoke all on table public.audit_logs from public, anon, authenticated;
grant select on table public.audit_logs to service_role;

select private.enable_auditing('public.users', array['hashed_password']);
