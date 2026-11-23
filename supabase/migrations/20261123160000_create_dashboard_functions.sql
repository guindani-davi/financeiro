-- Fase 1, PR 7: totais do painel do mês (UC-60, docs/arquitetura/04-banco-de-dados.md, seção 14).
-- Devolve só números, agrupados por subcategoria e dono da conta. A privacidade (juntar a
-- mesada do outro numa linha só) fica no AllowancePrivacyPolicy do back-end.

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
     and t.reference_month = p_reference_month
     and t.type in ('expense', 'income')
   group by c.kind, c.id, c.name, c.sort_order, s.id, s.name, s.sort_order, s.is_private, a.owner_id;
$$;

revoke execute on function public.get_month_totals(date) from public, anon, authenticated;
grant execute on function public.get_month_totals(date) to service_role;
