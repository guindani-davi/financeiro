-- Auditoria de segurança (run-1): a lista de compras para ligar a um reembolso devolvia o total da
-- compra mesmo quando ela era de outro dono e tinha itens da mesada, e o total menos os itens
-- visíveis revelava o valor privado. Agora o total de compra de outro dono é a soma dos itens
-- visíveis. Nada mais muda: mesmas linhas, colunas e ordem.

CREATE OR REPLACE FUNCTION public.find_refund_purchases(p_viewer_id uuid, p_refund_id uuid)
 RETURNS TABLE(transaction_id uuid, transaction_item_id uuid, transaction_date date, description text, subcategory_name text, transaction_amount_cents bigint, couple_amount_cents bigint, refunded_amount_cents bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $$
  select t.id, i.id, t.transaction_date, t.description, s.name,
         -- Compra de outro dono: só a soma dos itens não privados, como no `redact` da
         -- AllowancePrivacyPolicy; o total revelaria a parte da mesada (P2).
         case when a.owner_id is null or a.owner_id = p_viewer_id then -t.amount_cents
              else (select sum(vi.amount_cents)
                      from public.transaction_items vi
                      join public.subcategories vs on vs.id = vi.subcategory_id
                     where vi.transaction_id = t.id and not vs.is_private)::bigint
         end,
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

revoke execute on function public.find_refund_purchases(uuid, uuid) from public, anon, authenticated;
grant execute on function public.find_refund_purchases(uuid, uuid) to service_role;
