-- Fase 2, PR 5: regras automáticas (UC-22, UC-24; 04-banco-de-dados.md, seção 16).

create type public.rule_direction as enum ('in', 'out');

-- Condições e ações em colunas (não jsonb): chaves estrangeiras para conta e subcategoria e
-- validação no banco. Todas as condições preenchidas precisam casar.
create table public.rules (
  id                     uuid        primary key,
  owner_id               uuid        not null references public.users (id),
  name                   text        not null check (char_length(btrim(name)) between 1 and 80),
  priority               integer     not null default 100 check (priority between 0 and 9999),
  is_active              boolean     not null default true,
  account_id             uuid        references public.accounts (id),
  description_contains   text        check (char_length(btrim(description_contains)) between 1 and 100),
  provider_category      text        check (char_length(provider_category) between 1 and 100),
  counterparty_document  text        check (char_length(counterparty_document) between 1 and 30),
  direction              public.rule_direction,
  min_amount_cents       bigint      check (min_amount_cents > 0),
  max_amount_cents       bigint      check (max_amount_cents > 0),
  action_type            public.transaction_type
                         check (action_type not in ('transfer', 'adjustment')),
  action_subcategory_id  uuid        references public.subcategories (id),
  mark_reviewed          boolean     not null default false,
  archived_at            timestamptz,
  created_at             timestamptz not null,
  created_by             uuid        not null references public.users (id),
  updated_at             timestamptz not null,
  updated_by             uuid        not null references public.users (id),

  constraint rules_has_condition_check check (num_nonnulls(
    account_id, description_contains, provider_category, counterparty_document, direction,
    min_amount_cents, max_amount_cents) > 0),
  constraint rules_has_action_check check (action_type is not null or action_subcategory_id is not null),
  constraint rules_amount_range_check check (
    min_amount_cents is null or max_amount_cents is null or min_amount_cents <= max_amount_cents)
);

comment on table public.rules is
  'Regras automáticas da importação (UC-24). Do casal, exceto as que levam a uma subcategoria privada: essas só aparecem e valem para owner_id.';
comment on column public.rules.priority is 'Menor primeiro; a primeira regra que casa decide.';
comment on column public.rules.min_amount_cents is 'Faixa de valor sem sinal (o sentido fica em direction).';

create index rules_owner_id_idx on public.rules (owner_id);
create index rules_account_id_idx on public.rules (account_id);
create index rules_action_subcategory_id_idx on public.rules (action_subcategory_id);
create index rules_created_by_idx on public.rules (created_by);
create index rules_updated_by_idx on public.rules (updated_by);

alter table public.rules enable row level security;
revoke all on table public.rules from public, anon, authenticated;
grant select, insert, update on table public.rules to service_role;

select private.enable_auditing('public.rules');

-- A sincronização manda, em cada linha nova, o resultado das regras: review_status e items
-- ([{ id, subcategory_id, amount_cents }]). Sem regra, a linha entra como antes.
create or replace function public.upsert_open_finance_transactions(
  p_account_id uuid,
  p_rows jsonb,
  p_window_start date,
  p_audit jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_at constant timestamptz := (p_audit ->> 'at')::timestamptz;
  v_by constant uuid := (p_audit ->> 'by')::uuid;
  v_inserted integer;
  v_updated integer;
  v_canceled integer;
begin
  drop table if exists pg_temp.incoming;
  create temporary table incoming on commit drop as
  select *
    from jsonb_to_recordset(p_rows) as r(
      id uuid,
      external_id text,
      transaction_date date,
      reference_month date,
      amount_cents bigint,
      type public.transaction_type,
      description text,
      bank_status public.bank_status,
      counterparty jsonb,
      provider_category text,
      provider_category_id text,
      operation_type text,
      review_status public.review_status,
      items jsonb
    );

  -- 1. Valor mudou: os itens não somam mais; a transação volta para a revisão.
  delete from public.transaction_items i
   using public.transactions t, pg_temp.incoming r
   where i.transaction_id = t.id
     and t.source = 'open_finance'
     and t.external_id = r.external_id
     and t.account_id = p_account_id
     and t.bank_status <> 'posted'
     and t.amount_cents <> r.amount_cents;

  update public.transactions t
     set amount_cents = r.amount_cents,
         transaction_date = r.transaction_date,
         reference_month = r.reference_month,
         bank_status = r.bank_status,
         type = case when t.amount_cents <> r.amount_cents then r.type else t.type end,
         review_status = case when t.amount_cents <> r.amount_cents then 'pending' else t.review_status end,
         updated_at = v_at,
         updated_by = v_by
    from pg_temp.incoming r
   where t.source = 'open_finance'
     and t.external_id = r.external_id
     and t.account_id = p_account_id
     and t.bank_status <> 'posted'
     and (t.amount_cents, t.transaction_date, t.reference_month, t.bank_status)
         is distinct from (r.amount_cents, r.transaction_date, r.reference_month, r.bank_status);
  get diagnostics v_updated = row_count;

  -- 2. Novas, já com o que as regras decidiram (tipo, itens, revisada), quando casaram.
  insert into public.transactions (
    id, account_id, transaction_date, reference_month, amount_cents, type,
    original_description, description, source, external_id, bank_status, review_status,
    counterparty, provider_category, provider_category_id, operation_type,
    created_at, created_by, updated_at, updated_by
  )
  select r.id, p_account_id, r.transaction_date, r.reference_month, r.amount_cents, r.type,
         r.description, r.description, 'open_finance', r.external_id, r.bank_status,
         coalesce(r.review_status, 'pending'),
         r.counterparty, r.provider_category, r.provider_category_id, r.operation_type,
         v_at, v_by, v_at, v_by
    from pg_temp.incoming r
  on conflict (source, external_id) where external_id is not null do nothing;
  get diagnostics v_inserted = row_count;

  -- Itens das novas (as que já existiam não entram: o id da linha só existe se foi inserida).
  insert into public.transaction_items (
    id, transaction_id, subcategory_id, amount_cents, created_at, created_by, updated_at, updated_by
  )
  select (i ->> 'id')::uuid, r.id, (i ->> 'subcategory_id')::uuid, (i ->> 'amount_cents')::bigint,
         v_at, v_by, v_at, v_by
    from pg_temp.incoming r
    join public.transactions t on t.id = r.id
   cross join lateral jsonb_array_elements(coalesce(r.items, '[]'::jsonb)) as i;

  -- 3. Pendentes da janela que sumiram do banco.
  update public.transactions t
     set bank_status = 'canceled', updated_at = v_at, updated_by = v_by
   where t.account_id = p_account_id
     and t.source = 'open_finance'
     and t.bank_status = 'pending'
     and t.transaction_date >= p_window_start
     and not exists (select 1 from pg_temp.incoming r where r.external_id = t.external_id);
  get diagnostics v_canceled = row_count;

  return jsonb_build_object('inserted', v_inserted, 'updated', v_updated, 'canceled', v_canceled);
end;
$$;

-- "Aplicar regras" na caixa de entrada: classifica uma importada ainda não revisada e sem itens.
-- `false` = mudou desde a leitura (ou já foi classificada).
create function public.classify_imported_transaction(
  p_id uuid,
  p_type public.transaction_type,
  p_items jsonb,
  p_review_status public.review_status,
  p_expected_updated_at timestamptz,
  p_audit jsonb
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_at constant timestamptz := (p_audit ->> 'at')::timestamptz;
  v_by constant uuid := (p_audit ->> 'by')::uuid;
begin
  update public.transactions t
     set type = p_type, review_status = p_review_status, updated_at = v_at, updated_by = v_by
   where t.id = p_id
     and t.source = 'open_finance'
     and t.review_status = 'pending'
     and t.archived_at is null
     and t.updated_at = p_expected_updated_at
     and not exists (select 1 from public.transaction_items i where i.transaction_id = t.id);
  if not found then
    return false;
  end if;

  insert into public.transaction_items (
    id, transaction_id, subcategory_id, amount_cents, created_at, created_by, updated_at, updated_by
  )
  select (i ->> 'id')::uuid, p_id, (i ->> 'subcategory_id')::uuid, (i ->> 'amount_cents')::bigint,
         v_at, v_by, v_at, v_by
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) as i;
  return true;
end;
$$;

revoke execute on function public.classify_imported_transaction(uuid, public.transaction_type, jsonb, public.review_status, timestamptz, jsonb)
  from public, anon, authenticated;
grant execute on function public.classify_imported_transaction(uuid, public.transaction_type, jsonb, public.review_status, timestamptz, jsonb)
  to service_role;
