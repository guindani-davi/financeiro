-- Decisão do casal (auditoria de segurança, run-1): cada um só muda a visibilidade da própria
-- mesada. A marcação `is_private` é da subcategoria inteira e vale para os lançamentos dos dois,
-- então mudá-la (nos dois sentidos) é recusado quando a subcategoria tem lançamento ativo em conta
-- de outra pessoa. Quem pede é o `updated_by` gravado pelo back-end.

create function private.prevent_privacy_change_on_other_owner_items()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_private is distinct from old.is_private and exists (
    select 1
      from public.transaction_items i
      join public.transactions t on t.id = i.transaction_id
      join public.accounts a on a.id = t.account_id
     where i.subcategory_id = new.id
       and t.archived_at is null
       and a.owner_id is not null
       and a.owner_id <> new.updated_by
  ) then
    raise exception using errcode = 'P0001', message = 'SUBCATEGORY_USED_BY_OTHER_OWNER';
  end if;
  return new;
end;
$$;

create trigger subcategories_privacy_owner_only
  before update of is_private on public.subcategories
  for each row execute function private.prevent_privacy_change_on_other_owner_items();
