-- Compra parcelada (UC-18, UC-41): as parcelas da mesma compra passam a ter um identificador
-- próprio. Até aqui elas se reconheciam por conta + data da compra + total de parcelas, e duas
-- compras diferentes com essa mesma combinação (ex.: duas compras 3x no mesmo dia, no mesmo
-- cartão) viravam uma só: editar uma copiava os itens e as partes para a outra.

alter table public.transactions
  add column installment_group_id uuid;

comment on column public.transactions.installment_group_id is
  'Compra parcelada: igual em todas as parcelas da mesma compra (o id da primeira parcela). Nulo fora de parcelamento.';

-- Parcelas já existentes: a mesma compra é a mesma conta, data da compra, total de parcelas e
-- descrição (a edição de uma parcela não muda a descrição das outras). O grupo recebe o id da
-- parcela de menor número.
update public.transactions t
   set installment_group_id = g.group_id
  from (
    select id,
           first_value(id) over (
             partition by account_id, purchase_date, installment_count, description
             order by installment_number, created_at, id
           ) as group_id
      from public.transactions
     where installment_count is not null
  ) g
 where g.id = t.id;

-- Só depois de preencher as parcelas existentes. As verificações adiadas do update rodam antes,
-- porque o alter table não pode rodar com elas pendentes.
set constraints all immediate;

alter table public.transactions
  add constraint transactions_installment_group_check
    check ((installment_group_id is null) = (installment_count is null));

drop index public.transactions_installments_idx;
create index transactions_installment_group_idx on public.transactions (installment_group_id)
  where installment_group_id is not null;
