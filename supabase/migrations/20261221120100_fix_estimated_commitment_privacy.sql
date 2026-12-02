-- Auditoria de segurança (run-1): o valor estimado de um compromisso (média das 3 últimas pagas)
-- usava o total da transação ligada, inclusive itens em subcategorias privadas, e o previsto é
-- visível para os dois. Agora a média desconta os itens privados. Transação sem item privado:
-- mesmo valor de antes. O resto da função é idêntico à versão anterior.

create or replace function public.ensure_commitment_occurrences(
  p_from_month date,
  p_to_month date,
  p_audit jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_at constant timestamptz := (p_audit ->> 'at')::timestamptz;
  v_by constant uuid := (p_audit ->> 'by')::uuid;
  v_created integer;
begin
  drop table if exists pg_temp.planned;
  create temporary table planned on commit drop as
  select c.id as commitment_id,
         m.month::date as reference_month,
         make_date(
           extract(year from m.month)::integer,
           extract(month from m.month)::integer,
           least(c.due_day, extract(day from (m.month + interval '1 month - 1 day'))::integer)
         ) as due_date,
         case when c.amount_type = 'monthly_input' then null else coalesce(
           -- estimado: média das 3 últimas pagas antes deste mês (UC-30).
           case when c.amount_type = 'estimated' then (
             -- Sem os itens privados: o previsto aparece para os dois, e o total de uma
             -- compra com itens da mesada revelaria a parte privada (P2).
             select round(avg(abs(t.amount_cents) - coalesce((
                      select sum(pi.amount_cents)
                        from public.transaction_items pi
                        join public.subcategories ps on ps.id = pi.subcategory_id
                       where pi.transaction_id = t.id and ps.is_private
                    ), 0)))::bigint
               from (
                 select x.transaction_id
                   from public.commitment_occurrences x
                  where x.commitment_id = c.id
                    and x.status = 'settled'
                    and x.reference_month < m.month
                  order by x.reference_month desc
                  limit 3
               ) last_paid
               join public.transactions t on t.id = last_paid.transaction_id
           ) end,
           (select a.amount_cents
             from public.commitment_amounts a
            where a.commitment_id = c.id and a.valid_from <= m.month
            order by a.valid_from desc
            limit 1)
         ) end as amount_cents,
         coalesce(v_by, c.updated_by) as actor
    from public.commitments c
   cross join generate_series(
     greatest(date_trunc('month', p_from_month), c.start_month),
     date_trunc('month', p_to_month),
     interval '1 month'
   ) as m(month)
   where c.archived_at is null;

  insert into public.commitment_occurrences (
    id, commitment_id, reference_month, due_date, expected_amount_cents,
    created_at, created_by, updated_at, updated_by
  )
  select gen_random_uuid(), p.commitment_id, p.reference_month, p.due_date, p.amount_cents,
         v_at, p.actor, v_at, p.actor
    from pg_temp.planned p
  on conflict (commitment_id, reference_month) do nothing;
  get diagnostics v_created = row_count;

  update public.commitment_occurrences o
     set expected_amount_cents = case when o.is_amount_manual then o.expected_amount_cents else p.amount_cents end,
         due_date = p.due_date,
         updated_at = v_at, updated_by = p.actor
    from pg_temp.planned p
   where o.commitment_id = p.commitment_id
     and o.reference_month = p.reference_month
     and o.status = 'expected'
     and (o.due_date is distinct from p.due_date
          or (not o.is_amount_manual and o.expected_amount_cents is distinct from p.amount_cents));

  return v_created;
end;
$$;

revoke execute on function public.ensure_commitment_occurrences(date, date, jsonb) from public, anon, authenticated;
grant execute on function public.ensure_commitment_occurrences(date, date, jsonb) to service_role;
