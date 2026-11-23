-- Fase 1, PR 3: categorias e subcategorias (docs/arquitetura/04-banco-de-dados.md, seção 14).

create type public.category_kind as enum ('expense', 'income');

create table public.categories (
  id           uuid        primary key,
  kind         public.category_kind not null,
  name         text        not null check (char_length(btrim(name)) between 1 and 40),
  sort_order   integer     not null default 0,
  archived_at  timestamptz,
  created_at   timestamptz not null,
  created_by   uuid        references public.users (id),  -- null só na carga inicial (14.6)
  updated_at   timestamptz not null,
  updated_by   uuid        references public.users (id)
);

comment on table public.categories is 'Primeiro nível das árvores de despesas e de receitas.';
comment on column public.categories.kind is 'Não muda depois de criada (trigger categories_kind_immutable).';

create unique index categories_kind_name_key
  on public.categories (kind, lower(name)) where archived_at is null;
create index categories_created_by_idx on public.categories (created_by);
create index categories_updated_by_idx on public.categories (updated_by);

alter table public.categories enable row level security;
revoke all on table public.categories from public, anon, authenticated;
grant select, insert, update on table public.categories to service_role;

select private.enable_auditing('public.categories');

create table public.subcategories (
  id            uuid        primary key,
  category_id   uuid        not null references public.categories (id),
  name          text        not null check (char_length(btrim(name)) between 1 and 40),
  is_private    boolean     not null default false,
  is_essential  boolean     not null default false,
  sort_order    integer     not null default 0,
  archived_at   timestamptz,
  created_at    timestamptz not null,
  created_by    uuid        references public.users (id),  -- null só na carga inicial (14.6)
  updated_at    timestamptz not null,
  updated_by    uuid        references public.users (id)
);

comment on table public.subcategories is
  'Segundo nível: é o que classifica os itens das transações. Ativa = sem archived_at e com a categoria ativa.';
comment on column public.subcategories.is_private is 'Mesada: o outro usuário só vê o total do mês (P2).';
comment on column public.subcategories.is_essential is 'Entra no orçamento do modo Emergência (fase 3).';
comment on column public.subcategories.category_id is 'Não muda depois de criada (trigger subcategories_category_immutable).';

create unique index subcategories_category_id_name_key
  on public.subcategories (category_id, lower(name)) where archived_at is null;
create index subcategories_category_id_idx on public.subcategories (category_id);
create index subcategories_created_by_idx on public.subcategories (created_by);
create index subcategories_updated_by_idx on public.subcategories (updated_by);

alter table public.subcategories enable row level security;
revoke all on table public.subcategories from public, anon, authenticated;
grant select, insert, update on table public.subcategories to service_role;

select private.enable_auditing('public.subcategories');

-- O tipo da categoria e a categoria da subcategoria não mudam (UC-11): mudariam o sentido
-- dos lançamentos antigos. "Mover" é criar outra e reclassificar os itens.
create function private.prevent_category_kind_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind <> old.kind then
    raise exception using errcode = 'P0001', message = 'CATEGORY_KIND_IMMUTABLE';
  end if;
  return new;
end;
$$;

create trigger categories_kind_immutable
  before update of kind on public.categories
  for each row execute function private.prevent_category_kind_change();

create function private.prevent_subcategory_category_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.category_id <> old.category_id then
    raise exception using errcode = 'P0001', message = 'SUBCATEGORY_CATEGORY_IMMUTABLE';
  end if;
  return new;
end;
$$;

create trigger subcategories_category_immutable
  before update of category_id on public.subcategories
  for each row execute function private.prevent_subcategory_category_change();

-- Carga inicial (especificação, 5.2). A ordem da lista vira o sort_order.
do $$
declare
  tree jsonb := $json$
  [
    {"kind": "expense", "name": "Moradia", "subs": ["Parcela do apartamento", "Luz", "Água", "Internet", "Gás", "Condomínio"]},
    {"kind": "expense", "name": "Limpeza", "subs": ["Limpeza"]},
    {"kind": "expense", "name": "Alimentação", "subs": ["Mercado", "Restaurante", "Delivery"]},
    {"kind": "expense", "name": "Transporte", "subs": ["Gasolina", "Seguro do carro"]},
    {"kind": "expense", "name": "Pet Shop", "subs": ["Ração", "Areia", "Remédios", "Petiscos", "Plano de saúde"]},
    {"kind": "expense", "name": "Exercício físico", "subs": ["Pés", "Jazz"]},
    {"kind": "expense", "name": "Saúde", "subs": ["Médico", "Remédios", "Exames", "Higiene e beleza", "Barbearia"]},
    {"kind": "expense", "name": "Mesada", "private": true, "subs": ["Mesada básica", "Mesada extra"]},
    {"kind": "expense", "name": "Outras", "subs": ["Celular", "Streaming"]},
    {"kind": "income", "name": "Salário", "subs": ["Salário Davi", "Salário Josy"]},
    {"kind": "income", "name": "Serviços", "subs": ["Aulas particulares", "Manutenção de computadores"]},
    {"kind": "income", "name": "Vendas", "subs": ["Venda de VA (pai)"]},
    {"kind": "income", "name": "Benefícios", "subs": ["Caju"]},
    {"kind": "income", "name": "Outras receitas", "subs": ["Cashback", "Rendimentos", "Outros"]}
  ]
  $json$;
  category jsonb;
  category_position integer;
  sub text;
  sub_position integer;
  new_category_id uuid;
begin
  for category, category_position in
    select value, ordinality::integer from jsonb_array_elements(tree) with ordinality
  loop
    new_category_id := gen_random_uuid();
    insert into public.categories (id, kind, name, sort_order, created_at, updated_at)
    values (new_category_id, (category ->> 'kind')::public.category_kind, category ->> 'name',
            category_position, now(), now());

    for sub, sub_position in
      select value, ordinality::integer from jsonb_array_elements_text(category -> 'subs') with ordinality
    loop
      insert into public.subcategories
        (id, category_id, name, is_private, sort_order, created_at, updated_at)
      values (gen_random_uuid(), new_category_id, sub,
              coalesce((category ->> 'private')::boolean, false), sub_position, now(), now());
    end loop;
  end loop;
end;
$$;
