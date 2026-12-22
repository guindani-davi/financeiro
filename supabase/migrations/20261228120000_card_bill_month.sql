-- Fatura e competência separadas no cartão (UC-18). Até aqui `reference_month` era as duas coisas
-- (o mês do vencimento da fatura). Agora:
--   - `bill_month` identifica a fatura (mês do vencimento, `AAAA-MM-01`), só nos lançamentos de cartão;
--   - `reference_month` é a competência: o mês em que o lançamento conta nos totais.
-- Cada pessoa escolhe em que mês as compras dos cartões dela contam (`users.card_competence`):
--   - `due_month` (padrão): no mês do vencimento da fatura (como era);
--   - `month_before_due`: no mês anterior ao vencimento (quem paga a fatura com o salário do mês
--     das compras). O cartão do casal (sem dono) usa sempre o mês do vencimento.
-- A competência do cartão é sempre derivada no banco (trigger), para a regra valer em todo caminho.

create type public.card_competence as enum ('due_month', 'month_before_due');

alter table public.users
  add column card_competence public.card_competence not null default 'due_month';

comment on column public.users.card_competence is
  'Mês em que as compras dos cartões da pessoa contam: due_month = mês do vencimento da fatura; month_before_due = mês anterior.';

alter table public.transactions
  add column bill_month date
    constraint transactions_bill_month_first_day
      check (bill_month = date_trunc('month', bill_month)::date);

comment on column public.transactions.bill_month is
  'Cartão: a fatura do lançamento (mês do vencimento, AAAA-MM-01). Nulo nas outras contas. A competência (reference_month) sai dela e da preferência do dono do cartão.';

-- Todo lançamento de cartão já existente fica na fatura em que está hoje.
update public.transactions t
   set bill_month = t.reference_month
  from public.accounts a
 where a.id = t.account_id
   and a.type = 'credit_card';

-- No cartão: sem fatura informada, a competência mandada vale como fatura (como antes); a
-- competência sai sempre da fatura. Fora do cartão não há fatura.
create function private.derive_card_competence()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_type public.account_type;
  v_mode public.card_competence;
begin
  select a.type, u.card_competence into v_type, v_mode
    from public.accounts a
    left join public.users u on u.id = a.owner_id
   where a.id = new.account_id;
  if v_type = 'credit_card' then
    new.bill_month := coalesce(new.bill_month, new.reference_month);
    -- A fatura, ou o mês anterior para quem escolheu assim (o cartão do casal não tem dono).
    new.reference_month := case when v_mode = 'month_before_due'
                                then (new.bill_month - interval '1 month')::date
                                else new.bill_month end;
  else
    new.bill_month := null;
  end if;
  return new;
end;
$$;

create trigger transactions_derive_card_competence
  before insert or update of account_id, bill_month, reference_month on public.transactions
  for each row execute function private.derive_card_competence();

-- Já aplica a regra nos lançamentos existentes (todos começam em due_month: nada muda).
update public.transactions t
   set bill_month = t.bill_month
  from public.accounts a
 where a.id = t.account_id
   and a.type = 'credit_card';

-- Trocar a preferência recalcula a competência dos cartões da pessoa, numa transação só.
create function public.set_card_competence(
  p_user_id uuid,
  p_mode public.card_competence,
  p_at timestamptz
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.users
     set card_competence = p_mode, updated_at = p_at, updated_by = p_user_id
   where id = p_user_id;

  update public.transactions t
     set bill_month = t.bill_month
    from public.accounts a
   where a.id = t.account_id
     and a.type = 'credit_card'
     and a.owner_id = p_user_id;
end;
$$;

revoke execute on function public.set_card_competence(uuid, public.card_competence, timestamptz)
  from public, anon, authenticated;
grant execute on function public.set_card_competence(uuid, public.card_competence, timestamptz)
  to service_role;

-- A fatura agora é bill_month (a competência pode ser o mês anterior).
create or replace function public.get_card_months(p_account_id uuid)
returns table (reference_month date, charges_cents bigint, payments_cents bigint)
language sql
stable
set search_path = ''
as $$
  select t.bill_month,
         coalesce(-sum(t.amount_cents) filter (
           where not (t.type = 'transfer' and t.amount_cents > 0)), 0)::bigint,
         coalesce(sum(t.amount_cents) filter (
           where t.type = 'transfer' and t.amount_cents > 0), 0)::bigint
    from public.transactions t
   where t.account_id = p_account_id
     and t.archived_at is null
   group by t.bill_month
   order by t.bill_month;
$$;

-- A edição também leva a fatura.
create or replace function public.update_transaction_with_items(
  p_transaction jsonb,
  p_items jsonb,
  p_expected_updated_at timestamptz
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  next public.transactions := jsonb_populate_record(null::public.transactions, p_transaction);
begin
  update public.transactions t
     set account_id = next.account_id,
         transaction_date = next.transaction_date,
         reference_month = next.reference_month,
         bill_month = next.bill_month,
         amount_cents = next.amount_cents,
         type = next.type,
         description = next.description,
         updated_at = next.updated_at,
         updated_by = next.updated_by
   where t.id = next.id
     and t.updated_at = p_expected_updated_at
     and t.archived_at is null;
  if not found then
    return false;
  end if;

  -- As partes saem junto (on delete cascade) e voltam com os itens.
  delete from public.transaction_items where transaction_id = next.id;
  insert into public.transaction_items
  select * from jsonb_populate_recordset(null::public.transaction_items, p_items);

  -- Partes de pessoas de cada item (UC-41), com a auditoria do item.
  insert into public.split_shares (
    id, transaction_item_id, person_id, expected_amount_cents,
    created_at, created_by, updated_at, updated_by
  )
  select (s ->> 'id')::uuid, (i ->> 'id')::uuid, (s ->> 'person_id')::uuid,
         (s ->> 'expected_amount_cents')::bigint,
         (i ->> 'created_at')::timestamptz, (i ->> 'created_by')::uuid,
         (i ->> 'updated_at')::timestamptz, (i ->> 'updated_by')::uuid
    from jsonb_array_elements(p_items) i
   cross join lateral jsonb_array_elements(coalesce(i -> 'shares', '[]'::jsonb)) s;
  return true;
end;
$$;
