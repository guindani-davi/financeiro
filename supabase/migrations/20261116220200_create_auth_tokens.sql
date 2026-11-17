-- Tokens de sessão e de redefinição de senha. Guardados só como hash SHA-256.
-- Sem trigger de auditoria: alto volume, dado sensível e sem valor de negócio (04, seção 6.1).

create table public.refresh_tokens (
  id            uuid        primary key,
  user_id       uuid        not null references public.users (id),
  hashed_token  text        not null unique,
  expires_at    timestamptz not null,
  revoked_at    timestamptz,
  created_at    timestamptz not null,
  created_by    uuid        not null references public.users (id),
  updated_at    timestamptz not null,
  updated_by    uuid        not null references public.users (id)
);

create index refresh_tokens_user_id_idx on public.refresh_tokens (user_id);
create index refresh_tokens_created_by_idx on public.refresh_tokens (created_by);
create index refresh_tokens_updated_by_idx on public.refresh_tokens (updated_by);

alter table public.refresh_tokens enable row level security;
revoke all on table public.refresh_tokens from public, anon, authenticated;
grant select, insert, update on table public.refresh_tokens to service_role;

create trigger protect_immutable_columns before update on public.refresh_tokens
  for each row execute function private.protect_immutable_columns();

create table public.password_reset_tokens (
  id            uuid        primary key,
  user_id       uuid        not null references public.users (id),
  hashed_token  text        not null unique,
  expires_at    timestamptz not null,
  used_at       timestamptz,
  created_at    timestamptz not null,
  created_by    uuid        not null references public.users (id),
  updated_at    timestamptz not null,
  updated_by    uuid        not null references public.users (id)
);

create index password_reset_tokens_user_id_idx on public.password_reset_tokens (user_id);
create index password_reset_tokens_created_by_idx on public.password_reset_tokens (created_by);
create index password_reset_tokens_updated_by_idx on public.password_reset_tokens (updated_by);

alter table public.password_reset_tokens enable row level security;
revoke all on table public.password_reset_tokens from public, anon, authenticated;
grant select, insert, update on table public.password_reset_tokens to service_role;

create trigger protect_immutable_columns before update on public.password_reset_tokens
  for each row execute function private.protect_immutable_columns();
