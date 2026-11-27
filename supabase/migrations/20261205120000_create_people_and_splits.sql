-- Fase 4, PR 2: pessoas e rateio (UC-40, UC-41; 04-banco-de-dados.md, seção 18).

-- Pessoas com quem o casal divide gastos. Do casal (G21).
create table public.people (
  id           uuid        primary key,
  name         text        not null check (char_length(btrim(name)) between 1 and 80),
  document     text        check (document ~ '^([0-9]{11}|[0-9]{14})$'),
  pix_key      text        check (char_length(btrim(pix_key)) between 1 and 100),
  notes        text        check (char_length(notes) <= 500),
  archived_at  timestamptz,
  created_at   timestamptz not null,
  created_by   uuid        not null references public.users (id),
  updated_at   timestamptz not null,
  updated_by   uuid        not null references public.users (id)
);

comment on table public.people is 'Terceiros com quem o casal divide gastos (UC-40). O documento serve às sugestões de reembolso.';
comment on column public.people.document is 'CPF ou CNPJ, só dígitos.';

create unique index people_name_key on public.people (lower(name)) where archived_at is null;
create index people_created_by_idx on public.people (created_by);
create index people_updated_by_idx on public.people (updated_by);

-- Parte de uma pessoa num item de despesa (UC-41). Recriada com os itens a cada edição.
create table public.split_shares (
  id                     uuid        primary key,
  transaction_item_id    uuid        not null references public.transaction_items (id) on delete cascade,
  person_id              uuid        not null references public.people (id),
  expected_amount_cents  bigint      not null check (expected_amount_cents > 0),
  created_at             timestamptz not null,
  created_by             uuid        not null references public.users (id),
  updated_at             timestamptz not null,
  updated_by             uuid        not null references public.users (id),

  constraint split_shares_item_person_key unique (transaction_item_id, person_id)
);

comment on table public.split_shares is
  'Parte de uma pessoa num item de despesa (UC-41). A parte do casal é o item menos as partes (G22).';

create index split_shares_person_id_idx on public.split_shares (person_id);
create index split_shares_created_by_idx on public.split_shares (created_by);
create index split_shares_updated_by_idx on public.split_shares (updated_by);

alter table public.people enable row level security;
alter table public.split_shares enable row level security;
revoke all on table public.people, public.split_shares from public, anon, authenticated;
grant select, insert, update on table public.people to service_role;
-- Apagável como transaction_items: recriada na edição; o log guarda o que havia.
grant select, insert, update, delete on table public.split_shares to service_role;

select private.enable_auditing('public.people');
select private.enable_auditing('public.split_shares');

-- Integridade (adiada, como a dos itens): item de despesa, não privado (G23), e as partes
-- somando no máximo o item. Vale ao gravar partes, ao mudar o item (valor, subcategoria, como na
-- reclassificação) e ao mudar o tipo da transação.
create function private.check_split_shares()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item uuid;
  v_transaction uuid;
begin
  if tg_table_name = 'split_shares' then
    v_item := new.transaction_item_id;
  elsif tg_table_name = 'transaction_items' then
    v_item := new.id;
  else
    v_transaction := new.id;
  end if;

  if exists (
    select 1
      from public.transaction_items i
      join public.transactions t on t.id = i.transaction_id
      join public.subcategories s on s.id = i.subcategory_id
      join lateral (
        select sum(sh.expected_amount_cents) as total
          from public.split_shares sh
         where sh.transaction_item_id = i.id
      ) shares on true
     where shares.total is not null
       and ((v_item is not null and i.id = v_item)
            or (v_transaction is not null and i.transaction_id = v_transaction))
       and (t.type <> 'expense' or s.is_private or shares.total > i.amount_cents)
  ) then
    raise exception using errcode = 'P0001', message = 'SPLIT_SHARES_INVALID';
  end if;
  return null;
end;
$$;

create constraint trigger split_shares_integrity
  after insert or update on public.split_shares
  deferrable initially deferred
  for each row execute function private.check_split_shares();

create constraint trigger transaction_items_shares_integrity
  after update of amount_cents, subcategory_id on public.transaction_items
  deferrable initially deferred
  for each row execute function private.check_split_shares();

create constraint trigger transactions_shares_integrity
  after update of type on public.transactions
  deferrable initially deferred
  for each row execute function private.check_split_shares();

-- Criar e editar uma transação gravam as partes de cada item.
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

  -- Partes de pessoas de cada item (UC-41), com a auditoria do item.
  insert into public.split_shares (
    id, transaction_item_id, person_id, expected_amount_cents,
    created_at, created_by, updated_at, updated_by
  )
  select (s ->> 'id')::uuid, (i ->> 'id')::uuid, (s ->> 'person_id')::uuid,
         (s ->> 'expected_amount_cents')::bigint,
         (i ->> 'created_at')::timestamptz, (i ->> 'created_by')::uuid,
         (i ->> 'updated_at')::timestamptz, (i ->> 'updated_by')::uuid
    from jsonb_array_elements(p_items) i
   cross join lateral jsonb_array_elements(coalesce(i -> 'shares', '[]'::jsonb)) s;

  return (p_transaction ->> 'id')::uuid;
end;
$$;

create or replace function public.update_transaction_with_items(
  p_transaction jsonb,
  p_items jsonb,
  p_expected_updated_at timestamptz
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  next public.transactions := jsonb_populate_record(null::public.transactions, p_transaction);
begin
  update public.transactions t
     set account_id = next.account_id,
         transaction_date = next.transaction_date,
         reference_month = next.reference_month,
         amount_cents = next.amount_cents,
         type = next.type,
         description = next.description,
         review_status = 'reviewed',
         updated_at = next.updated_at,
         updated_by = next.updated_by
   where t.id = next.id
     and t.updated_at = p_expected_updated_at
     and t.archived_at is null;
  if not found then
    return false;
  end if;

  -- As partes saem junto (on delete cascade) e voltam com os itens.
  delete from public.transaction_items where transaction_id = next.id;
  insert into public.transaction_items
  select * from jsonb_populate_recordset(null::public.transaction_items, p_items);

  -- Partes de pessoas de cada item (UC-41), com a auditoria do item.
  insert into public.split_shares (
    id, transaction_item_id, person_id, expected_amount_cents,
    created_at, created_by, updated_at, updated_by
  )
  select (s ->> 'id')::uuid, (i ->> 'id')::uuid, (s ->> 'person_id')::uuid,
         (s ->> 'expected_amount_cents')::bigint,
         (i ->> 'created_at')::timestamptz, (i ->> 'created_by')::uuid,
         (i ->> 'updated_at')::timestamptz, (i ->> 'updated_by')::uuid
    from jsonb_array_elements(p_items) i
   cross join lateral jsonb_array_elements(coalesce(i -> 'shares', '[]'::jsonb)) s;
  return true;
end;
$$;

-- A lista devolve as partes de cada item (ninguém vê partes de item privado: não existem, G23).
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
       and (p_filters ->> 'reviewStatus' is null
            or t.review_status::text = p_filters ->> 'reviewStatus')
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
                          'is_private', s.is_private,
                          'shares', coalesce((
                            select jsonb_agg(jsonb_build_object(
                                     'person_id', sh.person_id,
                                     'expected_amount_cents', sh.expected_amount_cents
                                   ) order by sh.created_at, sh.id)
                              from public.split_shares sh
                             where sh.transaction_item_id = i.id
                          ), '[]'::jsonb)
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

-- O upsert do Open Finance aceita partes nos itens (cópia da parcela anterior).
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

  -- Partes copiadas da parcela anterior da mesma compra (UC-41, decisão de 2026-11-27).
  insert into public.split_shares (
    id, transaction_item_id, person_id, expected_amount_cents,
    created_at, created_by, updated_at, updated_by
  )
  select (s ->> 'id')::uuid, (i ->> 'id')::uuid, (s ->> 'person_id')::uuid,
         (s ->> 'expected_amount_cents')::bigint, v_at, v_by, v_at, v_by
    from pg_temp.incoming r
    join public.transactions t on t.id = r.id
   cross join lateral jsonb_array_elements(coalesce(r.items, '[]'::jsonb)) as i
   cross join lateral jsonb_array_elements(coalesce(i -> 'shares', '[]'::jsonb)) as s;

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

-- Totais do mês: só a parte do casal (G22). Painel, orçamento e previsto x realizado usam esta função.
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
         sum(i.amount_cents - coalesce((
           select sum(sh.expected_amount_cents)
             from public.split_shares sh
            where sh.transaction_item_id = i.id
         ), 0))::bigint
    from public.transactions t
    join public.accounts a on a.id = t.account_id
    join public.transaction_items i on i.transaction_id = t.id
    join public.subcategories s on s.id = i.subcategory_id
    join public.categories c on c.id = s.category_id
   where t.archived_at is null
     and t.bank_status <> 'canceled'
     and t.reference_month = p_reference_month
     and t.type in ('expense', 'income')
   group by c.kind, c.id, c.name, c.sort_order, s.id, s.name, s.sort_order, s.is_private, a.owner_id
  -- Item todo de outras pessoas: nada para o casal.
  having sum(i.amount_cents - coalesce((
           select sum(sh.expected_amount_cents)
             from public.split_shares sh
            where sh.transaction_item_id = i.id
         ), 0)) <> 0;
$$;
