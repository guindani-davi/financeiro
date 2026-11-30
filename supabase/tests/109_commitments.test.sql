-- Compromissos e ocorrências: geração, vigência, subcategoria e transação ligada.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000109a01', 'Ana', 'ana-109@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000109d01', '019a0000-0000-7000-8000-000000109a01',
        '019ab000-0000-7000-8000-000000000001', 'checking', 'Conta Ana 109', '2026-01-01',
        now(), '019a0000-0000-7000-8000-000000109a01', now(), '019a0000-0000-7000-8000-000000109a01');

create function pg_temp.sub(p_name text) returns uuid language sql as $f$
  select id from public.subcategories where name = p_name limit 1
$f$;

-- Ligar/desligar com a checagem adiada forçada na hora (o teste nunca faz commit).
create function pg_temp.link(p_occurrence uuid, p_transaction uuid) returns void
language plpgsql as $f$
begin
  update public.commitment_occurrences
     set status = (case when p_transaction is null then 'expected' else 'settled' end)::public.occurrence_status,
         transaction_id = p_transaction
   where id = p_occurrence;
  set constraints all immediate;
  set constraints all deferred;
end;
$f$;
grant execute on function pg_temp.sub(text) to service_role;
grant execute on function pg_temp.link(uuid, uuid) to service_role;

-- Lançamento manual de um item.
create function pg_temp.tx(p_id uuid, p_type text, p_sub text, p_amount bigint) returns void
language plpgsql as $f$
begin
  perform public.create_transaction_with_items(
    jsonb_build_object(
      'id', p_id, 'account_id', '019a0000-0000-7000-8000-000000109d01',
      'transaction_date', '2027-01-30', 'reference_month', '2027-01-01',
      'amount_cents', case when p_type = 'expense' then -p_amount else p_amount end, 'type', p_type,
      'original_description', 'Teste', 'description', 'Teste',
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000109a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000109a01'),
    jsonb_build_array(jsonb_build_object(
      'id', gen_random_uuid(), 'transaction_id', p_id,
      'subcategory_id', (select s.id from public.subcategories s where s.name = p_sub limit 1),
      'amount_cents', p_amount,
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000109a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000109a01')));
  set constraints all immediate;
  set constraints all deferred;
end;
$f$;
grant execute on function pg_temp.tx(uuid, text, text, bigint) to service_role;

set local role service_role;

insert into public.commitments
  (id, name, kind, subcategory_id, due_day, amount_type, start_month,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000109b01', 'Luz 109', 'expense', pg_temp.sub('Luz'), 31, 'fixed',
   '2027-01-01', now(), '019a0000-0000-7000-8000-000000109a01', now(), '019a0000-0000-7000-8000-000000109a01'),
  ('019a0000-0000-7000-8000-000000109b02', 'Apartamento 109', 'expense', pg_temp.sub('Parcela do apartamento'),
   10, 'monthly_input', '2027-01-01', now(), '019a0000-0000-7000-8000-000000109a01', now(),
   '019a0000-0000-7000-8000-000000109a01');

insert into public.commitment_amounts
  (id, commitment_id, amount_cents, valid_from, created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000109f01', '019a0000-0000-7000-8000-000000109b01', 20000,
        '2027-01-01', now(), '019a0000-0000-7000-8000-000000109a01', now(), '019a0000-0000-7000-8000-000000109a01');

select public.ensure_commitment_occurrences('2027-01-01', '2027-03-01',
  jsonb_build_object('at', now(), 'by', null));

-- Contando só as deste teste (o banco local pode ter compromissos dos testes e2e).
select is(
  (select count(*)::int from public.commitment_occurrences
    where commitment_id in ('019a0000-0000-7000-8000-000000109b01', '019a0000-0000-7000-8000-000000109b02')),
  6,
  'gera uma ocorrência por compromisso e mês'
);

select is(
  public.ensure_commitment_occurrences('2027-01-01', '2027-03-01',
    jsonb_build_object('at', now(), 'by', null)),
  0,
  'rodar de novo não duplica (G18)'
);

select results_eq(
  $$ select due_date, expected_amount_cents from public.commitment_occurrences
      where commitment_id = '019a0000-0000-7000-8000-000000109b01' order by reference_month $$,
  $$ values ('2027-01-31'::date, 20000::bigint), ('2027-02-28'::date, 20000::bigint),
            ('2027-03-31'::date, 20000::bigint) $$,
  'dia 31 vira o último dia do mês; previsto da versão vigente'
);

select is(
  (select count(*)::int from public.commitment_occurrences
    where commitment_id = '019a0000-0000-7000-8000-000000109b02' and expected_amount_cents is null),
  3,
  'monthly_input nasce sem valor (a informar)'
);

-- Nova versão a partir de março; fevereiro foi digitado à mão.
update public.commitment_occurrences set expected_amount_cents = 21000, is_amount_manual = true
 where commitment_id = '019a0000-0000-7000-8000-000000109b01' and reference_month = '2027-02-01';
insert into public.commitment_amounts
  (id, commitment_id, amount_cents, valid_from, created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000109f02', '019a0000-0000-7000-8000-000000109b01', 25000,
        '2027-02-01', now(), '019a0000-0000-7000-8000-000000109a01', now(), '019a0000-0000-7000-8000-000000109a01');
select public.ensure_commitment_occurrences('2027-01-01', '2027-03-01', jsonb_build_object('at', now(), 'by', null));

select results_eq(
  $$ select expected_amount_cents from public.commitment_occurrences
      where commitment_id = '019a0000-0000-7000-8000-000000109b01' order by reference_month $$,
  $$ values (20000::bigint), (21000::bigint), (25000::bigint) $$,
  'versão nova muda as abertas a partir dela, menos a digitada à mão (G16)'
);

select throws_ok(
  $$ insert into public.commitments
       (id, name, kind, subcategory_id, due_day, amount_type, start_month,
        created_at, created_by, updated_at, updated_by)
     values ('019a0000-0000-7000-8000-000000109b03', 'Mesada 109', 'expense', pg_temp.sub('Mesada básica'),
             5, 'fixed', '2027-01-01', now(), '019a0000-0000-7000-8000-000000109a01', now(),
             '019a0000-0000-7000-8000-000000109a01') $$,
  'P0001', 'COMMITMENT_SUBCATEGORY_INVALID',
  'compromisso não aceita subcategoria privada'
);

select throws_ok(
  $$ update public.commitments set kind = 'income' where id = '019a0000-0000-7000-8000-000000109b01' $$,
  'P0001', 'COMMITMENT_SUBCATEGORY_INVALID',
  'nem subcategoria de outro tipo'
);

select pg_temp.tx('019a0000-0000-7000-8000-000000109e01', 'expense', 'Luz', 20000);
select pg_temp.tx('019a0000-0000-7000-8000-000000109e02', 'income', 'Salário Davi', 20000);

select throws_ok(
  $$ select pg_temp.link(
       (select id from public.commitment_occurrences
         where commitment_id = '019a0000-0000-7000-8000-000000109b01' and reference_month = '2027-01-01'),
       '019a0000-0000-7000-8000-000000109e02') $$,
  'P0001', 'OCCURRENCE_TRANSACTION_INVALID',
  'despesa não liga a uma entrada'
);

select lives_ok(
  $$ select pg_temp.link(
       (select id from public.commitment_occurrences
         where commitment_id = '019a0000-0000-7000-8000-000000109b01' and reference_month = '2027-01-01'),
       '019a0000-0000-7000-8000-000000109e01') $$,
  'liga a saída'
);

select throws_ok(
  $$ update public.commitment_occurrences set status = 'settled'
      where commitment_id = '019a0000-0000-7000-8000-000000109b01' and reference_month = '2027-02-01' $$,
  '23514', null,
  'paga precisa de transação'
);

-- Excluir (arquivar) o lançamento: a ocorrência volta a prevista.
update public.transactions set archived_at = now()
 where id = '019a0000-0000-7000-8000-000000109e01';

select results_eq(
  $$ select status::text, transaction_id from public.commitment_occurrences
      where commitment_id = '019a0000-0000-7000-8000-000000109b01' and reference_month = '2027-01-01' $$,
  $$ values ('expected', null::uuid) $$,
  'lançamento excluído reabre a ocorrência'
);

select * from finish();
rollback;
