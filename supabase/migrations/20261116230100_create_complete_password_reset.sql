-- Conclui a redefinição de senha numa única transação: troca a senha, marca o token como usado
-- e revoga todas as sessões. A regra (token válido, senha forte) fica no back-end.

create function public.complete_password_reset(
  p_user_id         uuid,
  p_token_id        uuid,
  p_hashed_password text,
  p_now             timestamptz
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.password_reset_tokens
     set used_at = p_now, updated_at = p_now, updated_by = p_user_id
   where id = p_token_id and user_id = p_user_id and used_at is null and expires_at > p_now;

  if not found then
    raise exception using errcode = 'P0001', message = 'INVALID_PASSWORD_RESET_TOKEN';
  end if;

  update public.users
     set hashed_password = p_hashed_password, updated_at = p_now, updated_by = p_user_id
   where id = p_user_id and archived_at is null;

  if not found then
    raise exception using errcode = 'P0001', message = 'INVALID_PASSWORD_RESET_TOKEN';
  end if;

  update public.refresh_tokens
     set revoked_at = p_now, updated_at = p_now, updated_by = p_user_id
   where user_id = p_user_id and revoked_at is null;
end;
$$;

revoke execute on function public.complete_password_reset(uuid, uuid, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.complete_password_reset(uuid, uuid, text, timestamptz)
  to service_role;
