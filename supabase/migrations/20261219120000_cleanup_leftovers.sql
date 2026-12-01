-- Pente fino depois da virada para o manual e do reset (2026-12-01; 04-banco-de-dados.md,
-- seção 21.6). Tira o que só existia por causa da importação do Pluggy/Open Finance.

-- 1. Enum órfão das regras automáticas (a tabela saiu em drop_open_finance).
drop type public.rule_direction;

-- 2. A "descrição original" guardava o texto do banco; no manual é sempre a própria descrição.
alter table public.transactions drop column original_description;

-- 3. O CPF/CNPJ das pessoas servia às sugestões de reembolso, que saíram com a importação.
alter table public.people drop column document;
comment on table public.people is
  'Terceiros com quem o casal divide gastos (UC-40).';

-- 4. As pontas da transferência, do aporte e do resgate sempre têm o vínculo (a exceção era dos
--    aportes importados arquivados, que saíram no reset). O pagamento de fatura é uma
--    transferência para o cartão: `card_bill_payment` fica no enum (o Postgres não remove valor
--    de enum), mas nenhum lançamento novo pode usá-lo.
set constraints all immediate;
alter table public.transactions drop constraint transactions_transfer_id_check;
alter table public.transactions add constraint transactions_transfer_id_check check (
  (type not in ('transfer', 'investment_deposit', 'investment_withdrawal')) = (transfer_id is null)
);
alter table public.transactions add constraint transactions_type_not_legacy_check
  check (type <> 'card_bill_payment');
comment on column public.transactions.transfer_id is
  'Liga as duas pontas de uma transferência, de um aporte ou de um resgate.';

-- 5. Pagamento de fatura = a ponta da transferência que entra no cartão.
create or replace function public.get_card_months(p_account_id uuid)
returns table (reference_month date, charges_cents bigint, payments_cents bigint)
language sql
stable
set search_path = ''
as $$
  select t.reference_month,
         coalesce(-sum(t.amount_cents) filter (
           where not (t.type = 'transfer' and t.amount_cents > 0)), 0)::bigint,
         coalesce(sum(t.amount_cents) filter (
           where t.type = 'transfer' and t.amount_cents > 0), 0)::bigint
    from public.transactions t
   where t.account_id = p_account_id
     and t.archived_at is null
   group by t.reference_month
   order by t.reference_month;
$$;

-- 6. O comentário da integridade não fala mais dos importados.
CREATE OR REPLACE FUNCTION private.check_transaction_integrity()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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

  -- Arquivada não conta em lugar nenhum: as regras de itens não se aplicam. As pontas da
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

  -- Pontas da transferência (e do aporte e do resgate, UC-50): nenhuma ativa (arquivada) ou
  -- exatamente duas, em contas diferentes, com valores opostos, mesma data e mesma competência.
  if tx.type in ('transfer', 'investment_deposit', 'investment_withdrawal') then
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
$function$;
