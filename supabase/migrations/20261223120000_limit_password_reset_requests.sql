-- Auditoria de segurança (run-1): o início da redefinição de senha não tinha limite. Cada pedido
-- para um e-mail cadastrado manda um e-mail, e a cota do provedor é de 100 por dia: qualquer
-- pessoa que saiba um dos dois e-mails esgotava a cota (e invalidava o link em uso).
-- Agora o novo token só é criado abaixo do limite por usuário, de forma atômica (trava na linha
-- do usuário). Acima dele, nada muda no banco e o back-end responde igual, sem e-mail.

create function public.start_password_reset(
  p_id                uuid,
  p_user_id           uuid,
  p_hashed_token      text,
  p_expires_at        timestamptz,
  p_now               timestamptz,
  p_max_per_hour      integer,
  p_max_per_day       integer
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform 1 from public.users where id = p_user_id for update;

  if (select count(*) from public.password_reset_tokens t
       where t.user_id = p_user_id and t.created_at > p_now - interval '1 hour') >= p_max_per_hour
     or (select count(*) from public.password_reset_tokens t
          where t.user_id = p_user_id and t.created_at > p_now - interval '1 day') >= p_max_per_day then
    return false;
  end if;

  update public.password_reset_tokens
     set used_at = p_now, updated_at = p_now, updated_by = p_user_id
   where user_id = p_user_id and used_at is null;

  insert into public.password_reset_tokens
    (id, user_id, hashed_token, expires_at, created_at, created_by, updated_at, updated_by)
  values (p_id, p_user_id, p_hashed_token, p_expires_at, p_now, p_user_id, p_now, p_user_id);
  return true;
end;
$$;

revoke execute on function public.start_password_reset(uuid, uuid, text, timestamptz, timestamptz, integer, integer) from public, anon, authenticated;
grant execute on function public.start_password_reset(uuid, uuid, text, timestamptz, timestamptz, integer, integer) to service_role;
