-- Fase 3, PR 6: avisos (UC-38; 04-banco-de-dados.md, seção 17). Gerados pelo job diário,
-- mostrados na central do app e mandados num e-mail-resumo por pessoa.

create type public.notification_type as enum (
  'commitment_due_soon',
  'commitment_overdue',
  'commitment_input_needed',
  'card_bill_due_soon',
  'review_pending'
);

-- Registro de sistema (como sync_runs): sem colunas de auditoria e fora do audit_logs.
-- Único por (user_id, type, reference_key): o job pode rodar de novo sem repetir.
create table public.notifications (
  id             uuid                     primary key,
  user_id        uuid                     not null references public.users (id),
  type           public.notification_type not null,
  reference_key  text                     not null check (char_length(reference_key) between 1 and 120),
  title          text                     not null check (char_length(title) between 1 and 200),
  body           text                     not null check (char_length(body) <= 500),
  link           text                     not null check (char_length(link) between 1 and 200),
  created_at     timestamptz              not null,
  read_at        timestamptz,
  resolved_at    timestamptz,
  emailed_at     timestamptz,

  constraint notifications_reference_key unique (user_id, type, reference_key)
);

comment on table public.notifications is
  'Avisos do job diário (UC-38). Nunca citam conteúdo privado (G20). resolved_at: o assunto se resolveu (conta paga etc.).';

create index notifications_user_open_idx on public.notifications (user_id, created_at desc);

-- Preferência de e-mail por tipo. Sem linha = padrão do tipo (UC-38).
create table public.notification_preferences (
  id          uuid                     primary key,
  user_id     uuid                     not null references public.users (id),
  type        public.notification_type not null,
  email       boolean                  not null,
  created_at  timestamptz              not null,
  created_by  uuid                     not null references public.users (id),
  updated_at  timestamptz              not null,
  updated_by  uuid                     not null references public.users (id),

  constraint notification_preferences_key unique (user_id, type)
);

comment on table public.notification_preferences is 'Receber ou não cada tipo de aviso por e-mail (UC-38). A central mostra sempre.';

create index notification_preferences_created_by_idx on public.notification_preferences (created_by);
create index notification_preferences_updated_by_idx on public.notification_preferences (updated_by);

alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
revoke all on table public.notifications, public.notification_preferences from public, anon, authenticated;
grant select, insert, update on table public.notifications, public.notification_preferences to service_role;

select private.enable_auditing('public.notification_preferences');
