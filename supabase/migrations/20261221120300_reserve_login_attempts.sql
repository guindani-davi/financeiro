-- Auditoria de segurança (run-1): o limite de tentativas de login contava as falhas antes de
-- comparar a senha e só gravava a falha depois, então requisições simultâneas passavam todas.
-- Agora a tentativa é reservada antes da comparação, de forma atômica (trava por e-mail e por
-- IP), e conta como falha enquanto estiver em andamento (`succeeded` nulo). Limites, janela e
-- regra do e-mail (falhas desde o último sucesso) são os mesmos de antes.

alter table public.login_attempts alter column succeeded drop not null;

comment on column public.login_attempts.succeeded is
  'Resultado da tentativa. Nulo enquanto a senha está sendo conferida; conta como falha.';

grant update (succeeded, user_id) on table public.login_attempts to service_role;

-- Reserva a tentativa se o e-mail e o IP estiverem abaixo do limite. Devolve false sem gravar
-- nada quando bloqueia (como antes).
create function public.reserve_login_attempt(
  p_id uuid,
  p_email text,
  p_ip inet,
  p_at timestamptz,
  p_since timestamptz,
  p_max_email_failures integer,
  p_max_ip_failures integer
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_from timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended('login_attempts:email:' || p_email, 0));
  perform pg_advisory_xact_lock(hashtextextended('login_attempts:ip:' || host(p_ip), 0));

  select greatest(p_since, max(a.attempted_at)) into v_from
    from public.login_attempts a
   where a.email = p_email and a.succeeded;
  v_from := coalesce(v_from, p_since);

  if (select count(*) from public.login_attempts a
       where a.email = p_email and a.succeeded is not true and a.attempted_at > v_from)
       >= p_max_email_failures
     or (select count(*) from public.login_attempts a
          where a.ip = p_ip and a.succeeded is not true and a.attempted_at > p_since)
       >= p_max_ip_failures then
    return false;
  end if;

  insert into public.login_attempts (id, email, ip, succeeded, user_id, attempted_at)
  values (p_id, p_email, p_ip, null, null, p_at);
  return true;
end;
$$;

-- Grava o resultado de uma tentativa reservada.
-- `p_user_id` é nulo quando o e-mail não existe.
create function public.complete_login_attempt(p_id uuid, p_succeeded boolean, p_user_id uuid default null)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.login_attempts
     set succeeded = p_succeeded, user_id = p_user_id
   where id = p_id and succeeded is null;
$$;

revoke execute on function public.reserve_login_attempt(uuid, text, inet, timestamptz, timestamptz, integer, integer) from public, anon, authenticated;
grant execute on function public.reserve_login_attempt(uuid, text, inet, timestamptz, timestamptz, integer, integer) to service_role;
revoke execute on function public.complete_login_attempt(uuid, boolean, uuid) from public, anon, authenticated;
grant execute on function public.complete_login_attempt(uuid, boolean, uuid) to service_role;
