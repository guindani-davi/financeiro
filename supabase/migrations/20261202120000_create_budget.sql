-- Fase 3, PR 4: orçamento por categoria, ajuste do mês e modo Emergência (UC-33 a UC-35;
-- 04-banco-de-dados.md, seção 17). O cálculo do mês (orçado, realizado, a pagar) fica no
-- back-end, a partir de get_month_totals e das ocorrências, com a privacidade do painel.

create type public.budget_mode as enum ('normal', 'emergency');

-- Linha do orçamento por vigência (G16). Valores nulos = sem orçamento a partir de valid_from.
create table public.budget_lines (
  id                      uuid        primary key,
  category_id             uuid        not null references public.categories (id),
  amount_cents            bigint      check (amount_cents >= 0),
  emergency_amount_cents  bigint      check (emergency_amount_cents >= 0),
  valid_from              date        not null check (extract(day from valid_from) = 1),
  created_at              timestamptz not null,
  created_by              uuid        not null references public.users (id),
  updated_at              timestamptz not null,
  updated_by              uuid        not null references public.users (id),

  constraint budget_lines_version_key unique (category_id, valid_from),
  constraint budget_lines_amounts_check check ((amount_cents is null) = (emergency_amount_cents is null))
);

comment on table public.budget_lines is
  'Orçamento por categoria de despesa, por vigência (UC-33). Valores nulos encerram a linha a partir de valid_from.';
comment on column public.budget_lines.emergency_amount_cents is 'Valor no modo Emergência (0 tira a categoria).';

create index budget_lines_created_by_idx on public.budget_lines (created_by);
create index budget_lines_updated_by_idx on public.budget_lines (updated_by);

-- Ajuste só de um mês: substitui os dois valores da linha naquele mês, sem criar versão.
create table public.budget_month_overrides (
  id                      uuid        primary key,
  reference_month         date        not null check (extract(day from reference_month) = 1),
  category_id             uuid        not null references public.categories (id),
  amount_cents            bigint      not null check (amount_cents >= 0),
  emergency_amount_cents  bigint      not null check (emergency_amount_cents >= 0),
  created_at              timestamptz not null,
  created_by              uuid        not null references public.users (id),
  updated_at              timestamptz not null,
  updated_by              uuid        not null references public.users (id),

  constraint budget_month_overrides_key unique (reference_month, category_id)
);

comment on table public.budget_month_overrides is 'Ajuste do orçamento de uma categoria num mês só (UC-33).';

create index budget_month_overrides_category_id_idx on public.budget_month_overrides (category_id);
create index budget_month_overrides_created_by_idx on public.budget_month_overrides (created_by);
create index budget_month_overrides_updated_by_idx on public.budget_month_overrides (updated_by);

-- Modo do mês (UC-34). Sem linha = normal. A troca fica no audit_logs.
create table public.budget_months (
  id               uuid               primary key,
  reference_month  date               not null unique check (extract(day from reference_month) = 1),
  mode             public.budget_mode not null default 'normal',
  created_at       timestamptz        not null,
  created_by       uuid               not null references public.users (id),
  updated_at       timestamptz        not null,
  updated_by       uuid               not null references public.users (id)
);

comment on table public.budget_months is 'Modo de cada mês (UC-34): normal ou emergency. Sem linha = normal.';

create index budget_months_created_by_idx on public.budget_months (created_by);
create index budget_months_updated_by_idx on public.budget_months (updated_by);

alter table public.budget_lines enable row level security;
alter table public.budget_month_overrides enable row level security;
alter table public.budget_months enable row level security;
revoke all on table public.budget_lines, public.budget_month_overrides, public.budget_months
  from public, anon, authenticated;
grant select, insert, update on table public.budget_lines, public.budget_months to service_role;
-- O ajuste do mês pode ser desfeito (volta a valer a linha); o log guarda o que havia.
grant select, insert, update, delete on table public.budget_month_overrides to service_role;

select private.enable_auditing('public.budget_lines');
select private.enable_auditing('public.budget_month_overrides');
select private.enable_auditing('public.budget_months');

-- Só categoria de despesa, e não a da mesada (o orçado dela vem das mesadas, UC-36).
create function private.check_budget_category()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (select 1 from public.categories c where c.id = new.category_id and c.kind = 'expense')
     or exists (
       select 1 from public.subcategories s where s.category_id = new.category_id and s.is_private
     ) then
    raise exception using errcode = 'P0001', message = 'BUDGET_CATEGORY_INVALID';
  end if;
  return new;
end;
$$;

create trigger budget_lines_category_check
  before insert or update of category_id on public.budget_lines
  for each row execute function private.check_budget_category();

create trigger budget_month_overrides_category_check
  before insert or update of category_id on public.budget_month_overrides
  for each row execute function private.check_budget_category();
