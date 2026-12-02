-- Dados SOMENTE do ambiente local (aplicados por `supabase start` e `npm run db:reset`).
-- Nunca vão para produção: o `supabase db push` do deploy não roda o seed.
--
-- Dois usuários para logar no app local:
--   davi@example.com / senha-local-123
--   josy@example.com / senha-local-123
--
-- O hash segue o BcryptPepperPasswordHasher do back-end: bcrypt(base64(HMAC-SHA256(pepper, senha))).
-- O pepper abaixo é o de DESENVOLVIMENTO, o mesmo do backend/.env.example. Ele e a senha são públicos
-- de propósito; produção usa outro pepper, guardado só nas variáveis de ambiente.
-- Se o seu backend/.env tiver outro PASSWORD_PEPPER, o login com estes usuários falha.

with seed (id, name, email) as (
  values
    ('019a0000-0000-7000-8000-00000000d001'::uuid, 'Davi (local)', 'davi@example.com'),
    ('019a0000-0000-7000-8000-00000000d002'::uuid, 'Josy (local)', 'josy@example.com')
),
secret (pepper, password) as (
  values ('pepper-de-desenvolvimento-local-nao-usar-em-producao', 'senha-local-123')
)
insert into public.users (id, name, email, hashed_password, created_at, updated_at)
select
  seed.id,
  seed.name,
  seed.email,
  extensions.crypt(
    encode(extensions.hmac(secret.password, secret.pepper, 'sha256'), 'base64'),
    extensions.gen_salt('bf', 4)
  ),
  now(),
  now()
from seed cross join secret
on conflict (id) do nothing;
