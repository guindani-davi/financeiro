-- Fase 2, PR 2: credenciais do Pluggy, conexões e vínculo das contas (04, seção 16).

create table public.provider_credentials (
  id                       uuid        primary key,
  user_id                  uuid        not null references public.users (id),
  provider                 text        not null check (provider = 'pluggy'),
  client_id                text        not null check (char_length(client_id) between 1 and 200),
  encrypted_client_secret  text        not null,
  archived_at              timestamptz,
  created_at               timestamptz not null,
  created_by               uuid        not null references public.users (id),
  updated_at               timestamptz not null,
  updated_by               uuid        not null references public.users (id)
);

comment on table public.provider_credentials is
  'Credenciais da aplicação Pluggy de cada usuário (G8). O secret é cifrado no back-end (AES-256-GCM).';
comment on column public.provider_credentials.encrypted_client_secret is
  'v1:<iv>:<tag>:<cifrado>. Nunca vai para o audit_logs nem volta para a tela.';

create unique index provider_credentials_user_id_provider_key
  on public.provider_credentials (user_id, provider) where archived_at is null;
create index provider_credentials_created_by_idx on public.provider_credentials (created_by);
create index provider_credentials_updated_by_idx on public.provider_credentials (updated_by);

alter table public.provider_credentials enable row level security;
revoke all on table public.provider_credentials from public, anon, authenticated;
grant select, insert, update on table public.provider_credentials to service_role;

select private.enable_auditing('public.provider_credentials', array['encrypted_client_secret']);

create type public.connection_status as enum ('active', 'error', 'expired');

create table public.open_finance_connections (
  id                  uuid        primary key,
  user_id             uuid        not null references public.users (id),
  provider            text        not null check (provider = 'pluggy'),
  external_item_id    text        not null check (char_length(external_item_id) between 1 and 100),
  institution_id      uuid        not null references public.institutions (id),
  status              public.connection_status not null default 'active',
  consent_expires_at  timestamptz,
  last_synced_at      timestamptz,
  last_error          text        check (char_length(last_error) <= 500),
  webhook_token       text        not null check (char_length(webhook_token) >= 32),
  archived_at         timestamptz,
  created_at          timestamptz not null,
  created_by          uuid        not null references public.users (id),
  updated_at          timestamptz not null,
  updated_by          uuid        not null references public.users (id)
);

comment on table public.open_finance_connections is
  'Um item do Pluggy (um banco conectado no Meu Pluggy) de um usuário. O conector é sempre MeuPluggy, por isso a instituição é escolhida no cadastro.';

create unique index open_finance_connections_external_item_id_key
  on public.open_finance_connections (external_item_id) where archived_at is null;
create unique index open_finance_connections_webhook_token_key
  on public.open_finance_connections (webhook_token);
create index open_finance_connections_user_id_idx on public.open_finance_connections (user_id);
create index open_finance_connections_institution_id_idx on public.open_finance_connections (institution_id);
create index open_finance_connections_created_by_idx on public.open_finance_connections (created_by);
create index open_finance_connections_updated_by_idx on public.open_finance_connections (updated_by);

alter table public.open_finance_connections enable row level security;
revoke all on table public.open_finance_connections from public, anon, authenticated;
grant select, insert, update on table public.open_finance_connections to service_role;

select private.enable_auditing('public.open_finance_connections', array['webhook_token']);

-- Vínculo de uma conta do app com uma conta do Pluggy (G9).
create type public.account_source as enum ('manual', 'open_finance');

alter table public.accounts
  add column source        public.account_source not null default 'manual',
  add column connection_id uuid references public.open_finance_connections (id),
  add column external_id   text check (char_length(external_id) <= 100),
  add constraint accounts_source_link_check check (
    (source = 'open_finance') = (connection_id is not null and external_id is not null)
  );

comment on column public.accounts.external_id is 'Id da conta no Pluggy (com connection_id).';

create unique index accounts_connection_id_external_id_key
  on public.accounts (connection_id, external_id) where archived_at is null;
create index accounts_connection_id_idx on public.accounts (connection_id);

-- Só se vincula conta do mesmo dono da conexão (a conexão é das credenciais de uma pessoa).
create function private.check_account_connection_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.connection_id is not null and new.owner_id is distinct from (
    select c.user_id from public.open_finance_connections c where c.id = new.connection_id
  ) then
    raise exception using errcode = 'P0001', message = 'ACCOUNT_LINK_OWNER_MISMATCH';
  end if;
  return new;
end;
$$;

create trigger accounts_connection_owner
  before insert or update of connection_id, owner_id on public.accounts
  for each row execute function private.check_account_connection_owner();
