-- Avisos: um por (pessoa, tipo, referência), para o job diário poder rodar de novo.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000113a01', 'Ana', 'ana-113@example.com', 'x', now(), now());

set local role service_role;

select lives_ok(
  $$ insert into public.notifications (id, user_id, type, reference_key, title, body, link, created_at)
     values (gen_random_uuid(), '019a0000-0000-7000-8000-000000113a01', 'commitment_due_soon',
             'occ-1', 'Luz vence em 3 dias', 'R$ 200,00', '/planning/commitments', now()) $$,
  'grava o aviso'
);

insert into public.notifications (id, user_id, type, reference_key, title, body, link, created_at)
values (gen_random_uuid(), '019a0000-0000-7000-8000-000000113a01', 'commitment_due_soon',
        'occ-1', 'Luz vence em 3 dias', 'R$ 200,00', '/planning/commitments', now())
on conflict (user_id, type, reference_key) do nothing;

select is(
  (select count(*)::int from public.notifications
    where user_id = '019a0000-0000-7000-8000-000000113a01' and type = 'commitment_due_soon'),
  1,
  'o mesmo aviso não é gerado duas vezes'
);

select lives_ok(
  $$ insert into public.notifications (id, user_id, type, reference_key, title, body, link, created_at)
     values (gen_random_uuid(), '019a0000-0000-7000-8000-000000113a01', 'commitment_overdue',
             'occ-1', 'Luz atrasada', 'R$ 200,00', '/planning/commitments', now()) $$,
  'outro tipo para a mesma referência é outro aviso'
);

select * from finish();
rollback;
