-- Fase 4, PR 5: benefícios (UC-45; 04-banco-de-dados.md, seção 18).
-- Os totais do mês separam o que passou por contas de benefício (Caju): o painel mostra renda ×
-- benefícios e a composição por tipo de conta, e o orçamento pode ser visto só pelo bolso.

drop function public.get_month_totals(date);

create function public.get_month_totals(p_reference_month date)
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
  is_benefit        boolean,
  total_cents       bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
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
                            and r.archived_at is null and r.bank_status <> 'canceled'), 0)
             as amount_cents
      from public.transactions t
      join public.accounts a on a.id = t.account_id
      join public.transaction_items i on i.transaction_id = t.id
      join public.subcategories s on s.id = i.subcategory_id
      join public.categories c on c.id = s.category_id
     where t.archived_at is null
       and t.bank_status <> 'canceled'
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
       and r.bank_status <> 'canceled'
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
       and t.bank_status <> 'canceled'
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

revoke execute on function public.get_month_totals(date) from public, anon, authenticated;
grant execute on function public.get_month_totals(date) to service_role;
