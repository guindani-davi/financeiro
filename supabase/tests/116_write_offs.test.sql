-- Baixas: recebido + baixado até o esperado; baixa como despesa no mês dela; desfazer; a receber.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000116a01', 'Ana', 'ana-116@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values ('019a0000-0000-7000-8000-000000116d01', '019a0000-0000-7000-8000-000000116a01',
        '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta Ana 116', '2031-01-01',
        now(), '019a0000-0000-7000-8000-000000116a01', now(), '019a0000-0000-7000-8000-000000116a01');

insert into public.people (id, name, created_at, created_by, updated_at, updated_by) values
  ('019a0000-0000-7000-8000-000000116b01', 'Pai 116', now(), '019a0000-0000-7000-8000-000000116a01',
   now(), '019a0000-0000-7000-8000-000000116a01');

-- Remédios de 900 em mar/2031, 300 do pai.
select public.create_transaction_with_items(
  jsonb_build_object(
    'id', '019a0000-0000-7000-8000-000000116e01', 'account_id', '019a0000-0000-7000-8000-000000116d01',
    'transaction_date', '2031-03-10', 'reference_month', '2031-03-01',
    'amount_cents', -90000, 'type', 'expense',
    'original_description', 'Farmácia', 'description', 'Farmácia',
    'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000116a01',
    'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000116a01'),
  jsonb_build_array(jsonb_build_object(
    'id', '019a0000-0000-7000-8000-000000116f01', 'transaction_id', '019a0000-0000-7000-8000-000000116e01',
    'subcategory_id', (select s.id from public.subcategories s where s.name = 'Remédios' limit 1),
    'amount_cents', 90000,
    'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000116a01',
    'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000116a01',
    'shares', jsonb_build_array(jsonb_build_object(
      'id', '019a0000-0000-7000-8000-000000116c01',
      'person_id', '019a0000-0000-7000-8000-000000116b01', 'expected_amount_cents', 30000)))));
set constraints all immediate;
set constraints all deferred;

-- Baixa na parte, com a checagem adiada forçada.
create function pg_temp.write_off(p_id uuid, p_amount bigint, p_sub text, p_month date)
returns void language plpgsql as $f$
begin
  insert into public.refund_write_offs
    (id, split_share_id, amount_cents, subcategory_id, reference_month, reason,
     created_at, created_by, updated_at, updated_by)
  values (p_id, '019a0000-0000-7000-8000-000000116c01', p_amount,
          (select s.id from public.subcategories s where s.name = p_sub limit 1), p_month, 'Não vai pagar',
          now(), '019a0000-0000-7000-8000-000000116a01', now(), '019a0000-0000-7000-8000-000000116a01');
  set constraints all immediate;
  set constraints all deferred;
end;
$f$;
grant execute on function pg_temp.write_off(uuid, bigint, text, date) to service_role;

set local role service_role;

select throws_ok(
  $$ select pg_temp.write_off(gen_random_uuid(), 30001, 'Remédios', '2031-04-01') $$,
  'P0001', 'REFUND_WRITE_OFF_INVALID',
  'a baixa não passa do esperado'
);

select throws_ok(
  $$ select pg_temp.write_off(gen_random_uuid(), 100, 'Mesada básica', '2031-04-01') $$,
  'P0001', 'REFUND_WRITE_OFF_INVALID',
  'a baixa não vai para a mesada'
);

select lives_ok(
  $$ select pg_temp.write_off('019a0000-0000-7000-8000-000000116a99', 10000, 'Remédios', '2031-04-01') $$,
  'baixa de parte do valor'
);

select results_eq(
  $$ select subcategory_name, total_cents from public.get_month_totals('2031-04-01')
      where owner_id = '019a0000-0000-7000-8000-000000116a01' $$,
  $$ values ('Remédios', 10000::bigint) $$,
  'a baixa é despesa do casal no mês dela (G27)'
);

select results_eq(
  $$ select expected_amount_cents, received_amount_cents, written_off_amount_cents
       from public.get_open_shares('019a0000-0000-7000-8000-000000116b01') $$,
  $$ values (30000::bigint, 0::bigint, 10000::bigint) $$,
  'a parte continua em aberto com o baixado'
);

select results_eq(
  $$ select expected_amount_cents, written_off_amount_cents, credit_amount_cents
       from public.get_receivables() where person_id = '019a0000-0000-7000-8000-000000116b01' $$,
  $$ values (30000::bigint, 10000::bigint, 0::bigint) $$,
  'a receber por pessoa'
);

select throws_ok(
  $$ select pg_temp.write_off(gen_random_uuid(), 20001, 'Remédios', '2031-04-01') $$,
  'P0001', 'REFUND_WRITE_OFF_INVALID',
  'recebido + baixado não passam do esperado'
);

-- Desfazer = arquivar: some dos totais.
update public.refund_write_offs set archived_at = now()
 where id = '019a0000-0000-7000-8000-000000116a99';

select is(
  (select count(*)::int from public.get_month_totals('2031-04-01')
    where owner_id = '019a0000-0000-7000-8000-000000116a01'),
  0,
  'desfazer a baixa a tira dos totais'
);

select * from finish();
rollback;
