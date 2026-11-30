-- Cartões manuais (UC-18 refeito; 04-banco-de-dados.md, seção 20). As faturas deixam de vir do
-- banco: o cartão tem dia de fechamento e de vencimento e o app calcula a fatura de cada mês
-- pelos lançamentos (a competência de uma compra é o mês do vencimento da fatura dela).

alter table public.accounts
  add column closing_day smallint check (closing_day between 1 and 31),
  add column due_day     smallint check (due_day between 1 and 31),
  add constraint accounts_card_days_check check (
    (closing_day is null) = (due_day is null)
    and (closing_day is null or type = 'credit_card')
  );

comment on column public.accounts.closing_day is 'Cartão: dia do fechamento da fatura.';
comment on column public.accounts.due_day is 'Cartão: dia do vencimento da fatura.';

-- As faturas importadas saem (o vínculo das transações com elas também).
alter table public.transactions drop column card_bill_id;
drop table public.card_bills;

-- Por competência (mês do vencimento): o que entrou na fatura (compras menos estornos, positivo
-- = devido) e o que foi pago no cartão (transferências e pagamentos de fatura que entram nele).
-- O back-end aplica os pagamentos às faturas mais antigas primeiro.
create function public.get_card_months(p_account_id uuid)
returns table (reference_month date, charges_cents bigint, payments_cents bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select t.reference_month,
         coalesce(-sum(t.amount_cents) filter (
           where not (t.type in ('transfer', 'card_bill_payment') and t.amount_cents > 0)), 0)::bigint,
         coalesce(sum(t.amount_cents) filter (
           where t.type in ('transfer', 'card_bill_payment') and t.amount_cents > 0), 0)::bigint
    from public.transactions t
   where t.account_id = p_account_id
     and t.archived_at is null
   group by t.reference_month
   order by t.reference_month;
$$;

revoke execute on function public.get_card_months(uuid) from public, anon, authenticated;
grant execute on function public.get_card_months(uuid) to service_role;
