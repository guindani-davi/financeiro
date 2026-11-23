-- Fase 2, PR 6: faturas de cartão e parcelamentos (UC-18; 04-banco-de-dados.md, seção 16).

create table public.card_bills (
  id                     uuid        primary key,
  account_id             uuid        not null references public.accounts (id),
  external_id            text        not null check (char_length(external_id) between 1 and 100),
  reference_month        date        not null,
  closing_date           date,
  due_date               date        not null,
  total_cents            bigint      not null,
  minimum_payment_cents  bigint,
  paid_cents             bigint      not null default 0,
  created_at             timestamptz not null,
  created_by             uuid        not null references public.users (id),
  updated_at             timestamptz not null,
  updated_by             uuid        not null references public.users (id),

  constraint card_bills_reference_month_first_day_check
    check (reference_month = date_trunc('month', reference_month)::date),
  constraint card_bills_account_id_external_id_key unique (account_id, external_id)
);

comment on table public.card_bills is
  'Faturas fechadas do cartão, como o Pluggy manda (/bills). Competência = mês do vencimento. Valores positivos = devido.';
comment on column public.card_bills.paid_cents is 'Soma dos pagamentos que o banco informa na fatura.';

create index card_bills_account_id_due_date_idx on public.card_bills (account_id, due_date desc);
create index card_bills_created_by_idx on public.card_bills (created_by);
create index card_bills_updated_by_idx on public.card_bills (updated_by);

alter table public.card_bills enable row level security;
revoke all on table public.card_bills from public, anon, authenticated;
grant select, insert, update on table public.card_bills to service_role;

select private.enable_auditing('public.card_bills');

-- Compra no cartão: fatura em que caiu e, se parcelada, qual parcela de quantas. As parcelas
-- da mesma compra se reconhecem por conta + data da compra + total de parcelas + valor.
alter table public.transactions
  add column card_bill_id        uuid references public.card_bills (id),
  add column installment_number  smallint,
  add column installment_count   smallint,
  add column purchase_date       date,
  add constraint transactions_installment_check check (
    (installment_number is null) = (installment_count is null)
    and (installment_number is null or installment_number between 1 and installment_count)
  );

create index transactions_card_bill_id_idx on public.transactions (card_bill_id)
  where card_bill_id is not null;
create index transactions_installments_idx on public.transactions (account_id, purchase_date)
  where installment_count is not null;

-- Faturas de uma conta: insere as novas e atualiza as que mudaram (o banco é a fonte).
create function public.upsert_card_bills(p_account_id uuid, p_rows jsonb, p_audit jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_at constant timestamptz := (p_audit ->> 'at')::timestamptz;
  v_by constant uuid := (p_audit ->> 'by')::uuid;
  v_count integer;
begin
  insert into public.card_bills as b (
    id, account_id, external_id, reference_month, closing_date, due_date, total_cents,
    minimum_payment_cents, paid_cents, created_at, created_by, updated_at, updated_by
  )
  select r.id, p_account_id, r.external_id, r.reference_month, r.closing_date, r.due_date,
         r.total_cents, r.minimum_payment_cents, r.paid_cents, v_at, v_by, v_at, v_by
    from jsonb_to_recordset(p_rows) as r(
      id uuid, external_id text, reference_month date, closing_date date, due_date date,
      total_cents bigint, minimum_payment_cents bigint, paid_cents bigint)
  on conflict (account_id, external_id) do update
     set reference_month = excluded.reference_month,
         closing_date = excluded.closing_date,
         due_date = excluded.due_date,
         total_cents = excluded.total_cents,
         minimum_payment_cents = excluded.minimum_payment_cents,
         paid_cents = excluded.paid_cents,
         updated_at = excluded.updated_at,
         updated_by = excluded.updated_by
   where (b.reference_month, b.closing_date, b.due_date, b.total_cents,
          b.minimum_payment_cents, b.paid_cents)
         is distinct from (excluded.reference_month, excluded.closing_date, excluded.due_date,
          excluded.total_cents, excluded.minimum_payment_cents, excluded.paid_cents);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.upsert_card_bills(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.upsert_card_bills(uuid, jsonb, jsonb) to service_role;

-- As linhas da sincronização trazem também a fatura (bill_external_id) e a parcela.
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
      items jsonb,
      bill_external_id text,
      installment_number smallint,
      installment_count smallint,
      purchase_date date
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
    card_bill_id, installment_number, installment_count, purchase_date,
    created_at, created_by, updated_at, updated_by
  )
  select r.id, p_account_id, r.transaction_date, r.reference_month, r.amount_cents, r.type,
         r.description, r.description, 'open_finance', r.external_id, r.bank_status,
         coalesce(r.review_status, 'pending'),
         r.counterparty, r.provider_category, r.provider_category_id, r.operation_type,
         (select b.id from public.card_bills b
           where b.account_id = p_account_id and b.external_id = r.bill_external_id),
         r.installment_number, r.installment_count, r.purchase_date,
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

  -- Fatura e parcela das que já existiam (a fatura só aparece no Pluggy depois que fecha).
  update public.transactions t
     set card_bill_id = b.id,
         installment_number = r.installment_number,
         installment_count = r.installment_count,
         purchase_date = r.purchase_date,
         updated_at = v_at,
         updated_by = v_by
    from pg_temp.incoming r
    left join public.card_bills b
      on b.account_id = p_account_id and b.external_id = r.bill_external_id
   where t.source = 'open_finance'
     and t.external_id = r.external_id
     and t.account_id = p_account_id
     and (t.card_bill_id, t.installment_number, t.installment_count, t.purchase_date)
         is distinct from (b.id, r.installment_number, r.installment_count, r.purchase_date);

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
