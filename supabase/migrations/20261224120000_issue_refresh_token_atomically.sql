-- Auditoria de segurança (run-1): uma sessão emitida durante a redefinição de senha sobrevivia a
-- ela. A renovação revogava o token apresentado e gravava o novo em passos separados, e o login
-- conferia a senha antes de gravar a sessão; se `complete_password_reset` rodasse no meio, o novo
-- token nascia depois do "revogar todos" e ficava ativo.
-- Agora a sessão nova é gravada aqui, numa transação que trava a linha do usuário, a mesma que
-- `complete_password_reset` atualiza antes de revogar as sessões: as duas operações nunca se
-- intercalam. Devolve 'issued', 'reused' (o token a trocar já estava revogado: o back-end trata
-- como roubo) ou 'invalid' (usuário arquivado ou senha trocada desde a conferência).

create function public.issue_refresh_token(
  p_id                       uuid,
  p_user_id                  uuid,
  p_hashed_token             text,
  p_expires_at               timestamptz,
  p_now                      timestamptz,
  p_rotate_from              uuid default null,
  p_expected_hashed_password text default null
)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_hashed_password text;
  v_archived_at     timestamptz;
begin
  select u.hashed_password, u.archived_at into v_hashed_password, v_archived_at
    from public.users u where u.id = p_user_id
     for update;

  if not found or v_archived_at is not null
     or (p_expected_hashed_password is not null
         and v_hashed_password is distinct from p_expected_hashed_password) then
    if p_rotate_from is not null then
      update public.refresh_tokens
         set revoked_at = p_now, updated_at = p_now, updated_by = p_user_id
       where id = p_rotate_from and user_id = p_user_id and revoked_at is null;
    end if;
    return 'invalid';
  end if;

  if p_rotate_from is not null then
    update public.refresh_tokens
       set revoked_at = p_now, updated_at = p_now, updated_by = p_user_id
     where id = p_rotate_from and user_id = p_user_id and revoked_at is null;
    if not found then
      return 'reused';
    end if;
  end if;

  insert into public.refresh_tokens
    (id, user_id, hashed_token, expires_at, created_at, created_by, updated_at, updated_by)
  values (p_id, p_user_id, p_hashed_token, p_expires_at, p_now, p_user_id, p_now, p_user_id);
  return 'issued';
end;
$$;

revoke execute on function public.issue_refresh_token(uuid, uuid, text, timestamptz, timestamptz, uuid, text) from public, anon, authenticated;
grant execute on function public.issue_refresh_token(uuid, uuid, text, timestamptz, timestamptz, uuid, text) to service_role;
