-- Fase 2, PR 4: caixa de entrada (UC-23, 04-banco-de-dados.md, seção 16.4).

-- Salvar uma transação pela tela é revisá-la: a manual já nasce revisada; a importada sai da
-- caixa de entrada. Conta, data e valor de uma importada vêm do banco e o back-end os repete.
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

  delete from public.transaction_items where transaction_id = next.id;
  insert into public.transaction_items
  select * from jsonb_populate_recordset(null::public.transaction_items, p_items);
  return true;
end;
$$;

-- Lista: filtro reviewStatus (a caixa de entrada é a lista com reviewStatus = pending).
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

-- Importadas ainda sem itens (não revisadas), por tipo e dono da conta: o painel mostra como
-- "A classificar" e soma no total do mês. A privacidade (o outro vê só o total) fica no back-end.
create function public.get_unclassified_totals(p_reference_month date)
returns table (kind public.category_kind, owner_id uuid, total_cents bigint, transaction_count integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select t.type::text::public.category_kind,
         a.owner_id,
         sum(abs(t.amount_cents))::bigint,
         count(*)::integer
    from public.transactions t
    join public.accounts a on a.id = t.account_id
   where t.archived_at is null
     and t.bank_status <> 'canceled'
     and t.reference_month = p_reference_month
     and t.type in ('expense', 'income')
     and not exists (select 1 from public.transaction_items i where i.transaction_id = t.id)
   group by t.type, a.owner_id;
$$;

revoke execute on function public.get_unclassified_totals(date) from public, anon, authenticated;
grant execute on function public.get_unclassified_totals(date) to service_role;
