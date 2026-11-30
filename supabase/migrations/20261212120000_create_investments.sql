-- Fase 5, PR 6: investimentos manuais (UC-50 a UC-52; 04-banco-de-dados.md, seção 19).

create type public.investment_movement_kind as enum ('deposit', 'withdrawal', 'adjustment');

-- Retrato de saldo (UC-51, G28): o que o app do banco mostra no fim do dia. Um por conta e dia.
create table public.investment_snapshots (
  id             uuid        primary key,
  account_id     uuid        not null references public.accounts (id),
  snapshot_date  date        not null,
  balance_cents  bigint      not null check (balance_cents >= 0),
  created_at     timestamptz not null,
  created_by     uuid        not null references public.users (id),
  updated_at     timestamptz not null,
  updated_by     uuid        not null references public.users (id),

  constraint investment_snapshots_account_date_key unique (account_id, snapshot_date)
);

comment on table public.investment_snapshots is
  'Retrato de saldo de uma conta de investimento (UC-51, G28), informado a partir do app do banco. Vale para o fim do dia.';

create index investment_snapshots_created_by_idx on public.investment_snapshots (created_by);
create index investment_snapshots_updated_by_idx on public.investment_snapshots (updated_by);

alter table public.investment_snapshots enable row level security;
revoke all on table public.investment_snapshots from public, anon, authenticated;
grant select, insert, update, delete on table public.investment_snapshots to service_role;

select private.enable_auditing('public.investment_snapshots');

-- Movimento (UC-50): aporte e resgate (ligados à transferência com a conta corrente) e ajuste.
-- No resgate, gross = bruto que sai da caixinha; net = o que chega na conta corrente.
create table public.investment_movements (
  id                uuid        primary key,
  account_id        uuid        not null references public.accounts (id),
  kind              public.investment_movement_kind not null,
  movement_date     date        not null,
  gross_cents       bigint      not null,
  income_tax_cents  bigint      not null default 0 check (income_tax_cents >= 0),
  iof_cents         bigint      not null default 0 check (iof_cents >= 0),
  net_cents         bigint      generated always as (gross_cents - income_tax_cents - iof_cents) stored,
  transfer_id       uuid,
  description       text        check (char_length(description) between 1 and 200),
  archived_at       timestamptz,
  created_at        timestamptz not null,
  created_by        uuid        not null references public.users (id),
  updated_at        timestamptz not null,
  updated_by        uuid        not null references public.users (id),

  constraint investment_movements_kind_check check (
    case kind
      when 'deposit' then gross_cents > 0 and income_tax_cents = 0 and iof_cents = 0
                          and transfer_id is not null
      when 'withdrawal' then gross_cents > income_tax_cents + iof_cents and transfer_id is not null
      else gross_cents <> 0 and income_tax_cents = 0 and iof_cents = 0 and transfer_id is null
    end
  )
);

comment on table public.investment_movements is
  'Aporte, resgate (bruto, IR, IOF, líquido) ou ajuste de uma conta de investimento (UC-50). Aporte e resgate apontam para a transferência com a conta corrente.';

create index investment_movements_account_idx on public.investment_movements (account_id, movement_date)
  where archived_at is null;
create unique index investment_movements_transfer_key on public.investment_movements (transfer_id)
  where transfer_id is not null;
create index investment_movements_created_by_idx on public.investment_movements (created_by);
create index investment_movements_updated_by_idx on public.investment_movements (updated_by);

alter table public.investment_movements enable row level security;
revoke all on table public.investment_movements from public, anon, authenticated;
grant select, insert, update on table public.investment_movements to service_role;

select private.enable_auditing('public.investment_movements');

-- Retrato e movimento só em conta de investimento, a partir da data do saldo inicial.
create function private.check_investment_row()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_date date := (to_jsonb(new) ->> case tg_table_name
                                       when 'investment_snapshots' then 'snapshot_date'
                                       else 'movement_date'
                                     end)::date;
begin
  if not exists (
    select 1
      from public.accounts a
     where a.id = new.account_id
       and a.type = 'investment'
       and a.opening_balance_date <= v_date
  ) then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED';
  end if;
  return new;
end;
$$;

create trigger investment_snapshots_account
  before insert or update on public.investment_snapshots
  for each row execute function private.check_investment_row();
create trigger investment_movements_account
  before insert or update on public.investment_movements
  for each row execute function private.check_investment_row();

-- As pontas do aporte e do resgate usam transfer_id, como a transferência. Os aportes e
-- resgates importados do Open Finance (arquivados na virada para o manual) não têm o vínculo.
set constraints all immediate;
alter table public.transactions drop constraint transactions_transfer_id_check;
alter table public.transactions add constraint transactions_transfer_id_check check (
  (type <> 'transfer' or transfer_id is not null)
  and (type not in ('investment_deposit', 'investment_withdrawal')
       or transfer_id is not null or archived_at is not null)
  and (transfer_id is null
       or type in ('transfer', 'card_bill_payment', 'investment_deposit', 'investment_withdrawal'))
);
comment on column public.transactions.transfer_id is
  'Liga as duas pontas de uma transferência, de um aporte ou de um resgate (conta corrente e caixinha).';

CREATE OR REPLACE FUNCTION private.check_transaction_integrity()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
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

  -- Arquivada não conta em lugar nenhum: as regras de itens não se aplicam (inclusive aos
  -- lançamentos importados que foram arquivados na virada para o manual). As pontas da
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
$$;

-- Saldo de uma conta de investimento no fim de uma data (G28): o último retrato até a data (sem
-- retrato, o saldo inicial, que vale desde o início do dia do saldo) mais os movimentos depois
-- dele até a data: aporte soma o bruto, resgate tira o bruto, ajuste soma com o sinal.
create function public.investment_balance_at(p_account_id uuid, p_date date)
returns bigint
language sql
stable
set search_path = ''
as $$
  select coalesce(s.balance_cents, a.opening_balance_cents)
       + coalesce((
           select sum(case m.kind when 'withdrawal' then -m.gross_cents else m.gross_cents end)
             from public.investment_movements m
            where m.account_id = a.id
              and m.archived_at is null
              and m.movement_date <= p_date
              and (case when s.snapshot_date is null
                        then m.movement_date >= a.opening_balance_date
                        else m.movement_date > s.snapshot_date end)
         ), 0)::bigint
    from public.accounts a
    left join lateral (
      select x.snapshot_date, x.balance_cents
        from public.investment_snapshots x
       where x.account_id = a.id and x.snapshot_date <= p_date
       order by x.snapshot_date desc
       limit 1
    ) s on true
   where a.id = p_account_id;
$$;

revoke all on function public.investment_balance_at(uuid, date) from public, anon, authenticated;
grant execute on function public.investment_balance_at(uuid, date) to service_role;

-- Conta de investimento: o saldo pelo retrato (acima); as outras, como antes.
create or replace function public.get_account_balances()
returns table (account_id uuid, balance_cents bigint)
language sql
stable
set search_path = ''
as $$
  select a.id,
         case when a.type = 'investment'
              then public.investment_balance_at(a.id, 'infinity'::date)
              else a.opening_balance_cents + coalesce(sum(t.amount_cents), 0)::bigint
         end
    from public.accounts a
    left join public.transactions t
      on t.account_id = a.id and t.archived_at is null and a.type <> 'investment'
   group by a.id;
$$;

-- Por conta de investimento ativa e mês (de p_from a p_to, primeiro dia): saldo no fim do mês
-- anterior e no fim do mês, aportes, resgates brutos, ajustes, IR, IOF e a data do último
-- retrato dentro do mês (nula se não houver). O back-end calcula o rendimento (G29).
create function public.get_investment_months(p_from date, p_to date)
returns table (
  account_id uuid,
  reference_month date,
  start_cents bigint,
  end_cents bigint,
  deposits_cents bigint,
  withdrawals_cents bigint,
  adjustments_cents bigint,
  income_tax_cents bigint,
  iof_cents bigint,
  end_snapshot_date date
)
language sql
stable
set search_path = ''
as $$
  select a.id,
         g.month,
         public.investment_balance_at(a.id, (g.month - 1)),
         public.investment_balance_at(a.id, (g.month + interval '1 month')::date - 1),
         coalesce(sum(m.gross_cents) filter (where m.kind = 'deposit'), 0)::bigint,
         coalesce(sum(m.gross_cents) filter (where m.kind = 'withdrawal'), 0)::bigint,
         coalesce(sum(m.gross_cents) filter (where m.kind = 'adjustment'), 0)::bigint,
         coalesce(sum(m.income_tax_cents), 0)::bigint,
         coalesce(sum(m.iof_cents), 0)::bigint,
         (select max(s.snapshot_date)
            from public.investment_snapshots s
           where s.account_id = a.id
             and s.snapshot_date >= g.month
             and s.snapshot_date < (g.month + interval '1 month')::date)
    from public.accounts a
   cross join lateral (
     select d::date as month
       from generate_series(date_trunc('month', p_from), date_trunc('month', p_to),
                            interval '1 month') d
   ) g
    left join public.investment_movements m
      on m.account_id = a.id
     and m.archived_at is null
     and m.movement_date >= g.month
     and m.movement_date < (g.month + interval '1 month')::date
   where a.type = 'investment'
     and a.archived_at is null
     and (g.month + interval '1 month')::date > a.opening_balance_date
   group by a.id, g.month
   order by a.id, g.month;
$$;

revoke all on function public.get_investment_months(date, date) from public, anon, authenticated;
grant execute on function public.get_investment_months(date, date) to service_role;

-- Aporte ou resgate (UC-50, 19.4): as duas pontas e o movimento, juntos. Ajuste: só o movimento.
create function public.create_investment_movement(
  p_movement jsonb,
  p_outgoing jsonb default null,
  p_incoming jsonb default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
begin
  if p_outgoing is not null then
    insert into public.transactions
    select * from jsonb_populate_record(null::public.transactions, p_outgoing);
    insert into public.transactions
    select * from jsonb_populate_record(null::public.transactions, p_incoming);
  end if;
  insert into public.investment_movements
    (id, account_id, kind, movement_date, gross_cents, income_tax_cents, iof_cents, transfer_id,
     description, created_at, created_by, updated_at, updated_by)
  values ((p_movement ->> 'id')::uuid, (p_movement ->> 'account_id')::uuid,
          (p_movement ->> 'kind')::public.investment_movement_kind,
          (p_movement ->> 'movement_date')::date, (p_movement ->> 'gross_cents')::bigint,
          coalesce((p_movement ->> 'income_tax_cents')::bigint, 0),
          coalesce((p_movement ->> 'iof_cents')::bigint, 0),
          (p_movement ->> 'transfer_id')::uuid, p_movement ->> 'description',
          (p_movement ->> 'created_at')::timestamptz, (p_movement ->> 'created_by')::uuid,
          (p_movement ->> 'updated_at')::timestamptz, (p_movement ->> 'updated_by')::uuid);
  return (p_movement ->> 'id')::uuid;
end;
$$;

-- Excluir o movimento arquiva também as pontas na conta corrente e na caixinha.
create function public.archive_investment_movement(p_id uuid, p_at timestamptz, p_by uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_transfer uuid;
begin
  update public.investment_movements
     set archived_at = p_at, updated_at = p_at, updated_by = p_by
   where id = p_id and archived_at is null
  returning transfer_id into v_transfer;
  if not found then
    raise exception using errcode = 'P0001', message = 'ENTITY_NOT_FOUND';
  end if;
  if v_transfer is not null then
    update public.transactions
       set archived_at = p_at, updated_at = p_at, updated_by = p_by
     where transfer_id = v_transfer and archived_at is null;
  end if;
end;
$$;

revoke all on function public.create_investment_movement(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.create_investment_movement(jsonb, jsonb, jsonb) to service_role;
revoke all on function public.archive_investment_movement(uuid, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.archive_investment_movement(uuid, timestamptz, uuid) to service_role;
