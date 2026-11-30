-- Fase 6, PR 10: totais dos relatórios (UC-61; 04-banco-de-dados.md, seção 21).

-- Como get_month_totals (G36: a parte do casal, líquida de divisões, reembolsos e baixas; o
-- excedente de reembolso como receita), para as competências de p_from a p_to (primeiro dia
-- do mês) e com o mês, a conta e o dono em cada linha. A privacidade (G37) e os filtros (G38)
-- ficam no back-end.
create function public.get_report_totals(p_from date, p_to date)
returns table (
  reference_month date,
  kind public.category_kind,
  category_id uuid,
  category_name text,
  category_order integer,
  subcategory_id uuid,
  subcategory_name text,
  subcategory_order integer,
  is_private boolean,
  owner_id uuid,
  account_id uuid,
  is_benefit boolean,
  total_cents bigint
)
language sql
stable
set search_path = ''
as $$
  with item_rows as (
    select t.reference_month,
           c.kind,
           c.id as category_id,
           c.name as category_name,
           c.sort_order as category_order,
           s.id as subcategory_id,
           s.name as subcategory_name,
           s.sort_order as subcategory_order,
           s.is_private,
           a.owner_id,
           a.id as account_id,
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
       and t.reference_month between p_from and p_to
       and t.type in ('expense', 'income')
  ),
  income_rows as (
    -- Excedente de reembolso que virou receita (G25), no mês e na conta do reembolso.
    select r.reference_month, c.kind, c.id, c.name, c.sort_order, s.id, s.name, s.sort_order,
           s.is_private, a.owner_id, a.id, a.type = 'benefit', l.amount_cents
      from public.refund_links l
      join public.transactions r on r.id = l.refund_transaction_id
      join public.accounts a on a.id = r.account_id
      join public.subcategories s on s.id = l.income_subcategory_id
      join public.categories c on c.id = s.category_id
     where l.kind = 'income'
       and r.archived_at is null
       and r.reference_month between p_from and p_to
  ),
  write_off_rows as (
    -- Baixa (G27): despesa do casal no mês da baixa, na conta da despesa original.
    select w.reference_month, c.kind, c.id, c.name, c.sort_order, s.id, s.name, s.sort_order,
           s.is_private, a.owner_id, a.id, a.type = 'benefit', w.amount_cents
      from public.refund_write_offs w
      join public.split_shares sh on sh.id = w.split_share_id
      join public.transaction_items i on i.id = sh.transaction_item_id
      join public.transactions t on t.id = i.transaction_id
      join public.accounts a on a.id = t.account_id
      join public.subcategories s on s.id = w.subcategory_id
      join public.categories c on c.id = s.category_id
     where w.archived_at is null
       and w.reference_month between p_from and p_to
       and t.archived_at is null
  ),
  all_rows as (
    select * from item_rows
    union all
    select * from income_rows
    union all
    select * from write_off_rows
  )
  select reference_month, kind, category_id, category_name, category_order, subcategory_id,
         subcategory_name, subcategory_order, is_private, owner_id, account_id, is_benefit,
         sum(amount_cents)::bigint
    from all_rows
   group by reference_month, kind, category_id, category_name, category_order, subcategory_id,
            subcategory_name, subcategory_order, is_private, owner_id, account_id, is_benefit
  having sum(amount_cents) <> 0
   order by reference_month, kind, category_order, subcategory_order;
$$;

revoke all on function public.get_report_totals(date, date) from public, anon, authenticated;
grant execute on function public.get_report_totals(date, date) to service_role;
