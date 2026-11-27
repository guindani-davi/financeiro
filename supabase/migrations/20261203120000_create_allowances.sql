-- Fase 3, PR 5: mesadas (UC-36; 04-banco-de-dados.md, seção 17). O resumo (sobra, acumulado) e
-- a mesada no orçamento ficam no back-end, com a privacidade P2.

create type public.allowance_kind as enum ('basic', 'extra');

-- Valor da mesada de cada um, por vigência (G16). Os dois definem os valores de qualquer um.
create table public.allowances (
  id            uuid                  primary key,
  user_id       uuid                  not null references public.users (id),
  kind          public.allowance_kind not null,
  amount_cents  bigint                not null check (amount_cents >= 0),
  valid_from    date                  not null check (extract(day from valid_from) = 1),
  created_at    timestamptz           not null,
  created_by    uuid                  not null references public.users (id),
  updated_at    timestamptz           not null,
  updated_by    uuid                  not null references public.users (id),

  constraint allowances_version_key unique (user_id, kind, valid_from)
);

comment on table public.allowances is
  'Mesada básica e extra de cada pessoa, por vigência (UC-36). A extra sai no modo Emergência.';

create index allowances_created_by_idx on public.allowances (created_by);
create index allowances_updated_by_idx on public.allowances (updated_by);

alter table public.allowances enable row level security;
revoke all on table public.allowances from public, anon, authenticated;
grant select, insert, update on table public.allowances to service_role;

select private.enable_auditing('public.allowances');

-- Gasto da mesada por pessoa, mês e subcategoria: itens em subcategorias privadas, nas contas
-- da pessoa, com competência no intervalo. A subcategoria só é mostrada ao dono (P2): quem
-- filtra é o back-end.
create function public.get_allowance_spending(p_from_month date, p_to_month date)
returns table (owner_id uuid, reference_month date, subcategory_id uuid, subcategory_name text, total_cents bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select a.owner_id, t.reference_month, s.id, s.name, sum(i.amount_cents)::bigint
    from public.transactions t
    join public.accounts a on a.id = t.account_id
    join public.transaction_items i on i.transaction_id = t.id
    join public.subcategories s on s.id = i.subcategory_id
   where s.is_private
     and a.owner_id is not null
     and t.archived_at is null
     and t.bank_status <> 'canceled'
     and t.type = 'expense'
     and t.reference_month between p_from_month and p_to_month
   group by a.owner_id, t.reference_month, s.id, s.name;
$$;

revoke execute on function public.get_allowance_spending(date, date) from public, anon, authenticated;
grant execute on function public.get_allowance_spending(date, date) to service_role;
