-- Fase 6, PR 12: histórico no registro (UC-63; 04-banco-de-dados.md, seção 21).

-- O histórico de um registro e dos filhos dele (os itens do lançamento, os vínculos da reserva,
-- os movimentos e retratos da caixinha, as parcelas do contrato…), do mais recente ao mais
-- antigo. p_targets: [{ "table_name": "...", "id": "..." }] para o próprio registro, ou com
-- "parent": "coluna" para os filhos cuja coluna (no estado novo ou no antigo) vale o id. Quem
-- pode ver o quê fica no back-end, que monta os alvos depois de conferir o registro (G37).
create function public.get_record_history(p_targets jsonb, p_limit integer default 200)
returns table (
  id bigint,
  table_name text,
  record_id text,
  operation text,
  user_id uuid,
  occurred_at timestamptz,
  old_data jsonb,
  new_data jsonb
)
language sql
stable
set search_path = ''
as $$
  select l.id, l.table_name, l.record_id, l.operation, l.user_id, l.occurred_at,
         l.old_data, l.new_data
    from public.audit_logs l
    join jsonb_to_recordset(p_targets) as t(table_name text, id text, parent text)
      on l.table_name = t.table_name
     and (case when t.parent is null then l.record_id = t.id
               else coalesce(l.new_data, l.old_data) ->> t.parent = t.id end)
   order by l.occurred_at desc, l.id desc
   limit p_limit;
$$;

revoke all on function public.get_record_history(jsonb, integer) from public, anon, authenticated;
grant execute on function public.get_record_history(jsonb, integer) to service_role;
