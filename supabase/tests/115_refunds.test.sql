-- Reembolsos: vínculos a partes, itens, crédito e receita; despesa líquida; sugestões.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into public.users (id, name, email, hashed_password, created_at, updated_at) values
  ('019a0000-0000-7000-8000-000000115a01', 'Ana', 'ana-115@example.com', 'x', now(), now());

insert into public.accounts
  (id, owner_id, institution_id, type, nickname, opening_balance_date,
   created_at, created_by, updated_at, updated_by)
values
  ('019a0000-0000-7000-8000-000000115d01', '019a0000-0000-7000-8000-000000115a01',
   '019ab000-0000-7000-8000-000000000002', 'checking', 'Conta Ana 115', '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000115a01', now(), '019a0000-0000-7000-8000-000000115a01'),
  ('019a0000-0000-7000-8000-000000115d02', '019a0000-0000-7000-8000-000000115a01',
   '019ab000-0000-7000-8000-000000000002', 'credit_card', 'Cartão Ana 115', '2031-01-01',
   now(), '019a0000-0000-7000-8000-000000115a01', now(), '019a0000-0000-7000-8000-000000115a01');

insert into public.people (id, name, document, created_at, created_by, updated_at, updated_by) values
  ('019a0000-0000-7000-8000-000000115b01', 'Pai 115', '11122233344', now(),
   '019a0000-0000-7000-8000-000000115a01', now(), '019a0000-0000-7000-8000-000000115a01');

-- Despesa de um item (com partes opcionais), no mês dado.
create function pg_temp.expense(p_id uuid, p_item uuid, p_account uuid, p_date date, p_sub text,
                                p_amount bigint, p_shares jsonb)
returns void language plpgsql as $f$
begin
  perform public.create_transaction_with_items(
    jsonb_build_object(
      'id', p_id, 'account_id', p_account, 'transaction_date', p_date,
      'reference_month', date_trunc('month', p_date)::date,
      'amount_cents', -p_amount, 'type', 'expense',
      'original_description', 'Compra', 'description', 'Compra',
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000115a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000115a01'),
    jsonb_build_array(jsonb_build_object(
      'id', p_item, 'transaction_id', p_id,
      'subcategory_id', (select s.id from public.subcategories s where s.name = p_sub limit 1),
      'amount_cents', p_amount,
      'created_at', now(), 'created_by', '019a0000-0000-7000-8000-000000115a01',
      'updated_at', now(), 'updated_by', '019a0000-0000-7000-8000-000000115a01',
      'shares', (select coalesce(jsonb_agg(x || jsonb_build_object('id', gen_random_uuid())), '[]'::jsonb)
                   from jsonb_array_elements(p_shares) x))));
  set constraints all immediate;
  set constraints all deferred;
end;
$f$;

-- Entrada sem itens (reembolso ou receita a revisar), importada, com a contraparte dada.
create function pg_temp.inflow(p_id uuid, p_account uuid, p_date date, p_type text, p_amount bigint,
                               p_document text)
returns void language plpgsql as $f$
begin
  insert into public.transactions
    (id, account_id, transaction_date, reference_month, amount_cents, type, original_description,
     description, source, external_id, review_status, counterparty, created_at, created_by, updated_at, updated_by)
  values (p_id, p_account, p_date, date_trunc('month', p_date)::date, p_amount,
          p_type::public.transaction_type, 'Entrada', 'Entrada', 'open_finance', p_id::text, 'pending',
          case when p_document is not null then jsonb_build_object('document', p_document) end,
          now(), '019a0000-0000-7000-8000-000000115a01', now(), '019a0000-0000-7000-8000-000000115a01');
end;
$f$;

-- Grava os vínculos de um reembolso e força a checagem adiada.
create function pg_temp.link(p_refund uuid, p_links jsonb)
returns boolean language plpgsql as $f$
declare
  v_ok boolean;
begin
  select public.save_refund_links(
    p_refund,
    (select coalesce(jsonb_agg(x || jsonb_build_object('id', gen_random_uuid())), '[]'::jsonb)
       from jsonb_array_elements(p_links) x),
    (select updated_at from public.transactions where id = p_refund),
    jsonb_build_object('at', clock_timestamp(), 'by', '019a0000-0000-7000-8000-000000115a01'))
    into v_ok;
  set constraints all immediate;
  set constraints all deferred;
  return v_ok;
end;
$f$;

grant execute on function pg_temp.expense(uuid, uuid, uuid, date, text, bigint, jsonb) to service_role;
grant execute on function pg_temp.inflow(uuid, uuid, date, text, bigint, text) to service_role;
grant execute on function pg_temp.link(uuid, jsonb) to service_role;

set local role service_role;

-- Remédios de 900, 300 do pai (mar/2031). Compra no cartão de 200 (mar/2031).
select pg_temp.expense('019a0000-0000-7000-8000-000000115e01', '019a0000-0000-7000-8000-000000115f01',
  '019a0000-0000-7000-8000-000000115d01', '2031-03-10', 'Remédios', 90000,
  '[{"person_id": "019a0000-0000-7000-8000-000000115b01", "expected_amount_cents": 30000}]');
select pg_temp.expense('019a0000-0000-7000-8000-000000115e02', '019a0000-0000-7000-8000-000000115f02',
  '019a0000-0000-7000-8000-000000115d02', '2031-03-12', 'Mercado', 20000, '[]');

-- Pix do pai de 500 (abr/2031), estorno do cartão de 200 (abr/2031).
select pg_temp.inflow('019a0000-0000-7000-8000-000000115e03', '019a0000-0000-7000-8000-000000115d01',
  '2031-04-02', 'income', 50000, '111.222.333-44');
select pg_temp.inflow('019a0000-0000-7000-8000-000000115e04', '019a0000-0000-7000-8000-000000115d02',
  '2031-04-05', 'refund', 20000, null);

select results_eq(
  $$ select kind, target_key from public.find_refund_suggestions('019a0000-0000-7000-8000-000000115a01')
      where refund_id in ('019a0000-0000-7000-8000-000000115e03', '019a0000-0000-7000-8000-000000115e04')
      order by kind $$,
  $$ values ('person', 'person:019a0000-0000-7000-8000-000000115b01'),
            ('purchase', 'purchase:019a0000-0000-7000-8000-000000115e02') $$,
  'sugestões: o Pix de quem tem o documento e o estorno da compra do mesmo cartão'
);

select throws_ok(
  $$ select pg_temp.link('019a0000-0000-7000-8000-000000115e03',
       '[{"kind": "credit", "person_id": "019a0000-0000-7000-8000-000000115b01", "amount_cents": 100}]') $$,
  'P0001', 'REFUND_LINKS_INVALID',
  'só uma transação refund recebe vínculos'
);

update public.transactions set type = 'refund' where id = '019a0000-0000-7000-8000-000000115e03';

select throws_ok(
  $$ select pg_temp.link('019a0000-0000-7000-8000-000000115e03',
       '[{"kind": "share", "split_share_id": null, "amount_cents": 100}]') $$,
  '23514', null,
  'o alvo tem de ser o do tipo do vínculo'
);

select throws_ok(
  $$ select pg_temp.link('019a0000-0000-7000-8000-000000115e03',
       (select jsonb_build_array(jsonb_build_object('kind', 'share', 'split_share_id', sh.id,
                                                    'amount_cents', 30001))
          from public.split_shares sh
         where sh.transaction_item_id = '019a0000-0000-7000-8000-000000115f01')) $$,
  'P0001', 'REFUND_LINKS_INVALID',
  'a parte não recebe mais que o esperado'
);

select throws_ok(
  $$ select pg_temp.link('019a0000-0000-7000-8000-000000115e03',
       '[{"kind": "credit", "person_id": "019a0000-0000-7000-8000-000000115b01", "amount_cents": 50001}]') $$,
  'P0001', 'REFUND_LINKS_INVALID',
  'os vínculos não passam do reembolso'
);

-- 300 para a parte do pai, 150 de crédito e 50 como receita.
select ok(
  pg_temp.link('019a0000-0000-7000-8000-000000115e03',
    (select jsonb_build_array(
       jsonb_build_object('kind', 'share', 'split_share_id', sh.id, 'amount_cents', 30000),
       jsonb_build_object('kind', 'credit', 'person_id', '019a0000-0000-7000-8000-000000115b01',
                          'amount_cents', 15000),
       jsonb_build_object('kind', 'income', 'amount_cents', 5000,
                          'income_subcategory_id',
                          (select s.id from public.subcategories s
                             join public.categories c on c.id = s.category_id
                            where c.kind = 'income' and not s.is_private and s.name = 'Outros'
                            limit 1)))
       from public.split_shares sh
      where sh.transaction_item_id = '019a0000-0000-7000-8000-000000115f01')),
  'reembolso distribuído entre parte, crédito e receita'
);

select is(
  (select count(*)::int from public.get_open_shares('019a0000-0000-7000-8000-000000115b01')),
  0,
  'a parte quitada sai das partes em aberto'
);

select ok(
  not exists (select 1 from public.find_refund_suggestions('019a0000-0000-7000-8000-000000115a01')
               where refund_id = '019a0000-0000-7000-8000-000000115e03'),
  'reembolso todo distribuído não é mais sugerido'
);

select throws_ok(
  $$ select pg_temp.link('019a0000-0000-7000-8000-000000115e04',
       '[{"kind": "item", "transaction_item_id": "019a0000-0000-7000-8000-000000115f01", "amount_cents": 60001}]') $$,
  'P0001', 'REFUND_LINKS_INVALID',
  'o estorno sem pessoa não passa da parte do casal do item'
);

select ok(
  pg_temp.link('019a0000-0000-7000-8000-000000115e04',
    '[{"kind": "item", "transaction_item_id": "019a0000-0000-7000-8000-000000115f02", "amount_cents": 20000}]'),
  'estorno vinculado à compra'
);

select results_eq(
  $$ select subcategory_name, total_cents from public.get_month_totals('2031-03-01')
      where owner_id = '019a0000-0000-7000-8000-000000115a01' order by subcategory_name $$,
  $$ values ('Remédios', 60000::bigint) $$,
  'despesa líquida no mês do item: a compra toda estornada sai (G26)'
);

select results_eq(
  $$ select kind::text, subcategory_name, total_cents from public.get_month_totals('2031-04-01')
      where owner_id = '019a0000-0000-7000-8000-000000115a01' $$,
  $$ values ('income', 'Outros', 5000::bigint) $$,
  'o excedente como receita entra no mês do reembolso; o reembolso em si não é receita'
);

select is(
  pg_temp.link('019a0000-0000-7000-8000-000000115e04', '[]'::jsonb) and
    pg_temp.link('019a0000-0000-7000-8000-000000115e04', '[]'::jsonb),
  true,
  'desvincular tudo e gravar de novo funciona (versão nova a cada gravação)'
);

select * from finish();
rollback;
