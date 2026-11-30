-- Virada para o app 100% manual (2026-11-30; 04-banco-de-dados.md, seção 20).
-- Sai tudo o que existia para o Pluggy/Open Finance. Os lançamentos importados são arquivados
-- (decisão do Davi: recomeçar à mão) e as contas ligadas viram manuais. Faturas e parcelas do
-- cartão (card_bills e as colunas de parcela) ficam para o PR 5 (cartões manuais).

-- 1. Dados: importados arquivados; contas sem vínculo com o banco.
update public.transactions
   set archived_at = now(), updated_at = now(), updated_by = created_by
 where source = 'open_finance' and archived_at is null;

update public.accounts
   set source = 'manual', connection_id = null, external_id = null,
       updated_at = now(), updated_by = created_by
 where source = 'open_finance';

delete from public.notification_preferences where type = 'review_pending';
delete from public.notifications where type = 'review_pending';

-- As checagens adiadas dos lançamentos arquivados rodam aqui, antes de mexer nas tabelas.
set constraints all immediate;

-- 2. Funções só do Open Finance e das sugestões automáticas.
drop function public.upsert_open_finance_transactions(uuid, jsonb, date, jsonb);
drop function public.upsert_card_bills(uuid, jsonb, jsonb);
drop function public.classify_imported_transaction(uuid, public.transaction_type, jsonb, public.review_status, timestamptz, jsonb);
drop function public.find_match_suggestions(uuid);
drop function public.accept_match(text, uuid, uuid, timestamptz, timestamptz, uuid, jsonb);
drop function public.get_unclassified_totals(date);
drop function public.find_refund_suggestions(uuid);
drop function public.move_opening_balance(uuid, date, date, jsonb);

drop trigger accounts_connection_owner on public.accounts;
drop function private.check_account_connection_owner();

-- 3. Tabelas: casamentos, regras, sugestões de reembolso ignoradas, sincronização, conexões e
-- credenciais do Pluggy.
drop table public.match_dismissals;
drop table public.rules;
drop table public.refund_dismissals;
drop table public.sync_runs;
alter table public.accounts drop constraint accounts_connection_id_fkey;
drop table public.open_finance_connections;
drop table public.provider_credentials;

-- 4. Funções reescritas sem os filtros de importação (cancelado pelo banco, a revisar, G13).
CREATE OR REPLACE FUNCTION private.check_occurrence_transaction()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
declare
  v_kind public.category_kind;
begin
  if new.transaction_id is null then
    return null;
  end if;
  select c.kind into v_kind from public.commitments c where c.id = new.commitment_id;
  if not exists (
    select 1
      from public.transactions t
     where t.id = new.transaction_id
       and t.archived_at is null
       and t.type = (case when v_kind = 'expense' then 'expense' else 'income' end)::public.transaction_type
       and (case when v_kind = 'expense' then t.amount_cents < 0 else t.amount_cents > 0 end)
       and not (
         exists (select 1 from public.transaction_items i where i.transaction_id = t.id)
         and not exists (
           select 1
             from public.transaction_items i
             join public.subcategories s on s.id = i.subcategory_id
            where i.transaction_id = t.id and not s.is_private
         )
       )
  ) then
    raise exception using errcode = 'P0001', message = 'OCCURRENCE_TRANSACTION_INVALID';
  end if;
  return null;
end;
$$;

CREATE OR REPLACE FUNCTION private.check_refund_write_offs()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
begin
  if new.archived_at is not null then
    return null;
  end if;
  if exists (
    select 1
      from public.subcategories s
      join public.categories c on c.id = s.category_id
     where s.id = new.subcategory_id
       and (c.kind <> 'expense' or s.is_private)
  ) or exists (
    select 1
      from public.split_shares sh
     where sh.id = new.split_share_id
       and (select coalesce(sum(l.amount_cents), 0)
              from public.refund_links l
              join public.transactions r on r.id = l.refund_transaction_id
             where l.split_share_id = sh.id
               and r.archived_at is null)
         + (select coalesce(sum(w.amount_cents), 0)
              from public.refund_write_offs w
             where w.split_share_id = sh.id and w.archived_at is null) > sh.expected_amount_cents
  ) then
    raise exception using errcode = 'P0001', message = 'REFUND_WRITE_OFF_INVALID';
  end if;
  return null;
end;
$$;

CREATE OR REPLACE FUNCTION public.get_account_balances()
 RETURNS TABLE(account_id uuid, balance_cents bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $$
  select a.id, a.opening_balance_cents + coalesce(sum(t.amount_cents), 0)::bigint
    from public.accounts a
    left join public.transactions t
      on t.account_id = a.id and t.archived_at is null
   group by a.id;
$$;

CREATE OR REPLACE FUNCTION public.get_allowance_spending(p_from_month date, p_to_month date)
 RETURNS TABLE(owner_id uuid, reference_month date, subcategory_id uuid, subcategory_name text, total_cents bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $$
  select a.owner_id, t.reference_month, s.id, s.name, sum(i.amount_cents)::bigint
    from public.transactions t
    join public.accounts a on a.id = t.account_id
    join public.transaction_items i on i.transaction_id = t.id
    join public.subcategories s on s.id = i.subcategory_id
   where s.is_private
     and a.owner_id is not null
     and t.archived_at is null
     and t.type = 'expense'
     and t.reference_month between p_from_month and p_to_month
   group by a.owner_id, t.reference_month, s.id, s.name;
$$;

CREATE OR REPLACE FUNCTION public.get_month_totals(p_reference_month date)
 RETURNS TABLE(kind category_kind, category_id uuid, category_name text, category_order integer, subcategory_id uuid, subcategory_name text, subcategory_order integer, is_private boolean, owner_id uuid, is_benefit boolean, total_cents bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $$
  with item_rows as (
    select c.kind,
           c.id as category_id,
           c.name as category_name,
           c.sort_order as category_order,
           s.id as subcategory_id,
           s.name as subcategory_name,
           s.sort_order as subcategory_order,
           s.is_private,
           a.owner_id,
           a.type = 'benefit' as is_benefit,
           i.amount_cents
             - coalesce((select sum(sh.expected_amount_cents) from public.split_shares sh
                          where sh.transaction_item_id = i.id), 0)
             - coalesce((select sum(l.amount_cents)
                           from public.refund_links l
                           join public.transactions r on r.id = l.refund_transaction_id
                          where l.transaction_item_id = i.id
                            and r.archived_at is null), 0)
             as amount_cents
      from public.transactions t
      join public.accounts a on a.id = t.account_id
      join public.transaction_items i on i.transaction_id = t.id
      join public.subcategories s on s.id = i.subcategory_id
      join public.categories c on c.id = s.category_id
     where t.archived_at is null
       and t.reference_month = p_reference_month
       and t.type in ('expense', 'income')
  ),
  income_rows as (
    -- Excedente de reembolso que virou receita (G25), no mês do reembolso.
    select c.kind, c.id, c.name, c.sort_order, s.id, s.name, s.sort_order, s.is_private,
           a.owner_id, a.type = 'benefit', l.amount_cents
      from public.refund_links l
      join public.transactions r on r.id = l.refund_transaction_id
      join public.accounts a on a.id = r.account_id
      join public.subcategories s on s.id = l.income_subcategory_id
      join public.categories c on c.id = s.category_id
     where l.kind = 'income'
       and r.archived_at is null
       and r.reference_month = p_reference_month
  ),
  write_off_rows as (
    -- Baixa (G27): o que a pessoa não vai devolver vira despesa do casal no mês da baixa, na
    -- subcategoria escolhida; o dono é o da conta da despesa original.
    select c.kind, c.id, c.name, c.sort_order, s.id, s.name, s.sort_order, s.is_private,
           a.owner_id, a.type = 'benefit', w.amount_cents
      from public.refund_write_offs w
      join public.split_shares sh on sh.id = w.split_share_id
      join public.transaction_items i on i.id = sh.transaction_item_id
      join public.transactions t on t.id = i.transaction_id
      join public.accounts a on a.id = t.account_id
      join public.subcategories s on s.id = w.subcategory_id
      join public.categories c on c.id = s.category_id
     where w.archived_at is null
       and w.reference_month = p_reference_month
       and t.archived_at is null
  ),
  all_rows as (
    select * from item_rows
    union all
    select * from income_rows
    union all
    select * from write_off_rows
  )
  select kind, category_id, category_name, category_order, subcategory_id, subcategory_name,
         subcategory_order, is_private, owner_id, is_benefit, sum(amount_cents)::bigint
    from all_rows
   group by kind, category_id, category_name, category_order, subcategory_id, subcategory_name,
            subcategory_order, is_private, owner_id, is_benefit
  -- Item todo de outras pessoas ou todo estornado: nada para o casal.
  having sum(amount_cents) <> 0;
$$;

CREATE OR REPLACE FUNCTION public.get_open_shares(p_person_id uuid)
 RETURNS TABLE(split_share_id uuid, person_id uuid, transaction_id uuid, transaction_item_id uuid, subcategory_id uuid, transaction_date date, description text, subcategory_name text, expected_amount_cents bigint, received_amount_cents bigint, written_off_amount_cents bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $$
  select sh.id, sh.person_id, t.id, i.id, s.id, t.transaction_date, t.description, s.name,
         sh.expected_amount_cents, r.received, w.written_off
    from public.split_shares sh
    join public.transaction_items i on i.id = sh.transaction_item_id
    join public.transactions t on t.id = i.transaction_id
    join public.subcategories s on s.id = i.subcategory_id
    cross join lateral (
      select coalesce(sum(l.amount_cents), 0)::bigint as received
        from public.refund_links l
        join public.transactions rt on rt.id = l.refund_transaction_id
       where l.split_share_id = sh.id
         and rt.archived_at is null
    ) r
    cross join lateral (
      select coalesce(sum(wo.amount_cents), 0)::bigint as written_off
        from public.refund_write_offs wo
       where wo.split_share_id = sh.id and wo.archived_at is null
    ) w
   where (p_person_id is null or sh.person_id = p_person_id)
     and t.archived_at is null
     and r.received + w.written_off < sh.expected_amount_cents
   order by t.transaction_date, t.id, sh.id;
$$;

CREATE OR REPLACE FUNCTION public.get_receivables()
 RETURNS TABLE(person_id uuid, expected_amount_cents bigint, received_amount_cents bigint, written_off_amount_cents bigint, credit_amount_cents bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $$
  with shares as (
    select sh.person_id,
           sum(sh.expected_amount_cents)::bigint as expected,
           coalesce(sum((select sum(l.amount_cents)
                           from public.refund_links l
                           join public.transactions rt on rt.id = l.refund_transaction_id
                          where l.split_share_id = sh.id
                            and rt.archived_at is null)), 0)::bigint
             as received,
           coalesce(sum((select sum(w.amount_cents) from public.refund_write_offs w
                          where w.split_share_id = sh.id and w.archived_at is null)), 0)::bigint
             as written_off
      from public.split_shares sh
      join public.transaction_items i on i.id = sh.transaction_item_id
      join public.transactions t on t.id = i.transaction_id
     where t.archived_at is null
     group by sh.person_id
  ),
  credits as (
    select l.person_id, sum(l.amount_cents)::bigint as credit
      from public.refund_links l
      join public.transactions rt on rt.id = l.refund_transaction_id
     where l.kind = 'credit'
       and rt.archived_at is null
     group by l.person_id
  )
  select p.id, coalesce(s.expected, 0), coalesce(s.received, 0), coalesce(s.written_off, 0),
         coalesce(c.credit, 0)
    from public.people p
    left join shares s on s.person_id = p.id
    left join credits c on c.person_id = p.id
   where s.person_id is not null or c.person_id is not null;
$$;

CREATE OR REPLACE FUNCTION private.check_refund_links()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
declare
  v_refund uuid;
  v_share uuid;
  v_item uuid;
begin
  if tg_table_name = 'refund_links' then
    v_refund := new.refund_transaction_id;
  elsif tg_table_name = 'split_shares' then
    v_share := new.id;
  else
    v_item := new.id;
  end if;

  -- O reembolso: entrada, ativo, tipo refund, vínculos até o valor.
  if v_refund is not null and exists (
    select 1
      from public.transactions r
     where r.id = v_refund
       and (r.type <> 'refund' or r.amount_cents <= 0 or r.archived_at is not null
            or (select coalesce(sum(l.amount_cents), 0) from public.refund_links l
                 where l.refund_transaction_id = r.id) > r.amount_cents)
  ) then
    raise exception using errcode = 'P0001', message = 'REFUND_LINKS_INVALID';
  end if;

  -- Partes: recebido + baixado até o esperado.
  if exists (
    select 1
      from public.split_shares sh
     where (sh.id = v_share
            or sh.id in (select l.split_share_id from public.refund_links l
                          where l.refund_transaction_id = v_refund and l.kind = 'share'))
       and (select coalesce(sum(l.amount_cents), 0)
              from public.refund_links l
              join public.transactions r on r.id = l.refund_transaction_id
             where l.split_share_id = sh.id
               and r.archived_at is null)
         + (select coalesce(sum(w.amount_cents), 0)
              from public.refund_write_offs w
             where w.split_share_id = sh.id and w.archived_at is null) > sh.expected_amount_cents
  ) then
    raise exception using errcode = 'P0001', message = 'REFUND_LINKS_INVALID';
  end if;

  -- Itens: despesa fora da mesada, estornos até a parte do casal.
  if exists (
    select 1
      from public.transaction_items i
      join public.transactions t on t.id = i.transaction_id
      join public.subcategories s on s.id = i.subcategory_id
     where (i.id = v_item
            or i.id in (select l.transaction_item_id from public.refund_links l
                         where l.refund_transaction_id = v_refund and l.kind = 'item'))
       and exists (select 1 from public.refund_links l where l.transaction_item_id = i.id)
       and (t.type <> 'expense' or s.is_private
            or (select coalesce(sum(l.amount_cents), 0)
                  from public.refund_links l
                  join public.transactions r on r.id = l.refund_transaction_id
                 where l.transaction_item_id = i.id
                   and r.archived_at is null)
               > i.amount_cents - (select coalesce(sum(sh.expected_amount_cents), 0)
                                     from public.split_shares sh
                                    where sh.transaction_item_id = i.id))
  ) then
    raise exception using errcode = 'P0001', message = 'REFUND_LINKS_INVALID';
  end if;

  -- Receita: subcategoria de receita, não privada.
  if v_refund is not null and exists (
    select 1
      from public.refund_links l
      join public.subcategories s on s.id = l.income_subcategory_id
      join public.categories c on c.id = s.category_id
     where l.refund_transaction_id = v_refund
       and l.kind = 'income'
       and (c.kind <> 'income' or s.is_private)
  ) then
    raise exception using errcode = 'P0001', message = 'REFUND_LINKS_INVALID';
  end if;

  return null;
end;
$$;

CREATE OR REPLACE FUNCTION public.find_refund_purchases(p_viewer_id uuid, p_refund_id uuid)
 RETURNS TABLE(transaction_id uuid, transaction_item_id uuid, transaction_date date, description text, subcategory_name text, transaction_amount_cents bigint, couple_amount_cents bigint, refunded_amount_cents bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $$
  select t.id, i.id, t.transaction_date, t.description, s.name, -t.amount_cents,
         i.amount_cents - coalesce((select sum(sh.expected_amount_cents) from public.split_shares sh
                                     where sh.transaction_item_id = i.id), 0),
         coalesce((select sum(l.amount_cents)
                     from public.refund_links l
                     join public.transactions rt on rt.id = l.refund_transaction_id
                    where l.transaction_item_id = i.id
                      and l.refund_transaction_id <> p_refund_id
                      and rt.archived_at is null), 0)::bigint
    from public.transactions r
    join public.transactions t
      on t.transaction_date between r.transaction_date - 90 and r.transaction_date
    join public.accounts a on a.id = t.account_id
    join public.transaction_items i on i.transaction_id = t.id
    join public.subcategories s on s.id = i.subcategory_id
   where r.id = p_refund_id
     and t.type = 'expense'
     and t.archived_at is null
     and not s.is_private
   order by (t.account_id = r.account_id and -t.amount_cents = r.amount_cents) desc,
            t.account_id = r.account_id desc, t.transaction_date desc, t.id, i.id
   limit 200;
$$;

CREATE OR REPLACE FUNCTION public.find_occurrence_suggestions(p_viewer_id uuid)
 RETURNS TABLE(occurrence_id uuid, transaction_id uuid)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $$
  select o.id, t.id
    from public.commitment_occurrences o
    join public.commitments c on c.id = o.commitment_id
    join public.transactions t
      on t.type = (case when c.kind = 'expense' then 'expense' else 'income' end)::public.transaction_type
     and t.transaction_date between o.due_date - 10 and o.due_date + 10
    join public.accounts a on a.id = t.account_id
   where o.status = 'expected'
     and t.archived_at is null
     and (case when c.kind = 'expense' then t.amount_cents < 0 else t.amount_cents > 0 end)
     and not exists (select 1 from public.commitment_occurrences x where x.transaction_id = t.id)
     and (
       -- Item na subcategoria do compromisso (que nunca é privada).
       exists (
         select 1 from public.transaction_items i
          where i.transaction_id = t.id and i.subcategory_id = c.subcategory_id)
     )
     and not exists (
       select 1 from public.occurrence_dismissals d
        where d.user_id = p_viewer_id and d.occurrence_id = o.id and d.transaction_id = t.id)
   order by o.due_date, t.transaction_date;
$$;

CREATE OR REPLACE FUNCTION public.list_transactions(p_viewer_id uuid, p_filters jsonb, p_page integer, p_limit integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $$
  with visible as (
    select t.*, a.owner_id as account_owner_id
      from public.transactions t
      join public.accounts a on a.id = t.account_id
     where t.archived_at is null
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

CREATE OR REPLACE FUNCTION public.update_transaction_with_items(p_transaction jsonb, p_items jsonb, p_expected_updated_at timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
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

CREATE OR REPLACE FUNCTION public.create_transaction_with_items(p_transaction jsonb, p_items jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
begin
  insert into public.transactions
  select * from jsonb_populate_record(null::public.transactions, p_transaction);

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

CREATE OR REPLACE FUNCTION public.create_transfer(p_outgoing jsonb, p_incoming jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
begin
  insert into public.transactions
  select * from jsonb_populate_record(null::public.transactions, p_outgoing);
  insert into public.transactions
  select * from jsonb_populate_record(null::public.transactions, p_incoming);
  return (p_outgoing ->> 'transfer_id')::uuid;
end;
$$;

CREATE OR REPLACE FUNCTION private.check_transaction_integrity()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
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

  select t.type, t.amount_cents, t.transfer_id, t.archived_at, a.owner_id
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

  -- Arquivada não conta em lugar nenhum: as regras de itens não se aplicam (inclusive aos
  -- lançamentos importados que foram arquivados na virada para o manual). As pontas da
  -- transferência, mais abaixo, continuam conferidas.
  if tx.archived_at is null then
  -- Despesa e receita: itens somando o valor.
  if tx.type in ('expense', 'income') then
    if item_count = 0 or item_sum <> abs(tx.amount_cents) then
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

CREATE OR REPLACE FUNCTION private.reopen_occurrences_of_removed_transaction()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
begin
  if new.archived_at is not null and old.archived_at is null then
    update public.commitment_occurrences o
       set status = 'expected', transaction_id = null,
           updated_at = new.updated_at, updated_by = new.updated_by
     where o.transaction_id = new.id;
  end if;
  return null;
end;
$$;

drop trigger transactions_reopen_occurrences on public.transactions;
create trigger transactions_reopen_occurrences
  after update of archived_at on public.transactions
  for each row execute function private.reopen_occurrences_of_removed_transaction();

-- 5. Colunas e tipos do Open Finance.
alter table public.accounts
  drop constraint accounts_source_link_check,
  drop column source,
  drop column connection_id,
  drop column external_id;

alter table public.transactions
  drop constraint transactions_manual_is_posted_and_reviewed_check,
  drop constraint transactions_source_external_id_check,
  drop column source,
  drop column external_id,
  drop column bank_status,
  drop column review_status,
  drop column counterparty,
  drop column provider_category,
  drop column provider_category_id,
  drop column operation_type;

drop type public.account_source;
drop type public.connection_status;
drop type public.transaction_source;
drop type public.bank_status;
drop type public.review_status;
drop type public.sync_status;
