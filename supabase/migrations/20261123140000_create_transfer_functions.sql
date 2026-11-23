-- Fase 1, PR 5: transferências (UC-14, docs/arquitetura/04-banco-de-dados.md, seção 14).
-- Uma transferência são duas transações do tipo 'transfer' com o mesmo transfer_id.

-- A integridade ganha a regra das pontas (TRANSFER_LEGS_INVALID). Continua uma função só:
-- o service_role não tem acesso ao schema private para chamar outra.
create or replace function private.check_transaction_integrity()
returns trigger
language plpgsql
set search_path = ''
as $$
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

  select t.type, t.amount_cents, t.transfer_id, a.owner_id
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

  -- Pontas da transferência: nenhuma ativa (arquivada) ou exatamente duas, em contas
  -- diferentes, com valores opostos, mesma data e mesma competência.
  if tx.type = 'transfer' then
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
$$;

-- As duas pontas numa operação só. Ids, sinais e auditoria vêm do back-end.
create function public.create_transfer(p_outgoing jsonb, p_incoming jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.transactions
  select * from jsonb_populate_record(null::public.transactions, p_outgoing);
  insert into public.transactions
  select * from jsonb_populate_record(null::public.transactions, p_incoming);
  return (p_outgoing ->> 'transfer_id')::uuid;
end;
$$;

-- Atualiza as duas pontas, só se ninguém alterou desde a leitura. `false` = conflito.
-- As duas pontas sempre têm o mesmo updated_at (são gravadas juntas).
create function public.update_transfer(
  p_outgoing jsonb,
  p_incoming jsonb,
  p_expected_updated_at timestamptz
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  leg public.transactions;
  changed integer := 0;
  rows integer;
begin
  foreach leg in array array[
    jsonb_populate_record(null::public.transactions, p_outgoing),
    jsonb_populate_record(null::public.transactions, p_incoming)
  ]
  loop
    update public.transactions t
       set account_id = leg.account_id,
           transaction_date = leg.transaction_date,
           reference_month = leg.reference_month,
           amount_cents = leg.amount_cents,
           description = leg.description,
           updated_at = leg.updated_at,
           updated_by = leg.updated_by
     where t.id = leg.id
       and t.transfer_id = leg.transfer_id
       and t.updated_at = p_expected_updated_at
       and t.archived_at is null;
    get diagnostics rows = row_count;
    changed := changed + rows;
  end loop;

  if changed <> 2 then
    -- Uma ponta mudou e a outra não: desfaz tudo e avisa como conflito.
    if changed > 0 then
      raise exception using errcode = 'P0001', message = 'CONCURRENT_MODIFICATION';
    end if;
    return false;
  end if;
  return true;
end;
$$;

revoke execute on function public.create_transfer(jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.update_transfer(jsonb, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.create_transfer(jsonb, jsonb) to service_role;
grant execute on function public.update_transfer(jsonb, jsonb, timestamptz) to service_role;
