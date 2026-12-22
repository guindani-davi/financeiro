-- Lançamentos (UC-16): mais filtros na lista e a soma do resultado.
--   - categoryId: algum item numa subcategoria da categoria;
--   - amountMinCents / amountMaxCents: o valor do lançamento, sem sinal;
--   - personId: alguma pessoa com parte num item (o que ela deve);
--   - sum_cents: a soma (com sinal) de tudo o que o filtro encontrou, não só da página.
-- Categoria e pessoa seguem a privacidade da mesada (UC-17), como a subcategoria: um item
-- privado na conta do outro não faz o lançamento aparecer.

create or replace function public.list_transactions(
  p_viewer_id uuid,
  p_filters jsonb,
  p_page integer,
  p_limit integer
)
returns jsonb
language sql
stable
set search_path = ''
as $$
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
       and (p_filters ->> 'categoryId' is null or exists (
             select 1
               from public.transaction_items i
               join public.subcategories s on s.id = i.subcategory_id
              where i.transaction_id = t.id
                and s.category_id = (p_filters ->> 'categoryId')::uuid
                and (not s.is_private or a.owner_id = p_viewer_id)
           ))
       and (p_filters ->> 'amountMinCents' is null
            or abs(t.amount_cents) >= (p_filters ->> 'amountMinCents')::bigint)
       and (p_filters ->> 'amountMaxCents' is null
            or abs(t.amount_cents) <= (p_filters ->> 'amountMaxCents')::bigint)
       and (p_filters ->> 'personId' is null or exists (
             select 1
               from public.transaction_items i
               join public.subcategories s on s.id = i.subcategory_id
               join public.split_shares sh on sh.transaction_item_id = i.id
              where i.transaction_id = t.id
                and sh.person_id = (p_filters ->> 'personId')::uuid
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
    'sum_cents', (select coalesce(sum(amount_cents), 0) from visible),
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
