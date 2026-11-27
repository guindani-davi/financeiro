-- Fase 3, PR 3: sugestões de vínculo das contas da casa, ação "ligar ao compromisso" nas
-- regras e valor estimado pela média (UC-30, UC-32; 04-banco-de-dados.md, seção 17).

-- Sugestão ignorada: não volta para quem ignorou (como match_dismissals).
create table public.occurrence_dismissals (
  id              uuid        primary key,
  user_id         uuid        not null references public.users (id),
  occurrence_id   uuid        not null references public.commitment_occurrences (id),
  transaction_id  uuid        not null references public.transactions (id),
  dismissed_at    timestamptz not null,
  created_at      timestamptz not null,
  created_by      uuid        not null references public.users (id),
  updated_at      timestamptz not null,
  updated_by      uuid        not null references public.users (id),

  constraint occurrence_dismissals_key unique (user_id, occurrence_id, transaction_id)
);

comment on table public.occurrence_dismissals is 'Sugestões de vínculo com conta da casa que a pessoa ignorou (UC-32).';

create index occurrence_dismissals_occurrence_id_idx on public.occurrence_dismissals (occurrence_id);
create index occurrence_dismissals_transaction_id_idx on public.occurrence_dismissals (transaction_id);
create index occurrence_dismissals_created_by_idx on public.occurrence_dismissals (created_by);
create index occurrence_dismissals_updated_by_idx on public.occurrence_dismissals (updated_by);

alter table public.occurrence_dismissals enable row level security;
revoke all on table public.occurrence_dismissals from public, anon, authenticated;
grant select, insert on table public.occurrence_dismissals to service_role;

select private.enable_auditing('public.occurrence_dismissals');

-- Regra: "ligar ao compromisso" conta como ação.
alter table public.rules add column action_commitment_id uuid references public.commitments (id);
alter table public.rules drop constraint rules_has_action_check;
alter table public.rules add constraint rules_has_action_check
  check (action_type is not null or action_subcategory_id is not null or action_commitment_id is not null);
create index rules_action_commitment_id_idx on public.rules (action_commitment_id);
comment on column public.rules.action_commitment_id is
  'Liga a transação nova à ocorrência prevista do compromisso no mês de competência (UC-32).';

-- Pares ocorrência prevista × transação que podem ser o pagamento (UC-32), entre as
-- transações que quem vê pode ver, menos as que ela ignorou.
create function public.find_occurrence_suggestions(p_viewer_id uuid)
returns table (occurrence_id uuid, transaction_id uuid)
language sql
stable
security invoker
set search_path = ''
as $$
  select o.id, t.id
    from public.commitment_occurrences o
    join public.commitments c on c.id = o.commitment_id
    join public.transactions t
      on t.type = (case when c.kind = 'expense' then 'expense' else 'income' end)::public.transaction_type
     and t.transaction_date between o.due_date - 10 and o.due_date + 10
    join public.accounts a on a.id = t.account_id
   where o.status = 'expected'
     and t.archived_at is null
     and t.bank_status <> 'canceled'
     and (case when c.kind = 'expense' then t.amount_cents < 0 else t.amount_cents > 0 end)
     -- Caixa de entrada é do dono (G13).
     and (t.review_status = 'reviewed' or a.owner_id is null or a.owner_id = p_viewer_id)
     and not exists (select 1 from public.commitment_occurrences x where x.transaction_id = t.id)
     and (
       -- (a) item na subcategoria do compromisso (que nunca é privada);
       exists (
         select 1 from public.transaction_items i
          where i.transaction_id = t.id and i.subcategory_id = c.subcategory_id)
       -- (b) importada ainda sem itens, com valor até 10% do previsto.
       or (
         t.source = 'open_finance'
         and o.expected_amount_cents is not null
         and not exists (select 1 from public.transaction_items i where i.transaction_id = t.id)
         and abs(t.amount_cents) between o.expected_amount_cents * 0.9 and o.expected_amount_cents * 1.1
       )
     )
     and not exists (
       select 1 from public.occurrence_dismissals d
        where d.user_id = p_viewer_id and d.occurrence_id = o.id and d.transaction_id = t.id)
   order by o.due_date, t.transaction_date;
$$;

revoke execute on function public.find_occurrence_suggestions(uuid) from public, anon, authenticated;
grant execute on function public.find_occurrence_suggestions(uuid) to service_role;

-- O upsert do Open Finance passa a receber commitment_id (regra "ligar ao compromisso").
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
      purchase_date date,
      commitment_id uuid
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

  -- Regra "ligar ao compromisso" (UC-32): a nova paga a ocorrência prevista do mês de
  -- competência, se houver uma aberta. Só despesa (ou receita) do tipo do compromisso, para
  -- a checagem da ocorrência nunca derrubar a sincronização.
  update public.commitment_occurrences o
     set status = 'settled', transaction_id = r.id, updated_at = v_at, updated_by = v_by
    from pg_temp.incoming r
    join public.transactions t on t.id = r.id
    join public.commitments c on c.id = r.commitment_id
   where r.commitment_id is not null
     and o.commitment_id = r.commitment_id
     and o.reference_month = r.reference_month
     and o.status = 'expected'
     and c.archived_at is null
     and t.type = (case when c.kind = 'expense' then 'expense' else 'income' end)::public.transaction_type
     and not exists (select 1 from public.commitment_occurrences x where x.transaction_id = r.id);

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

-- accept_match: a conta da casa acompanha o casamento.
create or replace function public.accept_match(
  p_kind text,
  p_first_id uuid,
  p_second_id uuid,
  p_first_updated_at timestamptz,
  p_second_updated_at timestamptz,
  p_link_id uuid,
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
  first_tx public.transactions;
  second_tx public.transactions;
begin
  select * into first_tx from public.transactions
   where id = p_first_id and updated_at = p_first_updated_at and archived_at is null
   for update;
  select * into second_tx from public.transactions
   where id = p_second_id and updated_at = p_second_updated_at and archived_at is null
   for update;
  if first_tx.id is null or second_tx.id is null then
    return false;
  end if;

  if p_kind in ('transfer', 'card_bill_payment') then
    -- Transferência e pagamento de fatura não pagam conta da casa: a ocorrência reabre.
    update public.commitment_occurrences
       set status = 'expected', transaction_id = null, updated_at = v_at, updated_by = v_by
     where transaction_id in (p_first_id, p_second_id);
    -- As duas pontas viram uma transferência (ou um pagamento de fatura), sem itens.
    delete from public.transaction_items where transaction_id in (p_first_id, p_second_id);
    update public.transactions
       set type = p_kind::public.transaction_type,
           transfer_id = p_link_id,
           reference_month = first_tx.reference_month,
           review_status = 'reviewed',
           updated_at = v_at,
           updated_by = v_by
     where id in (p_first_id, p_second_id);
    return true;
  end if;

  if p_kind = 'manual_duplicate' then
    -- A importada herda o que a pessoa já tinha lançado à mão; a manual é arquivada.
    delete from public.transaction_items where transaction_id = p_first_id;
    update public.transaction_items
       set transaction_id = p_first_id, updated_at = v_at, updated_by = v_by
     where transaction_id = p_second_id;
    update public.attachments
       set transaction_id = p_first_id, updated_at = v_at, updated_by = v_by
     where transaction_id = p_second_id;
    update public.transactions
       set type = second_tx.type,
           description = second_tx.description,
           reference_month = second_tx.reference_month,
           review_status = 'reviewed',
           updated_at = v_at,
           updated_by = v_by
     where id = p_first_id;
    -- A conta da casa paga com o manual passa para a importada (se ela não pagar outra).
    update public.commitment_occurrences
       set transaction_id = p_first_id, updated_at = v_at, updated_by = v_by
     where transaction_id = p_second_id
       and not exists (
         select 1 from public.commitment_occurrences x where x.transaction_id = p_first_id);
    update public.transactions
       set archived_at = v_at, updated_at = v_at, updated_by = v_by
     where id = p_second_id;
    return true;
  end if;

  raise exception using errcode = 'P0001', message = 'MATCH_INVALID';
end;
$$;

-- Estimado pela média das últimas pagas.
create or replace function public.ensure_commitment_occurrences(
  p_from_month date,
  p_to_month date,
  p_audit jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_at constant timestamptz := (p_audit ->> 'at')::timestamptz;
  v_by constant uuid := (p_audit ->> 'by')::uuid;
  v_created integer;
begin
  drop table if exists pg_temp.planned;
  create temporary table planned on commit drop as
  select c.id as commitment_id,
         m.month::date as reference_month,
         make_date(
           extract(year from m.month)::integer,
           extract(month from m.month)::integer,
           least(c.due_day, extract(day from (m.month + interval '1 month - 1 day'))::integer)
         ) as due_date,
         case when c.amount_type = 'monthly_input' then null else coalesce(
           -- estimado: média das 3 últimas pagas antes deste mês (UC-30).
           case when c.amount_type = 'estimated' then (
             select round(avg(abs(t.amount_cents)))::bigint
               from (
                 select x.transaction_id
                   from public.commitment_occurrences x
                  where x.commitment_id = c.id
                    and x.status = 'settled'
                    and x.reference_month < m.month
                  order by x.reference_month desc
                  limit 3
               ) last_paid
               join public.transactions t on t.id = last_paid.transaction_id
           ) end,
           (select a.amount_cents
             from public.commitment_amounts a
            where a.commitment_id = c.id and a.valid_from <= m.month
            order by a.valid_from desc
            limit 1)
         ) end as amount_cents,
         coalesce(v_by, c.updated_by) as actor
    from public.commitments c
   cross join generate_series(
     greatest(date_trunc('month', p_from_month), c.start_month),
     date_trunc('month', p_to_month),
     interval '1 month'
   ) as m(month)
   where c.archived_at is null;

  insert into public.commitment_occurrences (
    id, commitment_id, reference_month, due_date, expected_amount_cents,
    created_at, created_by, updated_at, updated_by
  )
  select gen_random_uuid(), p.commitment_id, p.reference_month, p.due_date, p.amount_cents,
         v_at, p.actor, v_at, p.actor
    from pg_temp.planned p
  on conflict (commitment_id, reference_month) do nothing;
  get diagnostics v_created = row_count;

  update public.commitment_occurrences o
     set expected_amount_cents = case when o.is_amount_manual then o.expected_amount_cents else p.amount_cents end,
         due_date = p.due_date,
         updated_at = v_at, updated_by = p.actor
    from pg_temp.planned p
   where o.commitment_id = p.commitment_id
     and o.reference_month = p.reference_month
     and o.status = 'expected'
     and (o.due_date is distinct from p.due_date
          or (not o.is_amount_manual and o.expected_amount_cents is distinct from p.amount_cents));

  return v_created;
end;
$$;
