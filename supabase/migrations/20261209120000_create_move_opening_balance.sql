-- Recuar o início da importação de uma conta do Open Finance (o saldo inicial vai para antes).
-- O back-end importa antes as transações a partir de p_new_date + 1; aqui, numa operação só, a
-- data do saldo inicial recua e o valor desconta o que entrou entre as duas datas, para o saldo de
-- hoje não mudar. `null` = a conta mudou desde a leitura (a data não é mais p_old_date).
create function public.move_opening_balance(
  p_account_id uuid,
  p_old_date date,
  p_new_date date,
  p_audit jsonb
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_cents bigint;
begin
  if p_new_date >= p_old_date then
    raise exception using errcode = 'P0001', message = 'OPENING_BALANCE_DATE_INVALID';
  end if;

  update public.accounts a
     set opening_balance_cents = a.opening_balance_cents
           - coalesce((select sum(t.amount_cents)
                         from public.transactions t
                        where t.account_id = a.id
                          and t.archived_at is null
                          and t.bank_status <> 'canceled'
                          and t.transaction_date > p_new_date
                          and t.transaction_date <= p_old_date), 0),
         opening_balance_date = p_new_date,
         updated_at = (p_audit ->> 'at')::timestamptz,
         updated_by = (p_audit ->> 'by')::uuid
   where a.id = p_account_id
     and a.opening_balance_date = p_old_date
  returning a.opening_balance_cents into v_cents;

  return v_cents;
end;
$$;

revoke execute on function public.move_opening_balance(uuid, date, date, jsonb)
  from public, anon, authenticated;
grant execute on function public.move_opening_balance(uuid, date, date, jsonb) to service_role;
