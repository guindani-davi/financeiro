-- Fase 4, PR 3: reembolsos (UC-42, UC-46; 04-banco-de-dados.md, seção 18).

create type public.refund_link_kind as enum ('share', 'item', 'credit', 'income');

-- Para onde vai cada parte de um reembolso (G25). As chaves para partes e itens são adiadas:
-- editar uma transação apaga e regrava os itens e as partes com os mesmos ids, e o vínculo só é
-- conferido no fim. Apagar de verdade um item vinculado falha (o vínculo precisa sair antes).
create table public.refund_links (
  id                     uuid                    primary key,
  refund_transaction_id  uuid                    not null references public.transactions (id),
  kind                   public.refund_link_kind not null,
  split_share_id         uuid                    references public.split_shares (id)
                                                 deferrable initially deferred,
  transaction_item_id    uuid                    references public.transaction_items (id)
                                                 deferrable initially deferred,
  person_id              uuid                    references public.people (id),
  income_subcategory_id  uuid                    references public.subcategories (id),
  amount_cents           bigint                  not null check (amount_cents > 0),
  created_at             timestamptz             not null,
  created_by             uuid                    not null references public.users (id),
  updated_at             timestamptz             not null,
  updated_by             uuid                    not null references public.users (id),

  constraint refund_links_target_check check (
    (kind = 'share') = (split_share_id is not null)
    and (kind = 'item') = (transaction_item_id is not null)
    and (kind = 'credit') = (person_id is not null)
    and (kind = 'income') = (income_subcategory_id is not null)
  )
);

comment on table public.refund_links is
  'Distribuição de um reembolso (UC-42): partes de pessoas, itens (estorno sem pessoa), crédito da pessoa ou receita.';

create index refund_links_refund_idx on public.refund_links (refund_transaction_id);
create index refund_links_share_idx on public.refund_links (split_share_id);
create index refund_links_item_idx on public.refund_links (transaction_item_id);
create index refund_links_person_idx on public.refund_links (person_id);
create index refund_links_income_subcategory_idx on public.refund_links (income_subcategory_id);
create index refund_links_created_by_idx on public.refund_links (created_by);
create index refund_links_updated_by_idx on public.refund_links (updated_by);

-- Sugestão ignorada (UC-42), como match_dismissals.
create table public.refund_dismissals (
  id                     uuid        primary key,
  user_id                uuid        not null references public.users (id),
  refund_transaction_id  uuid        not null references public.transactions (id),
  target_key             text        not null check (char_length(target_key) between 1 and 80),
  dismissed_at           timestamptz not null,
  created_at             timestamptz not null,
  created_by             uuid        not null references public.users (id),
  updated_at             timestamptz not null,
  updated_by             uuid        not null references public.users (id),

  constraint refund_dismissals_key unique (user_id, refund_transaction_id, target_key)
);

create index refund_dismissals_refund_idx on public.refund_dismissals (refund_transaction_id);
create index refund_dismissals_created_by_idx on public.refund_dismissals (created_by);
create index refund_dismissals_updated_by_idx on public.refund_dismissals (updated_by);

alter table public.refund_links enable row level security;
alter table public.refund_dismissals enable row level security;
revoke all on table public.refund_links, public.refund_dismissals from public, anon, authenticated;
-- Os vínculos são trocados inteiros a cada gravação; o log guarda os anteriores.
grant select, insert, update, delete on table public.refund_links to service_role;
grant select, insert on table public.refund_dismissals to service_role;

select private.enable_auditing('public.refund_links');
select private.enable_auditing('public.refund_dismissals');

-- Integridade dos reembolsos (adiada): o reembolso é uma entrada ativa e os vínculos não passam
-- dele; a parte não recebe mais que o esperado; o estorno sem pessoa vai para item de despesa
-- fora da mesada e não passa da parte do casal do item; o excedente como receita vai para
-- subcategoria de receita não privada. Roda ao mudar vínculos e ao mudar partes ou itens.
create function private.check_refund_links()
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

  -- Partes: recebido até o esperado.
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
               and r.archived_at is null and r.bank_status <> 'canceled') > sh.expected_amount_cents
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

create constraint trigger refund_links_integrity
  after insert or update on public.refund_links
  deferrable initially deferred
  for each row execute function private.check_refund_links();

create constraint trigger split_shares_refund_integrity
  after insert or update on public.split_shares
  deferrable initially deferred
  for each row execute function private.check_refund_links();

create constraint trigger transaction_items_refund_integrity
  after insert or update on public.transaction_items
  deferrable initially deferred
  for each row execute function private.check_refund_links();

-- Troca todos os vínculos de um reembolso (optimistic locking pelo updated_at do reembolso).
create function public.save_refund_links(
  p_refund_id uuid,
  p_links jsonb,
  p_expected_updated_at timestamptz,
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
begin
  update public.transactions
     set updated_at = v_at, updated_by = v_by
   where id = p_refund_id
     and updated_at = p_expected_updated_at
     and archived_at is null;
  if not found then
    return false;
  end if;

  delete from public.refund_links where refund_transaction_id = p_refund_id;
  insert into public.refund_links (
    id, refund_transaction_id, kind, split_share_id, transaction_item_id, person_id,
    income_subcategory_id, amount_cents, created_at, created_by, updated_at, updated_by
  )
  select (l ->> 'id')::uuid, p_refund_id, (l ->> 'kind')::public.refund_link_kind,
         (l ->> 'split_share_id')::uuid, (l ->> 'transaction_item_id')::uuid,
         (l ->> 'person_id')::uuid, (l ->> 'income_subcategory_id')::uuid,
         (l ->> 'amount_cents')::bigint, v_at, v_by, v_at, v_by
    from jsonb_array_elements(coalesce(p_links, '[]'::jsonb)) l;
  return true;
end;
$$;

revoke execute on function public.save_refund_links(uuid, jsonb, timestamptz, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_refund_links(uuid, jsonb, timestamptz, jsonb) to service_role;

-- Partes em aberto (esperado > recebido), das mais antigas para as mais novas. Só contam os
-- reembolsos ativos. `p_person_id` nulo = de todas as pessoas.
create function public.get_open_shares(p_person_id uuid)
returns table (
  split_share_id uuid,
  person_id uuid,
  transaction_id uuid,
  transaction_item_id uuid,
  transaction_date date,
  description text,
  subcategory_name text,
  expected_amount_cents bigint,
  received_amount_cents bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select sh.id, sh.person_id, t.id, i.id, t.transaction_date, t.description, s.name,
         sh.expected_amount_cents, r.received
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
   where (p_person_id is null or sh.person_id = p_person_id)
     and t.archived_at is null
     and t.bank_status <> 'canceled'
     and r.received < sh.expected_amount_cents
   order by t.transaction_date, t.id, sh.id;
$$;

revoke execute on function public.get_open_shares(uuid) from public, anon, authenticated;
grant execute on function public.get_open_shares(uuid) to service_role;

-- Sugestões de reembolso (UC-42), menos as ignoradas pela pessoa:
--   person: entrada com o documento da contraparte cadastrado numa pessoa com partes em aberto;
--   purchase: estorno no cartão × compra do mesmo cartão, mesmo valor, até 90 dias antes.
-- A entrada é um reembolso com valor a distribuir, ou uma receita importada ainda a revisar e
-- sem itens (aceitar a sugestão a torna reembolso). `target_key` identifica o alvo ignorado.
create function public.find_refund_suggestions(p_viewer_id uuid)
returns table (kind text, refund_id uuid, target_key text, person_id uuid, purchase_id uuid)
language sql
stable
security invoker
set search_path = ''
as $$
  with refunds as (
    select t.id, t.account_id, t.amount_cents, t.transaction_date, t.counterparty,
           a.type as account_type
      from public.transactions t
      join public.accounts a on a.id = t.account_id
     where t.archived_at is null
       and t.bank_status <> 'canceled'
       and t.amount_cents > 0
       and t.transfer_id is null
       and (a.owner_id is null or a.owner_id = p_viewer_id)
       and (t.type = 'refund'
            or (t.type = 'income' and t.review_status = 'pending'
                and not exists (select 1 from public.transaction_items i
                                 where i.transaction_id = t.id)))
       and (select coalesce(sum(l.amount_cents), 0) from public.refund_links l
             where l.refund_transaction_id = t.id) < t.amount_cents
  ),
  suggestions as (
    select 'person'::text as kind, r.id as refund_id, 'person:' || p.id as target_key,
           p.id as person_id, null::uuid as purchase_id
      from refunds r
      join public.people p
        on p.document = regexp_replace(coalesce(r.counterparty ->> 'document', ''), '\D', '', 'g')
     where p.archived_at is null
       and p.document is not null
       and exists (select 1 from public.get_open_shares(p.id))
    union all
    select 'purchase', r.id, 'purchase:' || c.id, null, c.id
      from refunds r
      join public.transactions c
        on c.account_id = r.account_id
       and c.amount_cents = -r.amount_cents
       and c.transaction_date between r.transaction_date - 90 and r.transaction_date
     where r.account_type = 'credit_card'
       and c.type = 'expense'
       and c.archived_at is null
       and c.bank_status <> 'canceled'
       and exists (select 1 from public.transaction_items i
                     join public.subcategories s on s.id = i.subcategory_id
                    where i.transaction_id = c.id and not s.is_private)
  )
  select s.kind, s.refund_id, s.target_key, s.person_id, s.purchase_id
    from suggestions s
   where not exists (
     select 1 from public.refund_dismissals d
      where d.user_id = p_viewer_id
        and d.refund_transaction_id = s.refund_id
        and d.target_key = s.target_key);
$$;

revoke execute on function public.find_refund_suggestions(uuid) from public, anon, authenticated;
grant execute on function public.find_refund_suggestions(uuid) to service_role;

-- Itens de compra que um estorno sem pessoa pode abater: despesas visíveis até 90 dias antes
-- do reembolso, fora da mesada, com parte do casal ainda não estornada. A mesma conta e o mesmo
-- valor vêm primeiro.
create function public.find_refund_purchases(p_viewer_id uuid, p_refund_id uuid)
returns table (
  transaction_id uuid,
  transaction_item_id uuid,
  transaction_date date,
  description text,
  subcategory_name text,
  transaction_amount_cents bigint,
  couple_amount_cents bigint,
  refunded_amount_cents bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select t.id, i.id, t.transaction_date, t.description, s.name, -t.amount_cents,
         i.amount_cents - coalesce((select sum(sh.expected_amount_cents) from public.split_shares sh
                                     where sh.transaction_item_id = i.id), 0),
         coalesce((select sum(l.amount_cents)
                     from public.refund_links l
                     join public.transactions rt on rt.id = l.refund_transaction_id
                    where l.transaction_item_id = i.id
                      and l.refund_transaction_id <> p_refund_id
                      and rt.archived_at is null and rt.bank_status <> 'canceled'), 0)::bigint
    from public.transactions r
    join public.transactions t
      on t.transaction_date between r.transaction_date - 90 and r.transaction_date
    join public.accounts a on a.id = t.account_id
    join public.transaction_items i on i.transaction_id = t.id
    join public.subcategories s on s.id = i.subcategory_id
   where r.id = p_refund_id
     and t.type = 'expense'
     and t.archived_at is null
     and t.bank_status <> 'canceled'
     and not s.is_private
     and (t.review_status = 'reviewed' or a.owner_id is null or a.owner_id = p_viewer_id)
   order by (t.account_id = r.account_id and -t.amount_cents = r.amount_cents) desc,
            t.account_id = r.account_id desc, t.transaction_date desc, t.id, i.id
   limit 200;
$$;

revoke execute on function public.find_refund_purchases(uuid, uuid) from public, anon, authenticated;
grant execute on function public.find_refund_purchases(uuid, uuid) to service_role;

-- Totais do mês: o estorno sem pessoa abate o item no mês do item (G26) e o excedente que virou
-- receita entra no mês do reembolso (G25).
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
  all_rows as (
    select * from item_rows
    union all
    select * from income_rows
  )
  select kind, category_id, category_name, category_order, subcategory_id, subcategory_name,
         subcategory_order, is_private, owner_id, sum(amount_cents)::bigint
    from all_rows
   group by kind, category_id, category_name, category_order, subcategory_id, subcategory_name,
            subcategory_order, is_private, owner_id
  -- Item todo de outras pessoas ou todo estornado: nada para o casal.
  having sum(amount_cents) <> 0;
$$;
