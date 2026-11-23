-- Fase 2, PR 7: casamentos de transações (UC-25; 04-banco-de-dados.md, seção 16).

-- O pagamento de fatura casado também usa transfer_id para ligar as duas pontas (conta
-- corrente e cartão). Transferência continua exigindo o vínculo.
alter table public.transactions drop constraint transactions_transfer_id_check;
alter table public.transactions add constraint transactions_transfer_id_check check (
  (type <> 'transfer' or transfer_id is not null)
  and (transfer_id is null or type in ('transfer', 'card_bill_payment'))
);
comment on column public.transactions.transfer_id is
  'Liga as duas pontas de uma transferência ou de um pagamento de fatura casado (conta corrente e cartão).';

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

  select t.type, t.amount_cents, t.transfer_id, t.review_status, t.archived_at, a.owner_id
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

  -- Arquivada não conta em lugar nenhum: as regras de itens não se aplicam (o lançamento
  -- manual casado com a importada é arquivado depois de passar os itens para ela). As pontas
  -- da transferência, mais abaixo, continuam conferidas.
  if tx.archived_at is null then
  -- Despesa e receita: itens somando o valor. A importada ainda não revisada pode ficar sem
  -- itens (chegou do banco e ninguém classificou); com itens, a soma vale sempre.
  if tx.type in ('expense', 'income') then
    if (item_count = 0 and tx.review_status <> 'pending')
       or (item_count > 0 and item_sum <> abs(tx.amount_cents)) then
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

  -- Pontas da transferência: nenhuma ativa (arquivada) ou exatamente duas, em contas
  -- diferentes, com valores opostos e mesma competência. Mesma data, exceto quando as duas
  -- vêm do banco: a data do banco não muda (G12) e cada banco lança num dia (até 3 de diferença).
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
         and (b.transaction_date = a.transaction_date
              or (a.source = 'open_finance' and b.source = 'open_finance'
                  and abs(b.transaction_date - a.transaction_date) <= 3))
         and b.reference_month = a.reference_month
    )) then
      raise exception using errcode = 'P0001', message = 'TRANSFER_LEGS_INVALID';
    end if;
  end if;

  return null;
end;
$$;

-- Sugestões que a pessoa ignorou (não voltam para ela).
create table public.match_dismissals (
  id          uuid        primary key,
  user_id     uuid        not null references public.users (id),
  kind        text        not null check (kind in ('transfer', 'card_bill_payment', 'manual_duplicate')),
  first_id    uuid        not null references public.transactions (id),
  second_id   uuid        not null references public.transactions (id),
  created_at  timestamptz not null,

  constraint match_dismissals_key unique (user_id, kind, first_id, second_id)
);

comment on table public.match_dismissals is 'Sugestões de casamento (UC-25) que o usuário ignorou.';

create index match_dismissals_first_id_idx on public.match_dismissals (first_id);
create index match_dismissals_second_id_idx on public.match_dismissals (second_id);

alter table public.match_dismissals enable row level security;
revoke all on table public.match_dismissals from public, anon, authenticated;
grant select, insert on table public.match_dismissals to service_role;

-- Sugestões de casamento para quem vê (UC-25). Só entre transações que essa pessoa vê, com
-- alguma ponta ainda "a revisar" e ao menos uma ponta numa conta dela.
--   transfer: saída e entrada importadas, de mesmo valor, em contas diferentes (não cartão), até 2 dias;
--   card_bill_payment: saída da conta corrente e entrada no cartão, de mesmo valor, até 5 dias,
--     com uma das pontas já sugerida como pagamento de fatura;
--   manual_duplicate: importada a revisar e manual (despesa/receita) na mesma conta, de mesmo valor, até 3 dias.
-- first_id: a saída (transfer, card_bill_payment) ou a importada (manual_duplicate).
create function public.find_match_suggestions(p_viewer_id uuid)
returns table (kind text, first_id uuid, second_id uuid)
language sql
stable
security invoker
set search_path = ''
as $$
  with visible as (
    select t.id, t.account_id, t.amount_cents, t.transaction_date, t.type, t.source,
           t.review_status, t.transfer_id, a.owner_id, a.type as account_type
      from public.transactions t
      join public.accounts a on a.id = t.account_id
     where t.archived_at is null
       and t.bank_status <> 'canceled'
       and (t.review_status = 'reviewed' or a.owner_id is null or a.owner_id = p_viewer_id)
       and (a.owner_id is null or a.owner_id = p_viewer_id or not exists (
             select 1
               from public.transaction_items i
               join public.subcategories s on s.id = i.subcategory_id
              where i.transaction_id = t.id and s.is_private))
  ),
  suggestions as (
    select 'transfer'::text as kind, o.id as first_id, i.id as second_id
      from visible o
      join visible i
        on i.amount_cents = -o.amount_cents
       and i.account_id <> o.account_id
       and abs(i.transaction_date - o.transaction_date) <= 2
     where o.amount_cents < 0
       and o.source = 'open_finance' and i.source = 'open_finance'
       and o.transfer_id is null and i.transfer_id is null
       and o.type not in ('adjustment', 'card_bill_payment')
       and i.type not in ('adjustment', 'card_bill_payment')
       and o.account_type <> 'credit_card' and i.account_type <> 'credit_card'
       and (o.review_status = 'pending' or i.review_status = 'pending')
       and (o.owner_id = p_viewer_id or i.owner_id = p_viewer_id)
    union all
    select 'card_bill_payment', c.id, k.id
      from visible c
      join visible k
        on k.amount_cents = -c.amount_cents
       and abs(k.transaction_date - c.transaction_date) <= 5
     where c.amount_cents < 0
       and c.account_type <> 'credit_card' and k.account_type = 'credit_card'
       and c.source = 'open_finance' and k.source = 'open_finance'
       and c.transfer_id is null and k.transfer_id is null
       and (c.type = 'card_bill_payment' or k.type = 'card_bill_payment')
       and (c.review_status = 'pending' or k.review_status = 'pending')
       and (c.owner_id = p_viewer_id or k.owner_id = p_viewer_id)
    union all
    select 'manual_duplicate', imp.id, m.id
      from visible imp
      join visible m
        on m.account_id = imp.account_id
       and m.amount_cents = imp.amount_cents
       and abs(m.transaction_date - imp.transaction_date) <= 3
     where imp.source = 'open_finance' and m.source = 'manual'
       and imp.review_status = 'pending'
       and m.type in ('expense', 'income')
       and m.transfer_id is null
       and (imp.owner_id is null or imp.owner_id = p_viewer_id)
  )
  select s.kind, s.first_id, s.second_id
    from suggestions s
   where not exists (
     select 1 from public.match_dismissals d
      where d.user_id = p_viewer_id and d.kind = s.kind
        and d.first_id = s.first_id and d.second_id = s.second_id);
$$;

-- Aceita um casamento. As versões (updated_at) são as que a pessoa viu; `false` = alguma
-- mudou. O back-end confere quem pode alterar cada ponta.
create function public.accept_match(
  p_kind text,
  p_first_id uuid,
  p_second_id uuid,
  p_first_updated_at timestamptz,
  p_second_updated_at timestamptz,
  p_link_id uuid,
  p_audit jsonb
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_at constant timestamptz := (p_audit ->> 'at')::timestamptz;
  v_by constant uuid := (p_audit ->> 'by')::uuid;
  first_tx public.transactions;
  second_tx public.transactions;
begin
  select * into first_tx from public.transactions
   where id = p_first_id and updated_at = p_first_updated_at and archived_at is null
   for update;
  select * into second_tx from public.transactions
   where id = p_second_id and updated_at = p_second_updated_at and archived_at is null
   for update;
  if first_tx.id is null or second_tx.id is null then
    return false;
  end if;

  if p_kind in ('transfer', 'card_bill_payment') then
    -- As duas pontas viram uma transferência (ou um pagamento de fatura), sem itens.
    delete from public.transaction_items where transaction_id in (p_first_id, p_second_id);
    update public.transactions
       set type = p_kind::public.transaction_type,
           transfer_id = p_link_id,
           reference_month = first_tx.reference_month,
           review_status = 'reviewed',
           updated_at = v_at,
           updated_by = v_by
     where id in (p_first_id, p_second_id);
    return true;
  end if;

  if p_kind = 'manual_duplicate' then
    -- A importada herda o que a pessoa já tinha lançado à mão; a manual é arquivada.
    delete from public.transaction_items where transaction_id = p_first_id;
    update public.transaction_items
       set transaction_id = p_first_id, updated_at = v_at, updated_by = v_by
     where transaction_id = p_second_id;
    update public.attachments
       set transaction_id = p_first_id, updated_at = v_at, updated_by = v_by
     where transaction_id = p_second_id;
    update public.transactions
       set type = second_tx.type,
           description = second_tx.description,
           reference_month = second_tx.reference_month,
           review_status = 'reviewed',
           updated_at = v_at,
           updated_by = v_by
     where id = p_first_id;
    update public.transactions
       set archived_at = v_at, updated_at = v_at, updated_by = v_by
     where id = p_second_id;
    return true;
  end if;

  raise exception using errcode = 'P0001', message = 'MATCH_INVALID';
end;
$$;

revoke execute on function public.find_match_suggestions(uuid) from public, anon, authenticated;
revoke execute on function public.accept_match(text, uuid, uuid, timestamptz, timestamptz, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.find_match_suggestions(uuid) to service_role;
grant execute on function public.accept_match(text, uuid, uuid, timestamptz, timestamptz, uuid, jsonb)
  to service_role;
