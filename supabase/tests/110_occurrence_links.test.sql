-- Contas da casa: sugestões de vínculo (item na subcategoria, até 10 dias do vencimento),
-- sugestão ignorada e a média do estimado.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000110a01', 'Ana', 'ana-110@example.com', 'x', now(), now()),
  ('019a0000-0000-7000-8000-000000110a02', 'Bia', 'bia-110@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000110d01', '019a0000-0000-7000-8000-000000110a01',
        '019ab000-0000-7000-8000-000000000001', 'checking', 'Conta Ana 110', '2028-01-01',
        now(), '019a0000-0000-7000-8000-000000110a01', now(), '019a0000-0000-7000-8000-000000110a01');

create function pg_temp.sub(p_name text) returns uuid language sql as $f$
  select id from public.subcategories where name = p_name limit 1
$f$;

create function pg_temp.manual(p_id uuid, p_date date, p_amount bigint, p_sub text) returns void
language plpgsql as $f$
begin
  perform public.create_transaction_with_items(
    jsonb_build_object(
      'id', p_id, 'account_id', '019a0000-0000-7000-8000-000000110d01', 'transaction_date', p_date,
      'reference_month', date_trunc('month', p_date)::date, 'amount_cents', -p_amount, 'type', 'expense',
      'original_description', 'Manual', 'description', 'Manual',
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000110a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000110a01'),
    jsonb_build_array(jsonb_build_object(
      'id', gen_random_uuid(), 'transaction_id', p_id, 'subcategory_id', pg_temp.sub(p_sub),
      'amount_cents', p_amount,
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000110a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000110a01')));
  set constraints all immediate;
  set constraints all deferred;
end;
$f$;

create function pg_temp.occurrence(p_commitment uuid, p_month date) returns uuid language sql as $f$
  select id from public.commitment_occurrences where commitment_id = p_commitment and reference_month = p_month
$f$;

create function pg_temp.suggested(p_viewer uuid, p_occurrence uuid) returns setof uuid
language sql as $f$
  select transaction_id from public.find_occurrence_suggestions(p_viewer) where occurrence_id = p_occurrence
$f$;

grant execute on function pg_temp.sub(text) to service_role;
grant execute on function pg_temp.manual(uuid, date, bigint, text) to service_role;
grant execute on function pg_temp.occurrence(uuid, date) to service_role;
grant execute on function pg_temp.suggested(uuid, uuid) to service_role;

set local role service_role;

-- Luz estimada (R$ 200) e internet fixa (R$ 100), a partir de jan/2028.
insert into public.commitments
  (id, name, kind, subcategory_id, due_day, amount_type, start_month,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000110b01', 'Luz 110', 'expense', pg_temp.sub('Luz'), 20, 'estimated',
   '2028-01-01', now(), '019a0000-0000-7000-8000-000000110a01', now(), '019a0000-0000-7000-8000-000000110a01'),
  ('019a0000-0000-7000-8000-000000110b02', 'Internet 110', 'expense', pg_temp.sub('Internet'), 15, 'fixed',
   '2028-01-01', now(), '019a0000-0000-7000-8000-000000110a01', now(), '019a0000-0000-7000-8000-000000110a01');
insert into public.commitment_amounts
  (id, commitment_id, amount_cents, valid_from, created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000110f01', '019a0000-0000-7000-8000-000000110b01', 20000, '2028-01-01',
   now(), '019a0000-0000-7000-8000-000000110a01', now(), '019a0000-0000-7000-8000-000000110a01'),
  ('019a0000-0000-7000-8000-000000110f02', '019a0000-0000-7000-8000-000000110b02', 10000, '2028-01-01',
   now(), '019a0000-0000-7000-8000-000000110a01', now(), '019a0000-0000-7000-8000-000000110a01');
select public.ensure_commitment_occurrences('2028-01-01', '2028-02-01', jsonb_build_object('at', now(), 'by', null));

-- Janeiro: Luz (vence dia 20) no dia 18; internet (vence dia 15) no dia 14 e no dia 30 (fora dos
-- 10 dias).
select pg_temp.manual('019a0000-0000-7000-8000-000000110e01', '2028-01-18', 19000, 'Luz');
select pg_temp.manual('019a0000-0000-7000-8000-000000110e02', '2028-01-14', 10400, 'Internet');
select pg_temp.manual('019a0000-0000-7000-8000-000000110e04', '2028-01-30', 10000, 'Internet');

select set_eq(
  $$ select pg_temp.suggested('019a0000-0000-7000-8000-000000110a01',
       pg_temp.occurrence('019a0000-0000-7000-8000-000000110b01', '2028-01-01')) $$,
  $$ values ('019a0000-0000-7000-8000-000000110e01'::uuid) $$,
  'sugere o lançamento com item na subcategoria do compromisso'
);

select set_eq(
  $$ select pg_temp.suggested('019a0000-0000-7000-8000-000000110a01',
       pg_temp.occurrence('019a0000-0000-7000-8000-000000110b02', '2028-01-01')) $$,
  $$ values ('019a0000-0000-7000-8000-000000110e02'::uuid) $$,
  'só até 10 dias do vencimento'
);

select set_eq(
  $$ select pg_temp.suggested('019a0000-0000-7000-8000-000000110a02',
       pg_temp.occurrence('019a0000-0000-7000-8000-000000110b02', '2028-01-01')) $$,
  $$ values ('019a0000-0000-7000-8000-000000110e02'::uuid) $$,
  'sem caixa de entrada: a Bia também vê a sugestão do lançamento da Ana'
);

insert into public.occurrence_dismissals
  (id, user_id, occurrence_id, transaction_id, dismissed_at, created_at, created_by, updated_at, updated_by)
values (gen_random_uuid(), '019a0000-0000-7000-8000-000000110a01',
        pg_temp.occurrence('019a0000-0000-7000-8000-000000110b02', '2028-01-01'),
        '019a0000-0000-7000-8000-000000110e02', now(),
        now(), '019a0000-0000-7000-8000-000000110a01', now(), '019a0000-0000-7000-8000-000000110a01');

select is_empty(
  $$ select pg_temp.suggested('019a0000-0000-7000-8000-000000110a01',
       pg_temp.occurrence('019a0000-0000-7000-8000-000000110b02', '2028-01-01')) $$,
  'a sugestão ignorada não volta para quem ignorou'
);

-- A Luz de janeiro foi paga com o lançamento manual.
update public.commitment_occurrences
   set status = 'settled', transaction_id = '019a0000-0000-7000-8000-000000110e01'
 where id = pg_temp.occurrence('019a0000-0000-7000-8000-000000110b01', '2028-01-01');

-- Estimado: fevereiro (ainda previsto) passa a ser a média das pagas antes dele (só janeiro: 190).
select public.ensure_commitment_occurrences('2028-01-01', '2028-03-01', jsonb_build_object('at', now(), 'by', null));
select is(
  (select expected_amount_cents from public.commitment_occurrences
    where id = pg_temp.occurrence('019a0000-0000-7000-8000-000000110b01', '2028-02-01')),
  19000::bigint,
  'estimado = média das últimas pagas antes do mês'
);
select is(
  (select expected_amount_cents from public.commitment_occurrences
    where id = pg_temp.occurrence('019a0000-0000-7000-8000-000000110b02', '2028-03-01')),
  10000::bigint,
  'fixo continua no valor da versão'
);

select * from finish();
rollback;
