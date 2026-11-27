-- Fase 4, PR 4: baixas e valores a receber (UC-43, UC-44; 04-banco-de-dados.md, seção 18).

-- Baixa de uma parte que a pessoa não vai devolver (G27). Desfazer = arquivar. A chave para a
-- parte é adiada, como em refund_links: editar a transação regrava as partes com os mesmos ids.
create table public.refund_write_offs (
  id               uuid        primary key,
  split_share_id   uuid        not null references public.split_shares (id)
                               deferrable initially deferred,
  amount_cents     bigint      not null check (amount_cents > 0),
  subcategory_id   uuid        not null references public.subcategories (id),
  reference_month  date        not null,
  reason           text        check (char_length(reason) between 1 and 200),
  archived_at      timestamptz,
  created_at       timestamptz not null,
  created_by       uuid        not null references public.users (id),
  updated_at       timestamptz not null,
  updated_by       uuid        not null references public.users (id),

  constraint refund_write_offs_reference_month_first_day_check
    check (reference_month = date_trunc('month', reference_month)::date)
);

comment on table public.refund_write_offs is
  'Baixa (UC-43, G27): o que falta de uma parte vira despesa do casal no mês e na subcategoria escolhidos.';

create index refund_write_offs_share_idx on public.refund_write_offs (split_share_id);
create index refund_write_offs_subcategory_idx on public.refund_write_offs (subcategory_id);
create index refund_write_offs_month_idx on public.refund_write_offs (reference_month)
  where archived_at is null;
create index refund_write_offs_created_by_idx on public.refund_write_offs (created_by);
create index refund_write_offs_updated_by_idx on public.refund_write_offs (updated_by);

alter table public.refund_write_offs enable row level security;
revoke all on table public.refund_write_offs from public, anon, authenticated;
grant select, insert, update on table public.refund_write_offs to service_role;

select private.enable_auditing('public.refund_write_offs');

-- Integridade das baixas (adiada): a subcategoria é de despesa e não privada; a parte não fica
-- com recebido + baixado acima do esperado.
create function private.check_refund_write_offs()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.archived_at is not null then
    return null;
  end if;
  if exists (
    select 1
      from public.subcategories s
      join public.categories c on c.id = s.category_id
     where s.id = new.subcategory_id
       and (c.kind <> 'expense' or s.is_private)
  ) or exists (
    select 1
      from public.split_shares sh
     where sh.id = new.split_share_id
       and (select coalesce(sum(l.amount_cents), 0)
              from public.refund_links l
              join public.transactions r on r.id = l.refund_transaction_id
             where l.split_share_id = sh.id
               and r.archived_at is null and r.bank_status <> 'canceled')
         + (select coalesce(sum(w.amount_cents), 0)
              from public.refund_write_offs w
             where w.split_share_id = sh.id and w.archived_at is null) > sh.expected_amount_cents
  ) then
    raise exception using errcode = 'P0001', message = 'REFUND_WRITE_OFF_INVALID';
  end if;
  return null;
end;
$$;

create constraint trigger refund_write_offs_integrity
  after insert or update on public.refund_write_offs
  deferrable initially deferred
  for each row execute function private.check_refund_write_offs();

-- Os vínculos de reembolso também respeitam as baixas.
create or replace function private.check_refund_links()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_refund uuid;
  v_share uuid;
  v_item uuid;
begin
  if tg_table_name = 'refund_links' then
    v_refund := new.refund_transaction_id;
  elsif tg_table_name = 'split_shares' then
    v_share := new.id;
  else
    v_item := new.id;
  end if;

  -- O reembolso: entrada, ativo, tipo refund, vínculos até o valor.
  if v_refund is not null and exists (
    select 1
      from public.transactions r
     where r.id = v_refund
       and (r.type <> 'refund' or r.amount_cents <= 0 or r.archived_at is not null
            or r.bank_status = 'canceled'
            or (select coalesce(sum(l.amount_cents), 0) from public.refund_links l
                 where l.refund_transaction_id = r.id) > r.amount_cents)
  ) then
    raise exception using errcode = 'P0001', message = 'REFUND_LINKS_INVALID';
  end if;

  -- Partes: recebido + baixado até o esperado.
  if exists (
    select 1
      from public.split_shares sh
     where (sh.id = v_share
            or sh.id in (select l.split_share_id from public.refund_links l
                          where l.refund_transaction_id = v_refund and l.kind = 'share'))
       and (select coalesce(sum(l.amount_cents), 0)
              from public.refund_links l
              join public.transactions r on r.id = l.refund_transaction_id
             where l.split_share_id = sh.id
               and r.archived_at is null and r.bank_status <> 'canceled')
         + (select coalesce(sum(w.amount_cents), 0)
              from public.refund_write_offs w
             where w.split_share_id = sh.id and w.archived_at is null) > sh.expected_amount_cents
  ) then
    raise exception using errcode = 'P0001', message = 'REFUND_LINKS_INVALID';
  end if;

  -- Itens: despesa fora da mesada, estornos até a parte do casal.
  if exists (
    select 1
      from public.transaction_items i
      join public.transactions t on t.id = i.transaction_id
      join public.subcategories s on s.id = i.subcategory_id
     where (i.id = v_item
            or i.id in (select l.transaction_item_id from public.refund_links l
                         where l.refund_transaction_id = v_refund and l.kind = 'item'))
       and exists (select 1 from public.refund_links l where l.transaction_item_id = i.id)
       and (t.type <> 'expense' or s.is_private
            or (select coalesce(sum(l.amount_cents), 0)
                  from public.refund_links l
                  join public.transactions r on r.id = l.refund_transaction_id
                 where l.transaction_item_id = i.id
                   and r.archived_at is null and r.bank_status <> 'canceled')
               > i.amount_cents - (select coalesce(sum(sh.expected_amount_cents), 0)
                                     from public.split_shares sh
                                    where sh.transaction_item_id = i.id))
  ) then
    raise exception using errcode = 'P0001', message = 'REFUND_LINKS_INVALID';
  end if;

  -- Receita: subcategoria de receita, não privada.
  if v_refund is not null and exists (
    select 1
      from public.refund_links l
      join public.subcategories s on s.id = l.income_subcategory_id
      join public.categories c on c.id = s.category_id
     where l.refund_transaction_id = v_refund
       and l.kind = 'income'
       and (c.kind <> 'income' or s.is_private)
  ) then
    raise exception using errcode = 'P0001', message = 'REFUND_LINKS_INVALID';
  end if;

  return null;
end;
$$;

-- Partes em aberto: agora com o baixado (recebido + baixado < esperado).
drop function public.get_open_shares(uuid);

create function public.get_open_shares(p_person_id uuid)
returns table (
  split_share_id uuid,
  person_id uuid,
  transaction_id uuid,
  transaction_item_id uuid,
  subcategory_id uuid,
  transaction_date date,
  description text,
  subcategory_name text,
  expected_amount_cents bigint,
  received_amount_cents bigint,
  written_off_amount_cents bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select sh.id, sh.person_id, t.id, i.id, s.id, t.transaction_date, t.description, s.name,
         sh.expected_amount_cents, r.received, w.written_off
    from public.split_shares sh
    join public.transaction_items i on i.id = sh.transaction_item_id
    join public.transactions t on t.id = i.transaction_id
    join public.subcategories s on s.id = i.subcategory_id
    cross join lateral (
      select coalesce(sum(l.amount_cents), 0)::bigint as received
        from public.refund_links l
        join public.transactions rt on rt.id = l.refund_transaction_id
       where l.split_share_id = sh.id
         and rt.archived_at is null and rt.bank_status <> 'canceled'
    ) r
    cross join lateral (
      select coalesce(sum(wo.amount_cents), 0)::bigint as written_off
        from public.refund_write_offs wo
       where wo.split_share_id = sh.id and wo.archived_at is null
    ) w
   where (p_person_id is null or sh.person_id = p_person_id)
     and t.archived_at is null
     and t.bank_status <> 'canceled'
     and r.received + w.written_off < sh.expected_amount_cents
   order by t.transaction_date, t.id, sh.id;
$$;

revoke execute on function public.get_open_shares(uuid) from public, anon, authenticated;
grant execute on function public.get_open_shares(uuid) to service_role;

-- A receber por pessoa (UC-44): esperado, recebido, baixado e o crédito (vínculos `credit` de
-- reembolsos ativos). Em aberto = esperado − recebido − baixado − crédito.
create function public.get_receivables()
returns table (
  person_id uuid,
  expected_amount_cents bigint,
  received_amount_cents bigint,
  written_off_amount_cents bigint,
  credit_amount_cents bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with shares as (
    select sh.person_id,
           sum(sh.expected_amount_cents)::bigint as expected,
           coalesce(sum((select sum(l.amount_cents)
                           from public.refund_links l
                           join public.transactions rt on rt.id = l.refund_transaction_id
                          where l.split_share_id = sh.id
                            and rt.archived_at is null and rt.bank_status <> 'canceled')), 0)::bigint
             as received,
           coalesce(sum((select sum(w.amount_cents) from public.refund_write_offs w
                          where w.split_share_id = sh.id and w.archived_at is null)), 0)::bigint
             as written_off
      from public.split_shares sh
      join public.transaction_items i on i.id = sh.transaction_item_id
      join public.transactions t on t.id = i.transaction_id
     where t.archived_at is null and t.bank_status <> 'canceled'
     group by sh.person_id
  ),
  credits as (
    select l.person_id, sum(l.amount_cents)::bigint as credit
      from public.refund_links l
      join public.transactions rt on rt.id = l.refund_transaction_id
     where l.kind = 'credit'
       and rt.archived_at is null and rt.bank_status <> 'canceled'
     group by l.person_id
  )
  select p.id, coalesce(s.expected, 0), coalesce(s.received, 0), coalesce(s.written_off, 0),
         coalesce(c.credit, 0)
    from public.people p
    left join shares s on s.person_id = p.id
    left join credits c on c.person_id = p.id
   where s.person_id is not null or c.person_id is not null;
$$;

revoke execute on function public.get_receivables() from public, anon, authenticated;
grant execute on function public.get_receivables() to service_role;

-- Totais do mês: as baixas entram como despesa no mês e na subcategoria delas (G27).
create or replace function public.get_month_totals(p_reference_month date)
returns table (
  kind              public.category_kind,
  category_id       uuid,
  category_name     text,
  category_order    integer,
  subcategory_id    uuid,
  subcategory_name  text,
  subcategory_order integer,
  is_private        boolean,
  owner_id          uuid,
  total_cents       bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with item_rows as (
    select c.kind,
           c.id as category_id,
           c.name as category_name,
           c.sort_order as category_order,
           s.id as subcategory_id,
           s.name as subcategory_name,
           s.sort_order as subcategory_order,
           s.is_private,
           a.owner_id,
           i.amount_cents
             - coalesce((select sum(sh.expected_amount_cents) from public.split_shares sh
                          where sh.transaction_item_id = i.id), 0)
             - coalesce((select sum(l.amount_cents)
                           from public.refund_links l
                           join public.transactions r on r.id = l.refund_transaction_id
                          where l.transaction_item_id = i.id
                            and r.archived_at is null and r.bank_status <> 'canceled'), 0)
             as amount_cents
      from public.transactions t
      join public.accounts a on a.id = t.account_id
      join public.transaction_items i on i.transaction_id = t.id
      join public.subcategories s on s.id = i.subcategory_id
      join public.categories c on c.id = s.category_id
     where t.archived_at is null
       and t.bank_status <> 'canceled'
       and t.reference_month = p_reference_month
       and t.type in ('expense', 'income')
  ),
  income_rows as (
    -- Excedente de reembolso que virou receita (G25), no mês do reembolso.
    select c.kind, c.id, c.name, c.sort_order, s.id, s.name, s.sort_order, s.is_private,
           a.owner_id, l.amount_cents
      from public.refund_links l
      join public.transactions r on r.id = l.refund_transaction_id
      join public.accounts a on a.id = r.account_id
      join public.subcategories s on s.id = l.income_subcategory_id
      join public.categories c on c.id = s.category_id
     where l.kind = 'income'
       and r.archived_at is null
       and r.bank_status <> 'canceled'
       and r.reference_month = p_reference_month
  ),
  write_off_rows as (
    -- Baixa (G27): o que a pessoa não vai devolver vira despesa do casal no mês da baixa, na
    -- subcategoria escolhida; o dono é o da conta da despesa original.
    select c.kind, c.id, c.name, c.sort_order, s.id, s.name, s.sort_order, s.is_private,
           a.owner_id, w.amount_cents
      from public.refund_write_offs w
      join public.split_shares sh on sh.id = w.split_share_id
      join public.transaction_items i on i.id = sh.transaction_item_id
      join public.transactions t on t.id = i.transaction_id
      join public.accounts a on a.id = t.account_id
      join public.subcategories s on s.id = w.subcategory_id
      join public.categories c on c.id = s.category_id
     where w.archived_at is null
       and w.reference_month = p_reference_month
       and t.archived_at is null
       and t.bank_status <> 'canceled'
  ),
  all_rows as (
    select * from item_rows
    union all
    select * from income_rows
    union all
    select * from write_off_rows
  )
  select kind, category_id, category_name, category_order, subcategory_id, subcategory_name,
         subcategory_order, is_private, owner_id, sum(amount_cents)::bigint
    from all_rows
   group by kind, category_id, category_name, category_order, subcategory_id, subcategory_name,
            subcategory_order, is_private, owner_id
  -- Item todo de outras pessoas ou todo estornado: nada para o casal.
  having sum(amount_cents) <> 0;
$$;
