-- Resposta de renovação perdida: token trocado há poucos segundos, com o substituto nunca usado.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000130a01', 'Ana', 'ana-130@example.com', 'x', now(), now());

create function pg_temp.issue(p_id uuid, p_rotate uuid, p_at timestamptz) returns text language sql as $f$
  select public.issue_refresh_token(p_id, '019a0000-0000-7000-8000-000000130a01', p_id::text,
                                    now() + interval '30 days', p_at, p_rotate, null, 60)
$f$;
grant execute on function pg_temp.issue(uuid, uuid, timestamptz) to service_role;

set local role service_role;

select pg_temp.issue('019a0000-0000-7000-8000-000000130b01', null, now());
select pg_temp.issue('019a0000-0000-7000-8000-000000130b02', '019a0000-0000-7000-8000-000000130b01', now());

select is(pg_temp.issue('019a0000-0000-7000-8000-000000130b03', '019a0000-0000-7000-8000-000000130b01',
                        now() + interval '10 seconds'),
          'issued', 'token antigo logo depois da troca, substituto sem uso: nova sessão');
select is((select revoked_at is not null from public.refresh_tokens
            where id = '019a0000-0000-7000-8000-000000130b02'), true, 'o substituto perdido é revogado');
select is((select count(*)::int from public.refresh_tokens
            where user_id = '019a0000-0000-7000-8000-000000130a01' and revoked_at is null), 1,
          'só uma sessão ativa');

-- O substituto 130b03 é usado; apresentar 130b01 de novo é reuso.
select pg_temp.issue('019a0000-0000-7000-8000-000000130b04', '019a0000-0000-7000-8000-000000130b03',
                     now() + interval '20 seconds');
select is(pg_temp.issue('019a0000-0000-7000-8000-000000130b05', '019a0000-0000-7000-8000-000000130b02',
                        now() + interval '25 seconds'),
          'reused', 'substituto já usado: reuso, mesmo na janela');

-- Fora da janela: reuso.
select is(pg_temp.issue('019a0000-0000-7000-8000-000000130b06', '019a0000-0000-7000-8000-000000130b03',
                        now() + interval '5 minutes'),
          'reused', 'fora da janela de 60 s: reuso');

select is(public.issue_refresh_token('019a0000-0000-7000-8000-000000130b07',
            '019a0000-0000-7000-8000-000000130a01', 'x7', now() + interval '1 day',
            now() + interval '21 seconds', '019a0000-0000-7000-8000-000000130b03'),
          'reused', 'sem janela informada (padrão 0): reuso');

select * from finish();
rollback;
