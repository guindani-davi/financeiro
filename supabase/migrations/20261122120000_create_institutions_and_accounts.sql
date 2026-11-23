-- Fase 1, PR 2: instituições e contas (docs/arquitetura/04-banco-de-dados.md, seção 14).

create table public.institutions (
  id           uuid        primary key,
  name         text        not null check (char_length(btrim(name)) between 1 and 60),
  archived_at  timestamptz,
  created_at   timestamptz not null,
  created_by   uuid        references public.users (id),  -- null só na carga inicial (14.6)
  updated_at   timestamptz not null,
  updated_by   uuid        references public.users (id)
);

comment on table public.institutions is 'Bancos e emissores (Nubank, Itaú, Caju...).';

create unique index institutions_name_key on public.institutions (lower(name)) where archived_at is null;
create index institutions_created_by_idx on public.institutions (created_by);
create index institutions_updated_by_idx on public.institutions (updated_by);

alter table public.institutions enable row level security;
revoke all on table public.institutions from public, anon, authenticated;
grant select, insert, update on table public.institutions to service_role;

select private.enable_auditing('public.institutions');

-- Carga inicial (especificação, 5.1). IDs fixos para serem iguais em todos os ambientes.
insert into public.institutions (id, name, created_at, updated_at) values
  ('019ab000-0000-7000-8000-000000000001', 'Nubank', now(), now()),
  ('019ab000-0000-7000-8000-000000000002', 'Itaú', now(), now()),
  ('019ab000-0000-7000-8000-000000000003', 'Santander', now(), now()),
  ('019ab000-0000-7000-8000-000000000004', 'Mercado Pago', now(), now()),
  ('019ab000-0000-7000-8000-000000000005', 'Caju', now(), now()),
  ('019ab000-0000-7000-8000-000000000006', 'Caixa', now(), now());

create type public.account_type as enum
  ('checking', 'credit_card', 'investment', 'benefit', 'financing');

create table public.accounts (
  id                     uuid        primary key,
  owner_id               uuid        references public.users (id),  -- null = conta do casal
  institution_id         uuid        not null references public.institutions (id),
  type                   public.account_type not null,
  nickname               text        not null check (char_length(btrim(nickname)) between 1 and 60),
  opening_balance_cents  bigint      not null default 0,
  opening_balance_date   date        not null,
  archived_at            timestamptz,
  created_at             timestamptz not null,
  created_by             uuid        not null references public.users (id),
  updated_at             timestamptz not null,
  updated_by             uuid        not null references public.users (id)
);

comment on table public.accounts is 'Contas bancárias, cartões, investimentos, benefícios e financiamentos.';
comment on column public.accounts.owner_id is 'Dono da conta (e dos itens privados lançados nela). Nulo = conta do casal.';
comment on column public.accounts.opening_balance_cents is 'Saldo em opening_balance_date, em centavos. Cartão: negativo = devido.';

create index accounts_owner_id_idx       on public.accounts (owner_id);
create index accounts_institution_id_idx on public.accounts (institution_id);
create index accounts_created_by_idx     on public.accounts (created_by);
create index accounts_updated_by_idx     on public.accounts (updated_by);
create unique index accounts_owner_id_nickname_key
  on public.accounts (owner_id, lower(nickname)) nulls not distinct
  where archived_at is null;

alter table public.accounts enable row level security;
revoke all on table public.accounts from public, anon, authenticated;
grant select, insert, update on table public.accounts to service_role;

select private.enable_auditing('public.accounts');

-- Saldo atual de cada conta. Por enquanto é só o saldo inicial; a migration das transações
-- (PR 4) substitui esta função somando as transações ativas.
create function public.get_account_balances()
returns table (account_id uuid, balance_cents bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.id, a.opening_balance_cents
  from public.accounts a;
$$;

revoke execute on function public.get_account_balances() from public, anon, authenticated;
grant execute on function public.get_account_balances() to service_role;
