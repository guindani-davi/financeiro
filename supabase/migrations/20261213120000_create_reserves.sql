-- Fase 5, PR 7: reservas e destinação da sobra da mesada (UC-37, UC-53, UC-54;
-- 04-banco-de-dados.md, seção 19).

create type public.reserve_share_kind as enum ('full', 'amount', 'percent');

create table public.reserves (
  id            uuid        primary key,
  name          text        not null check (char_length(name) between 1 and 80),
  description   text        check (char_length(description) between 1 and 500),
  target_cents  bigint      check (target_cents > 0),
  target_date   date,
  priority      smallint    not null default 0 check (priority between 0 and 99),
  archived_at   timestamptz,
  created_at    timestamptz not null,
  created_by    uuid        not null references public.users (id),
  updated_at    timestamptz not null,
  updated_by    uuid        not null references public.users (id)
);

comment on table public.reserves is
  'Reserva (UC-53): o saldo é a soma das partes das contas de investimento vinculadas (G31).';

create unique index reserves_active_name_key on public.reserves (lower(name))
  where archived_at is null;
create index reserves_created_by_idx on public.reserves (created_by);
create index reserves_updated_by_idx on public.reserves (updated_by);

alter table public.reserves enable row level security;
revoke all on table public.reserves from public, anon, authenticated;
grant select, insert, update on table public.reserves to service_role;

select private.enable_auditing('public.reserves');

-- Vínculo reserva ↔ conta de investimento, com vigência (UC-54, G31). Vale no dia d se
-- valid_from <= d e (valid_to nulo ou d < valid_to). Encerrar = gravar valid_to.
create table public.reserve_accounts (
  id           uuid        primary key,
  reserve_id   uuid        not null references public.reserves (id),
  account_id   uuid        not null references public.accounts (id),
  share_kind   public.reserve_share_kind not null,
  -- amount: centavos; percent: centésimos de ponto percentual (100% = 10000); full: nulo.
  share_value  bigint,
  valid_from   date        not null,
  valid_to     date,
  created_at   timestamptz not null,
  created_by   uuid        not null references public.users (id),
  updated_at   timestamptz not null,
  updated_by   uuid        not null references public.users (id),

  constraint reserve_accounts_share_check check (
    case share_kind
      when 'full' then share_value is null
      when 'amount' then share_value > 0
      else share_value between 1 and 10000
    end
  ),
  constraint reserve_accounts_validity_check check (valid_to is null or valid_to > valid_from)
);

comment on table public.reserve_accounts is
  'Parte de uma conta de investimento que pertence a uma reserva, com vigência (UC-54).';

create index reserve_accounts_reserve_idx on public.reserve_accounts (reserve_id);
create index reserve_accounts_account_idx on public.reserve_accounts (account_id);
create index reserve_accounts_created_by_idx on public.reserve_accounts (created_by);
create index reserve_accounts_updated_by_idx on public.reserve_accounts (updated_by);

alter table public.reserve_accounts enable row level security;
revoke all on table public.reserve_accounts from public, anon, authenticated;
grant select, insert, update, delete on table public.reserve_accounts to service_role;

select private.enable_auditing('public.reserve_accounts');

-- Integridade dos vínculos (adiada): conta de investimento; sem sobreposição para a mesma
-- reserva e conta; num mesmo dia, a conta não passa de 100% somando as reservas, e o vínculo
-- integral não divide a conta com outro.
create function private.check_reserve_accounts()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.accounts a where a.id = new.account_id and a.type = 'investment'
  ) or exists (
    select 1
      from public.reserve_accounts o
     where o.id <> new.id
       and o.reserve_id = new.reserve_id
       and o.account_id = new.account_id
       and o.valid_from < coalesce(new.valid_to, 'infinity'::date)
       and new.valid_from < coalesce(o.valid_to, 'infinity'::date)
  ) or exists (
    -- O máximo da soma acontece no início de algum vínculo.
    select 1
      from public.reserve_accounts p
     cross join lateral (
       select coalesce(sum(case q.share_kind when 'full' then 10000
                                             when 'percent' then q.share_value
                                             else 0 end), 0) as total,
              count(*) filter (where q.share_kind = 'full') as fulls,
              count(*) as links
         from public.reserve_accounts q
        where q.account_id = p.account_id
          and q.valid_from <= p.valid_from
          and (q.valid_to is null or q.valid_to > p.valid_from)
     ) s
     where p.account_id = new.account_id
       and (s.total > 10000 or (s.fulls > 0 and s.links > 1))
  ) then
    raise exception using errcode = 'P0001', message = 'RESERVE_ACCOUNT_INVALID';
  end if;
  return null;
end;
$$;

create constraint trigger reserve_accounts_integrity
  after insert or update on public.reserve_accounts
  deferrable initially deferred
  for each row execute function private.check_reserve_accounts();

-- Destinação da sobra da mesada (UC-37, G32): parte de um aporte real ligada a uma reserva.
-- Desfazer = arquivar.
create table public.allowance_allocations (
  id                      uuid        primary key,
  user_id                 uuid        not null references public.users (id),
  reserve_id              uuid        not null references public.reserves (id),
  investment_movement_id  uuid        not null references public.investment_movements (id),
  amount_cents            bigint      not null check (amount_cents > 0),
  allocated_on            date        not null,
  archived_at             timestamptz,
  created_at              timestamptz not null,
  created_by              uuid        not null references public.users (id),
  updated_at              timestamptz not null,
  updated_by              uuid        not null references public.users (id)
);

comment on table public.allowance_allocations is
  'Sobra da mesada destinada a uma reserva (UC-37, G32): sai do acumulado de quem destinou.';

create index allowance_allocations_user_idx on public.allowance_allocations (user_id)
  where archived_at is null;
create index allowance_allocations_reserve_idx on public.allowance_allocations (reserve_id);
create index allowance_allocations_movement_idx on public.allowance_allocations (investment_movement_id);
create index allowance_allocations_created_by_idx on public.allowance_allocations (created_by);
create index allowance_allocations_updated_by_idx on public.allowance_allocations (updated_by);

alter table public.allowance_allocations enable row level security;
revoke all on table public.allowance_allocations from public, anon, authenticated;
grant select, insert, update on table public.allowance_allocations to service_role;

select private.enable_auditing('public.allowance_allocations');

-- Integridade (adiada): o movimento é um aporte ativo numa conta vinculada à reserva na data
-- do aporte, e as destinações ativas dele não passam do valor do aporte.
create function private.check_allowance_allocations()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.archived_at is not null then
    return null;
  end if;
  if not exists (
    select 1
      from public.investment_movements m
      join public.reserve_accounts l
        on l.account_id = m.account_id
       and l.reserve_id = new.reserve_id
       and l.valid_from <= m.movement_date
       and (l.valid_to is null or l.valid_to > m.movement_date)
     where m.id = new.investment_movement_id
       and m.kind = 'deposit'
       and m.archived_at is null
       and (select coalesce(sum(x.amount_cents), 0)
              from public.allowance_allocations x
             where x.investment_movement_id = m.id and x.archived_at is null) <= m.gross_cents
  ) then
    raise exception using errcode = 'P0001', message = 'ALLOWANCE_ALLOCATION_INVALID';
  end if;
  return null;
end;
$$;

create constraint trigger allowance_allocations_integrity
  after insert or update on public.allowance_allocations
  deferrable initially deferred
  for each row execute function private.check_allowance_allocations();

-- Excluir um aporte desfaz também as destinações dele (o valor volta ao acumulado da mesada).
create or replace function public.archive_investment_movement(p_id uuid, p_at timestamptz, p_by uuid)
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
  update public.allowance_allocations
     set archived_at = p_at, updated_at = p_at, updated_by = p_by
   where investment_movement_id = p_id and archived_at is null;
end;
$$;

-- Saldo de cada reserva ativa no fim do dia (G31): a soma das partes dos vínculos vigentes,
-- sobre o saldo de cada conta naquele dia (investment_balance_at). Por valor: no máximo o saldo.
create function public.reserve_balances_at(p_date date)
returns table (reserve_id uuid, balance_cents bigint)
language sql
stable
set search_path = ''
as $$
  select r.id,
         coalesce(sum(
           case l.share_kind
             when 'full' then b.balance
             when 'percent' then (b.balance * l.share_value) / 10000
             else least(l.share_value, greatest(b.balance, 0))
           end
         ), 0)::bigint
    from public.reserves r
    left join public.reserve_accounts l
      on l.reserve_id = r.id
     and l.valid_from <= p_date
     and (l.valid_to is null or l.valid_to > p_date)
    left join lateral (
      select public.investment_balance_at(l.account_id, p_date) as balance
    ) b on l.id is not null
   where r.archived_at is null
   group by r.id;
$$;

-- Saldo de cada reserva ativa no fim de cada mês, de p_from a p_to (primeiro dia).
create function public.get_reserve_months(p_from date, p_to date)
returns table (reserve_id uuid, reference_month date, balance_cents bigint)
language sql
stable
set search_path = ''
as $$
  select b.reserve_id, g.month, b.balance_cents
    from (
      select d::date as month
        from generate_series(date_trunc('month', p_from), date_trunc('month', p_to),
                             interval '1 month') d
    ) g
   cross join lateral public.reserve_balances_at((g.month + interval '1 month')::date - 1) b
   order by b.reserve_id, g.month;
$$;

revoke all on function public.reserve_balances_at(date) from public, anon, authenticated;
grant execute on function public.reserve_balances_at(date) to service_role;
revoke all on function public.get_reserve_months(date, date) from public, anon, authenticated;
grant execute on function public.get_reserve_months(date, date) to service_role;
