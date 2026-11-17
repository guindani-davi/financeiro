-- Tentativas de login: base da limitação de tentativas e registro de logins (sucesso e falha).
-- Tabela de sistema: sem colunas de auditoria (a tentativa pode ser de um e-mail que não existe).

create table public.login_attempts (
  id            uuid        primary key,
  email         text        not null check (char_length(email) <= 254),
  ip            inet        not null,
  succeeded     boolean     not null,
  user_id       uuid        references public.users (id),
  attempted_at  timestamptz not null
);

comment on table public.login_attempts is
  'Cada tentativa de login. Usada para bloquear força bruta e como histórico de acessos.';

create index login_attempts_email_attempted_at_idx on public.login_attempts (email, attempted_at desc);
create index login_attempts_ip_attempted_at_idx on public.login_attempts (ip, attempted_at desc);
create index login_attempts_user_id_idx on public.login_attempts (user_id);

alter table public.login_attempts enable row level security;
revoke all on table public.login_attempts from public, anon, authenticated;
grant select, insert on table public.login_attempts to service_role;
