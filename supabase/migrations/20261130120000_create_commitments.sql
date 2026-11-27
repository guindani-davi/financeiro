-- Fase 3, PR 2: compromissos recorrentes e ocorrências do mês (UC-30 a UC-32;
-- 04-banco-de-dados.md, seção 17).

create type public.commitment_recurrence as enum ('monthly');
create type public.commitment_amount_type as enum ('fixed', 'estimated', 'monthly_input');
create type public.payment_method as enum ('boleto', 'pix', 'card', 'auto_debit', 'other');
create type public.occurrence_status as enum ('expected', 'settled', 'skipped');

-- Compromisso: do casal (G15), por isso nunca numa subcategoria privada.
create table public.commitments (
  id                    uuid                          primary key,
  name                  text                          not null check (char_length(btrim(name)) between 1 and 80),
  kind                  public.category_kind          not null,
  subcategory_id        uuid                          not null references public.subcategories (id),
  recurrence            public.commitment_recurrence  not null default 'monthly',
  due_day               smallint                      not null check (due_day between 1 and 31),
  amount_type           public.commitment_amount_type not null,
  payer_id              uuid                          references public.users (id),
  default_account_id    uuid                          references public.accounts (id),
  payment_method        public.payment_method,
  is_essential          boolean                       not null default false,
  reminder_days_before  smallint                      not null default 3 check (reminder_days_before between 0 and 30),
  start_month           date                          not null check (extract(day from start_month) = 1),
  archived_at           timestamptz,
  created_at            timestamptz                   not null,
  created_by            uuid                          not null references public.users (id),
  updated_at            timestamptz                   not null,
  updated_by            uuid                          not null references public.users (id)
);

comment on table public.commitments is
  'Compromissos recorrentes: contas da casa e entradas previstas (UC-30). Do casal: subcategoria nunca privada.';
comment on column public.commitments.payer_id is 'Responsável habitual; null = o casal.';
comment on column public.commitments.due_day is 'Dia de vencimento; num mês mais curto, vale o último dia.';

create unique index commitments_name_key on public.commitments (lower(name)) where archived_at is null;
create index commitments_subcategory_id_idx on public.commitments (subcategory_id);
create index commitments_payer_id_idx on public.commitments (payer_id);
create index commitments_default_account_id_idx on public.commitments (default_account_id);
create index commitments_created_by_idx on public.commitments (created_by);
create index commitments_updated_by_idx on public.commitments (updated_by);

-- Versões do valor (G16): o mês usa a última com valid_from <= mês.
create table public.commitment_amounts (
  id             uuid        primary key,
  commitment_id  uuid        not null references public.commitments (id),
  amount_cents   bigint      not null check (amount_cents > 0),
  valid_from     date        not null check (extract(day from valid_from) = 1),
  created_at     timestamptz not null,
  created_by     uuid        not null references public.users (id),
  updated_at     timestamptz not null,
  updated_by     uuid        not null references public.users (id),

  constraint commitment_amounts_version_key unique (commitment_id, valid_from)
);

comment on table public.commitment_amounts is 'Valor do compromisso por vigência (G16). monthly_input não tem versões.';

create index commitment_amounts_created_by_idx on public.commitment_amounts (created_by);
create index commitment_amounts_updated_by_idx on public.commitment_amounts (updated_by);

-- Ocorrência: a instância do mês (G18). "Atrasada" não é gravada: é expected com due_date < hoje (G19).
create table public.commitment_occurrences (
  id                     uuid                     primary key,
  commitment_id          uuid                     not null references public.commitments (id),
  reference_month        date                     not null check (extract(day from reference_month) = 1),
  due_date               date                     not null,
  expected_amount_cents  bigint                   check (expected_amount_cents > 0),
  is_amount_manual       boolean                  not null default false,
  status                 public.occurrence_status not null default 'expected',
  transaction_id         uuid                     references public.transactions (id),
  notes                  text                     check (char_length(notes) <= 500),
  created_at             timestamptz              not null,
  created_by             uuid                     not null references public.users (id),
  updated_at             timestamptz              not null,
  updated_by             uuid                     not null references public.users (id),

  constraint commitment_occurrences_month_key unique (commitment_id, reference_month),
  constraint commitment_occurrences_transaction_key unique (transaction_id),
  constraint commitment_occurrences_settled_check check ((status = 'settled') = (transaction_id is not null))
);

comment on table public.commitment_occurrences is
  'Ocorrência mensal de um compromisso (UC-31). Atrasada = expected com due_date antes de hoje.';
comment on column public.commitment_occurrences.expected_amount_cents is 'Previsto; null = a informar (monthly_input).';
comment on column public.commitment_occurrences.is_amount_manual is
  'O previsto foi digitado nesta ocorrência: mudar o valor do compromisso não o sobrescreve.';

create index commitment_occurrences_reference_month_idx on public.commitment_occurrences (reference_month);
create index commitment_occurrences_created_by_idx on public.commitment_occurrences (created_by);
create index commitment_occurrences_updated_by_idx on public.commitment_occurrences (updated_by);

alter table public.commitments enable row level security;
alter table public.commitment_amounts enable row level security;
alter table public.commitment_occurrences enable row level security;
revoke all on table public.commitments, public.commitment_amounts, public.commitment_occurrences
  from public, anon, authenticated;
grant select, insert, update on table public.commitments, public.commitment_amounts, public.commitment_occurrences
  to service_role;

select private.enable_auditing('public.commitments');
select private.enable_auditing('public.commitment_amounts');
select private.enable_auditing('public.commitment_occurrences');

-- Subcategoria do compromisso: do mesmo tipo e não privada.
create function private.check_commitment_subcategory()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1
      from public.subcategories s
      join public.categories c on c.id = s.category_id
     where s.id = new.subcategory_id
       and c.kind = new.kind
       and not s.is_private
  ) then
    raise exception using errcode = 'P0001', message = 'COMMITMENT_SUBCATEGORY_INVALID';
  end if;
  return new;
end;
$$;

create trigger commitments_subcategory_check
  before insert or update of subcategory_id, kind on public.commitments
  for each row execute function private.check_commitment_subcategory();

-- E a subcategoria de um compromisso ativo não vira privada.
create function private.check_subcategory_private_commitment()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.is_private and not old.is_private and exists (
    select 1 from public.commitments c where c.subcategory_id = new.id and c.archived_at is null
  ) then
    raise exception using errcode = 'P0001', message = 'COMMITMENT_SUBCATEGORY_INVALID';
  end if;
  return new;
end;
$$;

create trigger subcategories_private_commitment_check
  before update of is_private on public.subcategories
  for each row execute function private.check_subcategory_private_commitment();

-- Transação ligada (UC-32): ativa, despesa (ou receita) na direção do compromisso e não só de
-- mesada. Ajuste e transferência não pagam conta.
create function private.check_occurrence_transaction()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_kind public.category_kind;
begin
  if new.transaction_id is null then
    return null;
  end if;
  select c.kind into v_kind from public.commitments c where c.id = new.commitment_id;
  if not exists (
    select 1
      from public.transactions t
     where t.id = new.transaction_id
       and t.archived_at is null
       and t.bank_status <> 'canceled'
       and t.type = (case when v_kind = 'expense' then 'expense' else 'income' end)::public.transaction_type
       and (case when v_kind = 'expense' then t.amount_cents < 0 else t.amount_cents > 0 end)
       and not (
         exists (select 1 from public.transaction_items i where i.transaction_id = t.id)
         and not exists (
           select 1
             from public.transaction_items i
             join public.subcategories s on s.id = i.subcategory_id
            where i.transaction_id = t.id and not s.is_private
         )
       )
  ) then
    raise exception using errcode = 'P0001', message = 'OCCURRENCE_TRANSACTION_INVALID';
  end if;
  return null;
end;
$$;

create constraint trigger commitment_occurrences_transaction_check
  after insert or update of transaction_id on public.commitment_occurrences
  deferrable initially deferred
  for each row execute function private.check_occurrence_transaction();

-- Transação que sai de cena (arquivada ou cancelada pelo banco): a ocorrência volta a prevista.
create function private.reopen_occurrences_of_removed_transaction()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (new.archived_at is not null and old.archived_at is null)
     or (new.bank_status = 'canceled' and old.bank_status <> 'canceled') then
    update public.commitment_occurrences o
       set status = 'expected', transaction_id = null,
           updated_at = new.updated_at, updated_by = new.updated_by
     where o.transaction_id = new.id;
  end if;
  return null;
end;
$$;

create trigger transactions_reopen_occurrences
  after update of archived_at, bank_status on public.transactions
  for each row execute function private.reopen_occurrences_of_removed_transaction();

-- Gera as ocorrências que faltam (G18) e atualiza o previsto das ainda abertas cuja versão
-- mudou. `p_audit.by` null (job diário): fica em nome de quem alterou o compromisso por último.
create function public.ensure_commitment_occurrences(
  p_from_month date,
  p_to_month date,
  p_audit jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_at constant timestamptz := (p_audit ->> 'at')::timestamptz;
  v_by constant uuid := (p_audit ->> 'by')::uuid;
  v_created integer;
begin
  drop table if exists pg_temp.planned;
  create temporary table planned on commit drop as
  select c.id as commitment_id,
         m.month::date as reference_month,
         make_date(
           extract(year from m.month)::integer,
           extract(month from m.month)::integer,
           least(c.due_day, extract(day from (m.month + interval '1 month - 1 day'))::integer)
         ) as due_date,
         case when c.amount_type = 'monthly_input' then null else (
           select a.amount_cents
             from public.commitment_amounts a
            where a.commitment_id = c.id and a.valid_from <= m.month
            order by a.valid_from desc
            limit 1
         ) end as amount_cents,
         coalesce(v_by, c.updated_by) as actor
    from public.commitments c
   cross join generate_series(
     greatest(date_trunc('month', p_from_month), c.start_month),
     date_trunc('month', p_to_month),
     interval '1 month'
   ) as m(month)
   where c.archived_at is null;

  insert into public.commitment_occurrences (
    id, commitment_id, reference_month, due_date, expected_amount_cents,
    created_at, created_by, updated_at, updated_by
  )
  select gen_random_uuid(), p.commitment_id, p.reference_month, p.due_date, p.amount_cents,
         v_at, p.actor, v_at, p.actor
    from pg_temp.planned p
  on conflict (commitment_id, reference_month) do nothing;
  get diagnostics v_created = row_count;

  update public.commitment_occurrences o
     set expected_amount_cents = case when o.is_amount_manual then o.expected_amount_cents else p.amount_cents end,
         due_date = p.due_date,
         updated_at = v_at, updated_by = p.actor
    from pg_temp.planned p
   where o.commitment_id = p.commitment_id
     and o.reference_month = p.reference_month
     and o.status = 'expected'
     and (o.due_date is distinct from p.due_date
          or (not o.is_amount_manual and o.expected_amount_cents is distinct from p.amount_cents));

  return v_created;
end;
$$;

revoke execute on function public.ensure_commitment_occurrences(date, date, jsonb) from public, anon, authenticated;
grant execute on function public.ensure_commitment_occurrences(date, date, jsonb) to service_role;
