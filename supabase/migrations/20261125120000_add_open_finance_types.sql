-- Fase 2, PR 3: tipos novos (04-banco-de-dados.md, seção 16). Em migration própria: um valor
-- novo de enum só pode ser usado depois que a transação que o criou termina.

alter type public.transaction_type add value 'card_bill_payment';
alter type public.transaction_type add value 'investment_deposit';
alter type public.transaction_type add value 'investment_withdrawal';
alter type public.transaction_type add value 'refund';

create type public.transaction_source as enum ('manual', 'open_finance');
create type public.bank_status as enum ('posted', 'pending', 'canceled');
create type public.review_status as enum ('reviewed', 'pending');
create type public.sync_status as enum ('running', 'success', 'error');
