-- Compromisso pago no cartão caía no mês errado: a sugestão "Isto paga [conta] de [mês]?" usava a
-- data da compra (até 10 dias do vencimento). Uma compra no cartão em 01/12 cai na fatura de
-- janeiro (competência jan), mas era sugerida para a conta de dezembro. Agora, em cartão de crédito,
-- a compra é sugerida para a ocorrência do mês da sua competência; nas demais contas nada muda.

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
    join public.accounts a on a.id = t.account_id
   where o.status = 'expected'
     -- Cartão: a compra paga a conta do mês da fatura (competência). Demais contas: a data
     -- até 10 dias antes ou depois do vencimento.
     and (case when a.type = 'credit_card' then t.reference_month = o.reference_month
               else t.transaction_date between o.due_date - 10 and o.due_date + 10 end)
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

revoke execute on function public.find_occurrence_suggestions(uuid) from public, anon, authenticated;
grant execute on function public.find_occurrence_suggestions(uuid) to service_role;
