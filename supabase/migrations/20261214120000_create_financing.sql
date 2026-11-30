-- Fase 5, PR 8: financiamento (Caixa, SAC), lançado à mão (UC-55, UC-56; 04-banco-de-dados.md,
-- seção 19).

create type public.financing_system as enum ('sac');
create type public.financing_prepayment_mode as enum ('reduce_term', 'reduce_installment');

-- Contrato, numa conta `financing`. O acompanhamento pode começar no meio do contrato: o saldo
-- devedor inicial é o de antes da parcela `first_installment_number`, que vence em
-- `first_due_date`.
create table public.financing_contracts (
  id                        uuid        primary key,
  account_id                uuid        not null references public.accounts (id),
  principal_cents           bigint      not null check (principal_cents > 0),
  contract_date             date        not null,
  system                    public.financing_system not null default 'sac',
  -- Taxa anual em centésimos de ponto percentual (9,5% a.a. = 950).
  annual_rate_bp            integer     not null check (annual_rate_bp between 0 and 10000),
  term_months               integer     not null check (term_months between 1 and 600),
  initial_balance_cents     bigint      not null check (initial_balance_cents > 0),
  first_installment_number  integer     not null default 1,
  first_due_date            date        not null,
  created_at                timestamptz not null,
  created_by                uuid        not null references public.users (id),
  updated_at                timestamptz not null,
  updated_by                uuid        not null references public.users (id),

  constraint financing_contracts_account_key unique (account_id),
  constraint financing_contracts_first_installment_check
    check (first_installment_number between 1 and term_months)
);

comment on table public.financing_contracts is
  'Contrato de financiamento (UC-55), numa conta financing. O saldo devedor é calculado (G33).';

create index financing_contracts_created_by_idx on public.financing_contracts (created_by);
create index financing_contracts_updated_by_idx on public.financing_contracts (updated_by);

alter table public.financing_contracts enable row level security;
revoke all on table public.financing_contracts from public, anon, authenticated;
grant select, insert, update on table public.financing_contracts to service_role;

select private.enable_auditing('public.financing_contracts');

-- Parcela do boleto (UC-56): decomposição; paga em `paid_on`, com a despesa ligada (opcional).
create table public.financing_installments (
  id                  uuid        primary key,
  contract_id         uuid        not null references public.financing_contracts (id),
  number              integer     not null check (number >= 1),
  due_date            date        not null,
  total_cents         bigint      not null check (total_cents > 0),
  amortization_cents  bigint      not null check (amortization_cents >= 0),
  interest_cents      bigint      not null check (interest_cents >= 0),
  insurance_cents     bigint      not null check (insurance_cents >= 0),
  fees_cents          bigint      not null check (fees_cents >= 0),
  paid_on             date,
  transaction_id      uuid        references public.transactions (id),
  created_at          timestamptz not null,
  created_by          uuid        not null references public.users (id),
  updated_at          timestamptz not null,
  updated_by          uuid        not null references public.users (id),

  constraint financing_installments_number_key unique (contract_id, number),
  constraint financing_installments_parts_check
    check (amortization_cents + interest_cents + insurance_cents + fees_cents = total_cents),
  constraint financing_installments_payment_check
    check (transaction_id is null or paid_on is not null)
);

comment on table public.financing_installments is
  'Parcela do financiamento (UC-56). A soma das partes é o total; paga quando paid_on está preenchido.';

create unique index financing_installments_transaction_key on public.financing_installments (transaction_id)
  where transaction_id is not null;
create index financing_installments_created_by_idx on public.financing_installments (created_by);
create index financing_installments_updated_by_idx on public.financing_installments (updated_by);

alter table public.financing_installments enable row level security;
revoke all on table public.financing_installments from public, anon, authenticated;
grant select, insert, update, delete on table public.financing_installments to service_role;

select private.enable_auditing('public.financing_installments');

-- Amortização extra (UC-56, G34): transferência da conta corrente para a conta do financiamento.
create table public.financing_prepayments (
  id                      uuid        primary key,
  contract_id             uuid        not null references public.financing_contracts (id),
  prepaid_on              date        not null,
  amount_cents            bigint      not null check (amount_cents > 0),
  mode                    public.financing_prepayment_mode not null,
  -- Saldo devedor informado pela Caixa depois da amortização (para conferir com o calculado).
  reported_balance_cents  bigint      check (reported_balance_cents >= 0),
  transfer_id             uuid,
  archived_at             timestamptz,
  created_at              timestamptz not null,
  created_by              uuid        not null references public.users (id),
  updated_at              timestamptz not null,
  updated_by              uuid        not null references public.users (id)
);

comment on table public.financing_prepayments is
  'Amortização extra (UC-56): reduz o saldo devedor (G33); a saída da conta corrente é uma transferência.';

create unique index financing_prepayments_transfer_key on public.financing_prepayments (transfer_id)
  where transfer_id is not null;
create index financing_prepayments_contract_idx on public.financing_prepayments (contract_id)
  where archived_at is null;
create index financing_prepayments_created_by_idx on public.financing_prepayments (created_by);
create index financing_prepayments_updated_by_idx on public.financing_prepayments (updated_by);

alter table public.financing_prepayments enable row level security;
revoke all on table public.financing_prepayments from public, anon, authenticated;
grant select, insert, update on table public.financing_prepayments to service_role;

select private.enable_auditing('public.financing_prepayments');

-- O contrato só em conta financing.
create function private.check_financing_contract()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.accounts a where a.id = new.account_id and a.type = 'financing'
  ) then
    raise exception using errcode = 'P0001', message = 'VALIDATION_FAILED';
  end if;
  return new;
end;
$$;

create trigger financing_contracts_account
  before insert or update on public.financing_contracts
  for each row execute function private.check_financing_contract();

-- Saldo devedor do contrato no fim do dia (G33): o inicial − as amortizações das parcelas pagas
-- até a data − as amortizações extras até a data. Nunca negativo.
create function public.financing_balance_at(p_contract_id uuid, p_date date)
returns bigint
language sql
stable
set search_path = ''
as $$
  select greatest(
    c.initial_balance_cents
      - coalesce((select sum(i.amortization_cents)
                    from public.financing_installments i
                   where i.contract_id = c.id and i.paid_on is not null and i.paid_on <= p_date), 0)
      - coalesce((select sum(p.amount_cents)
                    from public.financing_prepayments p
                   where p.contract_id = c.id and p.archived_at is null
                     and p.prepaid_on <= p_date), 0),
    0)::bigint
    from public.financing_contracts c
   where c.id = p_contract_id;
$$;

revoke all on function public.financing_balance_at(uuid, date) from public, anon, authenticated;
grant execute on function public.financing_balance_at(uuid, date) to service_role;

-- Conta financing com contrato: −saldo devedor; sem contrato, como as outras. Investimento:
-- pelo retrato (PR 6).
create or replace function public.get_account_balances()
returns table (account_id uuid, balance_cents bigint)
language sql
stable
set search_path = ''
as $$
  select a.id,
         case
           when a.type = 'investment'
             then public.investment_balance_at(a.id, 'infinity'::date)
           when c.id is not null
             then -public.financing_balance_at(c.id, 'infinity'::date)
           else a.opening_balance_cents + coalesce(sum(t.amount_cents), 0)::bigint
         end
    from public.accounts a
    left join public.financing_contracts c on c.account_id = a.id
    left join public.transactions t
      on t.account_id = a.id and t.archived_at is null and a.type <> 'investment'
   group by a.id, c.id;
$$;

-- Amortização extra com a transferência (as duas pontas, tipo transfer) e o registro, juntos.
create function public.create_financing_prepayment(
  p_prepayment jsonb,
  p_outgoing jsonb,
  p_incoming jsonb
)
returns uuid
language plpgsql
set search_path = ''
as $$
begin
  insert into public.transactions
  select * from jsonb_populate_record(null::public.transactions, p_outgoing);
  insert into public.transactions
  select * from jsonb_populate_record(null::public.transactions, p_incoming);
  insert into public.financing_prepayments
    (id, contract_id, prepaid_on, amount_cents, mode, reported_balance_cents, transfer_id,
     created_at, created_by, updated_at, updated_by)
  values ((p_prepayment ->> 'id')::uuid, (p_prepayment ->> 'contract_id')::uuid,
          (p_prepayment ->> 'prepaid_on')::date, (p_prepayment ->> 'amount_cents')::bigint,
          (p_prepayment ->> 'mode')::public.financing_prepayment_mode,
          (p_prepayment ->> 'reported_balance_cents')::bigint,
          (p_prepayment ->> 'transfer_id')::uuid,
          (p_prepayment ->> 'created_at')::timestamptz, (p_prepayment ->> 'created_by')::uuid,
          (p_prepayment ->> 'updated_at')::timestamptz, (p_prepayment ->> 'updated_by')::uuid);
  return (p_prepayment ->> 'id')::uuid;
end;
$$;

-- Excluir a amortização extra arquiva também a transferência.
create function public.archive_financing_prepayment(p_id uuid, p_at timestamptz, p_by uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_transfer uuid;
begin
  update public.financing_prepayments
     set archived_at = p_at, updated_at = p_at, updated_by = p_by
   where id = p_id and archived_at is null
  returning transfer_id into v_transfer;
  if not found then
    raise exception using errcode = 'P0001', message = 'ENTITY_NOT_FOUND';
  end if;
  if v_transfer is not null then
    update public.transactions
       set archived_at = p_at, updated_at = p_at, updated_by = p_by
     where transfer_id = v_transfer and archived_at is null;
  end if;
end;
$$;

revoke all on function public.create_financing_prepayment(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.create_financing_prepayment(jsonb, jsonb, jsonb) to service_role;
revoke all on function public.archive_financing_prepayment(uuid, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.archive_financing_prepayment(uuid, timestamptz, uuid) to service_role;

-- Arquivar a despesa ligada desfaz o pagamento da parcela.
create function private.unlink_financing_installment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.archived_at is not null and old.archived_at is null then
    update public.financing_installments
       set transaction_id = null, paid_on = null,
           updated_at = new.updated_at, updated_by = new.updated_by
     where transaction_id = new.id;
  end if;
  return null;
end;
$$;

create trigger transactions_unlink_financing_installment
  after update of archived_at on public.transactions
  for each row execute function private.unlink_financing_installment();
