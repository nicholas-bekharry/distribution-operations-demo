-- Remove an application-owned purchase without breaking FIFO references. The
-- existing active-column trigger rebuilds all allocations for the product.
create or replace function public.delete_inventory_purchase(p_lot_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_lot public.inventory_lots%rowtype;
begin
  if public.current_user_role() is null or public.current_user_role() not in ('admin', 'warehouse') then
    raise exception 'You do not have permission to delete inventory purchases';
  end if;

  select * into current_lot
  from public.inventory_lots
  where id = p_lot_id and active
  for update;

  if not found then raise exception 'Inventory purchase not found'; end if;
  if current_lot.qbo_purchase_id is not null then
    raise exception 'QuickBooks purchases must be deleted in QuickBooks';
  end if;

  update public.inventory_lots
  set active = false, deleted_at = now()
  where id = p_lot_id;

  insert into public.quickbooks_sync_audit(entity_type, entity_id, action, detail)
  values (
    'inventory_lot', p_lot_id, 'manual_purchase_deleted',
    jsonb_build_object('product_id', current_lot.product_id, 'original_quantity', current_lot.original_quantity)
  );
end;
$$;

revoke all on function public.delete_inventory_purchase(text) from public;
grant execute on function public.delete_inventory_purchase(text) to authenticated;
