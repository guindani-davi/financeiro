-- Auditoria de segurança (run-1): item de subcategoria privada não tem rateio nem link de
-- reembolso (G23), mas a regra só era conferida ao gravar rateios, links e itens. Tornar privada
-- uma subcategoria que já tinha rateios deixava os itens escondidos na lista e visíveis nos
-- rateios em aberto. Mesmo padrão de `prevent_private_subcategory_on_shared_account`: recusa.

create function private.prevent_private_subcategory_with_shares()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_private and not old.is_private and exists (
    select 1
      from public.transaction_items i
     where i.subcategory_id = new.id
       and (exists (select 1 from public.split_shares sh where sh.transaction_item_id = i.id)
            or exists (select 1 from public.refund_links l where l.transaction_item_id = i.id))
  ) then
    raise exception using errcode = 'P0001', message = 'SUBCATEGORY_HAS_SHARES';
  end if;
  return new;
end;
$$;

create trigger subcategories_private_without_shares
  before update of is_private on public.subcategories
  for each row execute function private.prevent_private_subcategory_with_shares();
