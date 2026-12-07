-- A receber no Início (UC-60, UC-44): o que as pessoas ainda devem das partes de lançamentos da
-- competência (do mês) e das competências anteriores (atrasado). Em aberto, como em
-- get_open_shares: esperado − reembolsos ativos ligados à parte − baixas ativas. Cada parcela de
-- uma compra parcelada é um lançamento, então fica no mês dela. O crédito das pessoas não abate
-- uma parte específica e fica de fora (entra só no total de get_receivables).
create function public.get_month_receivables(p_reference_month date)
returns table (
  month_open_cents   bigint,
  overdue_open_cents bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with open_shares as (
    select t.reference_month,
           sh.expected_amount_cents - r.received - w.written_off as open_cents
      from public.split_shares sh
      join public.transaction_items i on i.id = sh.transaction_item_id
      join public.transactions t on t.id = i.transaction_id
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
     where t.archived_at is null
       and t.reference_month <= p_reference_month
       and r.received + w.written_off < sh.expected_amount_cents
  )
  select coalesce(sum(open_cents) filter (where reference_month = p_reference_month), 0)::bigint,
         coalesce(sum(open_cents) filter (where reference_month < p_reference_month), 0)::bigint
    from open_shares;
$$;

revoke execute on function public.get_month_receivables(date) from public, anon, authenticated;
grant execute on function public.get_month_receivables(date) to service_role;
