-- Navegação travada e logout depois de um tempo parado: a renovação rodava o refresh token no
-- servidor, mas a resposta (com o cookie novo) às vezes não chegava ao navegador (conexão velha
-- depois de ocioso). O navegador ficava com o cookie antigo e, na próxima tentativa, o servidor
-- tratava como reuso e encerrava todas as sessões (visto em produção em 03/12).
-- Agora cada token guarda o substituto (`replaced_by`), e apresentar de novo um token trocado há
-- poucos segundos, cujo substituto nunca foi usado, troca o substituto em vez de encerrar tudo.
-- Fora dessa janela (ou com o substituto já usado), continua sendo reuso.

alter table public.refresh_tokens
  add column replaced_by uuid references public.refresh_tokens (id) deferrable initially deferred;

comment on column public.refresh_tokens.replaced_by is
  'Token que substituiu este na renovação. Usado para tolerar a resposta de renovação perdida.';

drop function public.issue_refresh_token(uuid, uuid, text, timestamptz, timestamptz, uuid, text);

create or replace function public.issue_refresh_token(
  p_id                       uuid,
  p_user_id                  uuid,
  p_hashed_token             text,
  p_expires_at               timestamptz,
  p_now                      timestamptz,
  p_rotate_from              uuid default null,
  p_expected_hashed_password text default null,
  p_reuse_grace_seconds      integer default 0
)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_hashed_password text;
  v_archived_at     timestamptz;
  v_revoked_at      timestamptz;
  v_replaced_by     uuid;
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
       set revoked_at = p_now, replaced_by = p_id, updated_at = p_now, updated_by = p_user_id
     where id = p_rotate_from and user_id = p_user_id and revoked_at is null;
    if not found then
      -- Já trocado. Se a troca foi há poucos segundos e o substituto nunca foi usado, a resposta
      -- da troca não chegou ao navegador (que ficou com o cookie antigo): troca o substituto.
      -- Fora disso, é reuso (sinal de roubo).
      select t.revoked_at, t.replaced_by into v_revoked_at, v_replaced_by
        from public.refresh_tokens t
       where t.id = p_rotate_from and t.user_id = p_user_id;
      if v_replaced_by is null
         or v_revoked_at <= p_now - make_interval(secs => p_reuse_grace_seconds) then
        return 'reused';
      end if;
      update public.refresh_tokens
         set revoked_at = p_now, replaced_by = p_id, updated_at = p_now, updated_by = p_user_id
       where id = v_replaced_by and user_id = p_user_id and revoked_at is null
         and expires_at > p_now and replaced_by is null;
      if not found then
        return 'reused';
      end if;
    end if;
  end if;

  insert into public.refresh_tokens
    (id, user_id, hashed_token, expires_at, created_at, created_by, updated_at, updated_by)
  values (p_id, p_user_id, p_hashed_token, p_expires_at, p_now, p_user_id, p_now, p_user_id);
  return 'issued';
end;
$$;

revoke execute on function public.issue_refresh_token(uuid, uuid, text, timestamptz, timestamptz, uuid, text, integer) from public, anon, authenticated;
grant execute on function public.issue_refresh_token(uuid, uuid, text, timestamptz, timestamptz, uuid, text, integer) to service_role;
