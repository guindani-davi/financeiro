-- Fase 1, PR 4: transações com itens (docs/arquitetura/04-banco-de-dados.md, seção 14).
-- Tipos de pagamento de fatura, investimento e estorno entram nas fases que os usam.

create type public.transaction_type as enum ('expense', 'income', 'transfer', 'adjustment');

create table public.transactions (
  id                    uuid        primary key,
  account_id            uuid        not null references public.accounts (id),
  transaction_date      date        not null,
  reference_month       date        not null,
  amount_cents          bigint      not null,
  type                  public.transaction_type not null,
  original_description  text        not null check (char_length(original_description) <= 200),
  description           text        not null check (char_length(btrim(description)) between 1 and 200),
  transfer_id           uuid,
  archived_at           timestamptz,
  created_at            timestamptz not null,
  created_by            uuid        not null references public.users (id),
  updated_at            timestamptz not null,
  updated_by            uuid        not null references public.users (id),

  constraint transactions_amount_not_zero_check check (amount_cents <> 0),
  constraint transactions_reference_month_first_day_check
    check (reference_month = date_trunc('month', reference_month)::date),
  constraint transactions_sign_by_type_check check (
    (type = 'expense' and amount_cents < 0)
    or (type = 'income' and amount_cents > 0)
    or type in ('transfer', 'adjustment')
  ),
  constraint transactions_transfer_id_check check ((type = 'transfer') = (transfer_id is not null))
);

comment on table public.transactions is 'Movimentos das contas. Excluir = arquivar (archived_at).';
comment on column public.transactions.amount_cents is 'Com sinal: positivo entra na conta, negativo sai.';
comment on column public.transactions.original_description is 'Descrição do momento do lançamento (na fase 2, a do banco). Não muda.';
comment on column public.transactions.transfer_id is 'Liga as duas pontas de uma transferência.';

create index transactions_account_id_transaction_date_idx
  on public.transactions (account_id, transaction_date desc);
create index transactions_reference_month_idx on public.transactions (reference_month);
create index transactions_transfer_id_idx on public.transactions (transfer_id) where transfer_id is not null;
create index transactions_created_by_idx on public.transactions (created_by);
create index transactions_updated_by_idx on public.transactions (updated_by);

alter table public.transactions enable row level security;
revoke all on table public.transactions from public, anon, authenticated;
grant select, insert, update on table public.transactions to service_role;

select private.enable_auditing('public.transactions');

create table public.transaction_items (
  id              uuid        primary key,
  transaction_id  uuid        not null references public.transactions (id),
  subcategory_id  uuid        not null references public.subcategories (id),
  amount_cents    bigint      not null check (amount_cents > 0),
  notes           text        check (char_length(notes) <= 500),
  created_at      timestamptz not null,
  created_by      uuid        not null references public.users (id),
  updated_at      timestamptz not null,
  updated_by      uuid        not null references public.users (id)
);

comment on table public.transaction_items is
  'Partes de uma despesa ou receita, cada uma numa subcategoria. A soma é o valor da transação. Recriadas na edição.';

create index transaction_items_transaction_id_idx on public.transaction_items (transaction_id);
create index transaction_items_subcategory_id_idx on public.transaction_items (subcategory_id);
create index transaction_items_created_by_idx on public.transaction_items (created_by);
create index transaction_items_updated_by_idx on public.transaction_items (updated_by);

alter table public.transaction_items enable row level security;
revoke all on table public.transaction_items from public, anon, authenticated;
grant select, insert, update, delete on table public.transaction_items to service_role;

select private.enable_auditing('public.transaction_items');

-- Integridade entre linhas (14.4). Roda no fim da transação do banco (trigger adiado), depois
-- de todos os inserts de uma função, e vale também para escritas fora das funções.
-- Uma função só (sem chamar outra): o service_role não tem acesso ao schema private.
create function private.check_transaction_integrity()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  tx_id uuid;
  tx record;
  item_count integer;
  item_sum bigint;
begin
  if tg_table_name = 'transactions' then
    tx_id := new.id;
  elsif tg_op = 'DELETE' then
    tx_id := old.transaction_id;
  else
    tx_id := new.transaction_id;
  end if;

  select t.type, t.amount_cents, a.owner_id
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

  return null;
end;
$$;

create constraint trigger transactions_integrity
  after insert or update on public.transactions
  deferrable initially deferred
  for each row execute function private.check_transaction_integrity();

create constraint trigger transaction_items_integrity
  after insert or update or delete on public.transaction_items
  deferrable initially deferred
  for each row execute function private.check_transaction_integrity();

-- Tornar privada uma subcategoria usada em conta do casal quebraria a regra acima.
create function private.prevent_private_subcategory_on_shared_account()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_private and not old.is_private and exists (
    select 1
      from public.transaction_items i
      join public.transactions t on t.id = i.transaction_id
      join public.accounts a on a.id = t.account_id
     where i.subcategory_id = new.id
       and a.owner_id is null
  ) then
    raise exception using errcode = 'P0001', message = 'SUBCATEGORY_USED_ON_SHARED_ACCOUNT';
  end if;
  return new;
end;
$$;

create trigger subcategories_private_not_on_shared_account
  before update of is_private on public.subcategories
  for each row execute function private.prevent_private_subcategory_on_shared_account();

-- Saldo atual: saldo inicial + transações ativas (substitui a versão do PR 2).
create or replace function public.get_account_balances()
returns table (account_id uuid, balance_cents bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.id, a.opening_balance_cents + coalesce(sum(t.amount_cents), 0)::bigint
    from public.accounts a
    left join public.transactions t on t.account_id = a.id and t.archived_at is null
   group by a.id;
$$;

-- Transação + itens numa operação só. Ids e auditoria vêm do back-end.
create function public.create_transaction_with_items(p_transaction jsonb, p_items jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.transactions
  select * from jsonb_populate_record(null::public.transactions, p_transaction);

  insert into public.transaction_items
  select * from jsonb_populate_recordset(null::public.transaction_items, p_items);

  return (p_transaction ->> 'id')::uuid;
end;
$$;

-- Atualiza só se ninguém alterou desde a leitura e troca os itens. `false` = conflito.
create function public.update_transaction_with_items(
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

  delete from public.transaction_items where transaction_id = next.id;
  insert into public.transaction_items
  select * from jsonb_populate_recordset(null::public.transaction_items, p_items);
  return true;
end;
$$;

-- Lista paginada já sem as transações que o viewer não pode ver (UC-17): numa conta de outro
-- dono, some a transação que tem itens e todos são privados. A remoção dos itens privados
-- das transações mistas fica no AllowancePrivacyPolicy do back-end.
create function public.list_transactions(
  p_viewer_id uuid,
  p_filters jsonb,
  p_page integer,
  p_limit integer
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with visible as (
    select t.*, a.owner_id as account_owner_id
      from public.transactions t
      join public.accounts a on a.id = t.account_id
     where t.archived_at is null
       and (
         a.owner_id is null
         or a.owner_id = p_viewer_id
         or not exists (select 1 from public.transaction_items i where i.transaction_id = t.id)
         or exists (
           select 1
             from public.transaction_items i
             join public.subcategories s on s.id = i.subcategory_id
            where i.transaction_id = t.id and not s.is_private
         )
       )
       and (p_filters ->> 'referenceMonth' is null
            or t.reference_month = (p_filters ->> 'referenceMonth')::date)
       and (p_filters ->> 'dateFrom' is null
            or t.transaction_date >= (p_filters ->> 'dateFrom')::date)
       and (p_filters ->> 'dateTo' is null
            or t.transaction_date <= (p_filters ->> 'dateTo')::date)
       and (p_filters ->> 'accountId' is null
            or t.account_id = (p_filters ->> 'accountId')::uuid)
       and (p_filters ->> 'owner' is null
            or (p_filters ->> 'owner' = 'shared' and a.owner_id is null)
            or a.owner_id::text = p_filters ->> 'owner')
       and (p_filters ->> 'type' is null or t.type::text = p_filters ->> 'type')
       and (p_filters ->> 'search' is null
            or t.description ilike '%' || (p_filters ->> 'search') || '%' escape '\')
       and (p_filters ->> 'subcategoryId' is null or exists (
             select 1
               from public.transaction_items i
               join public.subcategories s on s.id = i.subcategory_id
              where i.transaction_id = t.id
                and i.subcategory_id = (p_filters ->> 'subcategoryId')::uuid
                and (not s.is_private or a.owner_id = p_viewer_id)
           ))
  ),
  page as (
    select *
      from visible
     order by transaction_date desc, id desc
     limit p_limit offset (p_page - 1) * p_limit
  )
  select jsonb_build_object(
    'total', (select count(*) from visible),
    'items', coalesce((
      select jsonb_agg(
               to_jsonb(p) || jsonb_build_object('items', coalesce((
                 select jsonb_agg(jsonb_build_object(
                          'id', i.id,
                          'subcategory_id', i.subcategory_id,
                          'amount_cents', i.amount_cents,
                          'notes', i.notes,
                          'is_private', s.is_private
                        ) order by i.created_at, i.id)
                   from public.transaction_items i
                   join public.subcategories s on s.id = i.subcategory_id
                  where i.transaction_id = p.id
               ), '[]'::jsonb))
               order by p.transaction_date desc, p.id desc)
        from page p
    ), '[]'::jsonb)
  );
$$;

-- Move os itens de uma subcategoria para outra; com p_owner_id, só os das contas desse dono.
create function public.reclassify_subcategory_items(
  p_from uuid,
  p_to uuid,
  p_owner_id uuid,
  p_updated_at timestamptz,
  p_updated_by uuid
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  moved integer;
begin
  update public.transaction_items i
     set subcategory_id = p_to, updated_at = p_updated_at, updated_by = p_updated_by
    from public.transactions t
    join public.accounts a on a.id = t.account_id
   where i.transaction_id = t.id
     and i.subcategory_id = p_from
     and (p_owner_id is null or a.owner_id = p_owner_id);
  get diagnostics moved = row_count;
  return moved;
end;
$$;

revoke execute on function public.create_transaction_with_items(jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.update_transaction_with_items(jsonb, jsonb, timestamptz) from public, anon, authenticated;
revoke execute on function public.list_transactions(uuid, jsonb, integer, integer) from public, anon, authenticated;
revoke execute on function public.reclassify_subcategory_items(uuid, uuid, uuid, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.create_transaction_with_items(jsonb, jsonb) to service_role;
grant execute on function public.update_transaction_with_items(jsonb, jsonb, timestamptz) to service_role;
grant execute on function public.list_transactions(uuid, jsonb, integer, integer) to service_role;
grant execute on function public.reclassify_subcategory_items(uuid, uuid, uuid, timestamptz, uuid) to service_role;
