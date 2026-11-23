-- Fase 2, PR 3: sincronização com o Pluggy (04-banco-de-dados.md, seções 16.2, 16.4 e 16.5).

-- Transações importadas -------------------------------------------------------------------

alter table public.transactions
  add column source                public.transaction_source not null default 'manual',
  add column external_id           text check (char_length(external_id) between 1 and 100),
  add column bank_status           public.bank_status not null default 'posted',
  add column review_status         public.review_status not null default 'reviewed',
  add column counterparty          jsonb,
  add column provider_category     text check (char_length(provider_category) <= 100),
  add column provider_category_id  text check (char_length(provider_category_id) <= 20),
  add column operation_type        text check (char_length(operation_type) <= 60),
  add constraint transactions_source_external_id_check
    check ((source = 'open_finance') = (external_id is not null)),
  add constraint transactions_manual_is_posted_and_reviewed_check
    check (source = 'open_finance' or (bank_status = 'posted' and review_status = 'reviewed'));

-- Pagamento de fatura, investimento e estorno: o sinal depende da conta (como transferência e
-- ajuste).
alter table public.transactions drop constraint transactions_sign_by_type_check;
alter table public.transactions add constraint transactions_sign_by_type_check check (
  (type = 'expense' and amount_cents < 0)
  or (type = 'income' and amount_cents > 0)
  or type not in ('expense', 'income')
);

comment on column public.transactions.external_id is 'Id da transação no Pluggy. Único por origem (G11).';
comment on column public.transactions.bank_status is
  'Situação no banco. canceled = pendente que sumiu do banco (G12): sai de saldos, listas e painel.';
comment on column public.transactions.review_status is
  'pending = importada e ainda não revisada: só o dono da conta vê (G13) e pode ficar sem itens.';
comment on column public.transactions.counterparty is 'Outra ponta de um Pix/TED: { name, documentType, document }.';

create unique index transactions_source_external_id_key
  on public.transactions (source, external_id) where external_id is not null;
create index transactions_account_id_bank_status_idx
  on public.transactions (account_id, bank_status) where source = 'open_finance';

-- Integridade (14.4 + 16.4). Continua uma função só: o service_role não tem acesso ao schema
-- private para chamar outra.
create or replace function private.check_transaction_integrity()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  tx_id uuid;
  tx record;
  item_count integer;
  item_sum bigint;
  leg_count integer;
begin
  if tg_table_name = 'transactions' then
    tx_id := new.id;
  elsif tg_op = 'DELETE' then
    tx_id := old.transaction_id;
  else
    tx_id := new.transaction_id;
  end if;

  select t.type, t.amount_cents, t.transfer_id, t.review_status, a.owner_id
    into tx
    from public.transactions t
    join public.accounts a on a.id = t.account_id
   where t.id = tx_id;
  if not found then
    return null;
  end if;

  select count(*), coalesce(sum(i.amount_cents), 0)
    into item_count, item_sum
    from public.transaction_items i
   where i.transaction_id = tx_id;

  -- Despesa e receita: itens somando o valor. A importada ainda não revisada pode ficar sem
  -- itens (chegou do banco e ninguém classificou); com itens, a soma vale sempre.
  if tx.type in ('expense', 'income') then
    if (item_count = 0 and tx.review_status <> 'pending')
       or (item_count > 0 and item_sum <> abs(tx.amount_cents)) then
      raise exception using errcode = 'P0001', message = 'TRANSACTION_ITEMS_SUM_MISMATCH';
    end if;
  elsif item_count > 0 then
    raise exception using errcode = 'P0001', message = 'TRANSACTION_ITEMS_NOT_ALLOWED';
  end if;

  if exists (
    select 1
      from public.transaction_items i
      join public.subcategories s on s.id = i.subcategory_id
      join public.categories c on c.id = s.category_id
     where i.transaction_id = tx_id
       and c.kind::text <> tx.type::text
  ) then
    raise exception using errcode = 'P0001', message = 'SUBCATEGORY_KIND_MISMATCH';
  end if;

  if tx.owner_id is null and exists (
    select 1
      from public.transaction_items i
      join public.subcategories s on s.id = i.subcategory_id
     where i.transaction_id = tx_id
       and s.is_private
  ) then
    raise exception using errcode = 'P0001', message = 'PRIVATE_ITEM_ON_SHARED_ACCOUNT';
  end if;

  -- Pontas da transferência: nenhuma ativa (arquivada) ou exatamente duas, em contas
  -- diferentes, com valores opostos, mesma data e mesma competência.
  if tx.type = 'transfer' then
    select count(*) into leg_count
      from public.transactions t
     where t.transfer_id = tx.transfer_id and t.archived_at is null;

    if leg_count not in (0, 2) or (leg_count = 2 and not exists (
      select 1
        from public.transactions a
        join public.transactions b
          on b.transfer_id = a.transfer_id and b.id <> a.id and b.archived_at is null
       where a.transfer_id = tx.transfer_id
         and a.archived_at is null
         and a.amount_cents < 0
         and b.amount_cents = -a.amount_cents
         and b.account_id <> a.account_id
         and b.transaction_date = a.transaction_date
         and b.reference_month = a.reference_month
    )) then
      raise exception using errcode = 'P0001', message = 'TRANSFER_LEGS_INVALID';
    end if;
  end if;

  return null;
end;
$$;

-- As funções de criação montam a linha com jsonb_populate_record, que não usa os defaults da
-- tabela: as colunas novas entram com o valor das transações manuais.
create or replace function public.create_transaction_with_items(p_transaction jsonb, p_items jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.transactions
  select * from jsonb_populate_record(
    null::public.transactions,
    '{"source": "manual", "bank_status": "posted", "review_status": "reviewed"}'::jsonb
      || p_transaction
  );

  insert into public.transaction_items
  select * from jsonb_populate_recordset(null::public.transaction_items, p_items);

  return (p_transaction ->> 'id')::uuid;
end;
$$;

create or replace function public.create_transfer(p_outgoing jsonb, p_incoming jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  manual constant jsonb :=
    '{"source": "manual", "bank_status": "posted", "review_status": "reviewed"}'::jsonb;
begin
  insert into public.transactions
  select * from jsonb_populate_record(null::public.transactions, manual || p_outgoing);
  insert into public.transactions
  select * from jsonb_populate_record(null::public.transactions, manual || p_incoming);
  return (p_outgoing ->> 'transfer_id')::uuid;
end;
$$;

-- Saldo atual: saldo inicial + transações ativas, sem as canceladas pelo banco.
create or replace function public.get_account_balances()
returns table (account_id uuid, balance_cents bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.id, a.opening_balance_cents + coalesce(sum(t.amount_cents), 0)::bigint
    from public.accounts a
    left join public.transactions t
      on t.account_id = a.id and t.archived_at is null and t.bank_status <> 'canceled'
   group by a.id;
$$;

-- Lista: sem as canceladas pelo banco, e a importada não revisada só para o dono (G13).
create or replace function public.list_transactions(
  p_viewer_id uuid,
  p_filters jsonb,
  p_page integer,
  p_limit integer
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with visible as (
    select t.*, a.owner_id as account_owner_id
      from public.transactions t
      join public.accounts a on a.id = t.account_id
     where t.archived_at is null
       and t.bank_status <> 'canceled'
       and (t.review_status = 'reviewed' or a.owner_id is null or a.owner_id = p_viewer_id)
       and (
         a.owner_id is null
         or a.owner_id = p_viewer_id
         or not exists (select 1 from public.transaction_items i where i.transaction_id = t.id)
         or exists (
           select 1
             from public.transaction_items i
             join public.subcategories s on s.id = i.subcategory_id
            where i.transaction_id = t.id and not s.is_private
         )
       )
       and (p_filters ->> 'referenceMonth' is null
            or t.reference_month = (p_filters ->> 'referenceMonth')::date)
       and (p_filters ->> 'dateFrom' is null
            or t.transaction_date >= (p_filters ->> 'dateFrom')::date)
       and (p_filters ->> 'dateTo' is null
            or t.transaction_date <= (p_filters ->> 'dateTo')::date)
       and (p_filters ->> 'accountId' is null
            or t.account_id = (p_filters ->> 'accountId')::uuid)
       and (p_filters ->> 'owner' is null
            or (p_filters ->> 'owner' = 'shared' and a.owner_id is null)
            or a.owner_id::text = p_filters ->> 'owner')
       and (p_filters ->> 'type' is null or t.type::text = p_filters ->> 'type')
       and (p_filters ->> 'search' is null
            or t.description ilike '%' || (p_filters ->> 'search') || '%' escape '\')
       and (p_filters ->> 'subcategoryId' is null or exists (
             select 1
               from public.transaction_items i
               join public.subcategories s on s.id = i.subcategory_id
              where i.transaction_id = t.id
                and i.subcategory_id = (p_filters ->> 'subcategoryId')::uuid
                and (not s.is_private or a.owner_id = p_viewer_id)
           ))
  ),
  page as (
    select *
      from visible
     order by transaction_date desc, id desc
     limit p_limit offset (p_page - 1) * p_limit
  )
  select jsonb_build_object(
    'total', (select count(*) from visible),
    'items', coalesce((
      select jsonb_agg(
               to_jsonb(p) || jsonb_build_object('items', coalesce((
                 select jsonb_agg(jsonb_build_object(
                          'id', i.id,
                          'subcategory_id', i.subcategory_id,
                          'amount_cents', i.amount_cents,
                          'notes', i.notes,
                          'is_private', s.is_private
                        ) order by i.created_at, i.id)
                   from public.transaction_items i
                   join public.subcategories s on s.id = i.subcategory_id
                  where i.transaction_id = p.id
               ), '[]'::jsonb))
               order by p.transaction_date desc, p.id desc)
        from page p
    ), '[]'::jsonb)
  );
$$;

-- Painel: sem as canceladas. As importadas ainda sem itens já ficam de fora (não têm itens).
create or replace function public.get_month_totals(p_reference_month date)
returns table (
  kind              public.category_kind,
  category_id       uuid,
  category_name     text,
  category_order    integer,
  subcategory_id    uuid,
  subcategory_name  text,
  subcategory_order integer,
  is_private        boolean,
  owner_id          uuid,
  total_cents       bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.kind,
         c.id,
         c.name,
         c.sort_order,
         s.id,
         s.name,
         s.sort_order,
         s.is_private,
         a.owner_id,
         sum(i.amount_cents)::bigint
    from public.transactions t
    join public.accounts a on a.id = t.account_id
    join public.transaction_items i on i.transaction_id = t.id
    join public.subcategories s on s.id = i.subcategory_id
    join public.categories c on c.id = s.category_id
   where t.archived_at is null
     and t.bank_status <> 'canceled'
     and t.reference_month = p_reference_month
     and t.type in ('expense', 'income')
   group by c.kind, c.id, c.name, c.sort_order, s.id, s.name, s.sort_order, s.is_private, a.owner_id;
$$;

-- Execuções da sincronização -------------------------------------------------------------

create table public.sync_runs (
  id             uuid        primary key,
  connection_id  uuid        not null references public.open_finance_connections (id),
  started_at     timestamptz not null,
  finished_at    timestamptz,
  status         public.sync_status not null default 'running',
  counts         jsonb       not null default '{}'::jsonb,
  error          text        check (char_length(error) <= 500),

  constraint sync_runs_finished_check check ((status = 'running') = (finished_at is null))
);

comment on table public.sync_runs is
  'Registro de sistema de cada sincronização de uma conexão (sem audit_logs, 6.1). counts: inserted, updated, canceled e as divergências de saldo.';

create index sync_runs_connection_id_started_at_idx
  on public.sync_runs (connection_id, started_at desc);

alter table public.sync_runs enable row level security;
revoke all on table public.sync_runs from public, anon, authenticated;
grant select, insert, update on table public.sync_runs to service_role;

-- Upsert das transações de uma conta (16.5) ----------------------------------------------

-- Numa transação: (1) pendentes que mudaram no banco são atualizadas; se o valor mudou, os
-- itens saem e ela volta para a revisão; (2) as novas entram como não revisadas; (3) as
-- pendentes da janela que não vieram mais viram canceladas (G12: nada do banco é apagado).
-- Linhas: id, external_id, transaction_date, reference_month, amount_cents, type, description,
-- bank_status, counterparty, provider_category, provider_category_id, operation_type.
create function public.upsert_open_finance_transactions(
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
      operation_type text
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

  -- 2. Novas.
  insert into public.transactions (
    id, account_id, transaction_date, reference_month, amount_cents, type,
    original_description, description, source, external_id, bank_status, review_status,
    counterparty, provider_category, provider_category_id, operation_type,
    created_at, created_by, updated_at, updated_by
  )
  select r.id, p_account_id, r.transaction_date, r.reference_month, r.amount_cents, r.type,
         r.description, r.description, 'open_finance', r.external_id, r.bank_status, 'pending',
         r.counterparty, r.provider_category, r.provider_category_id, r.operation_type,
         v_at, v_by, v_at, v_by
    from pg_temp.incoming r
  on conflict (source, external_id) where external_id is not null do nothing;
  get diagnostics v_inserted = row_count;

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

revoke execute on function public.upsert_open_finance_transactions(uuid, jsonb, date, jsonb)
  from public, anon, authenticated;
grant execute on function public.upsert_open_finance_transactions(uuid, jsonb, date, jsonb)
  to service_role;
