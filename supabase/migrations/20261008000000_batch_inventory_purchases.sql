-- Receive several products from one delivery atomically. Each item is still
-- stored as its own inventory lot so the existing purchase history and FIFO
-- allocation remain product-specific.
create or replace function public.add_inventory_purchases(
  p_supplier text,
  p_purchased_at date,
  p_items jsonb
) returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  new_id text;
  created_ids text[] := array[]::text[];
  item_count integer := 0;
begin
  if public.current_user_role() is null or public.current_user_role() not in ('admin', 'warehouse') then
    raise exception 'You do not have permission to add inventory purchases';
  end if;
  if length(trim(coalesce(p_supplier, ''))) < 2 then raise exception 'Supplier is required'; end if;
  if p_purchased_at is null then raise exception 'Purchase date is required'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one product';
  end if;

  for item in select * from jsonb_array_elements(p_items) loop
    item_count := item_count + 1;
    if not exists (select 1 from public.products where id = item->>'product_id' and active) then
      raise exception 'Active product not found';
    end if;
    if coalesce((item->>'quantity')::integer, 0) <= 0 then raise exception 'Quantity must be greater than zero'; end if;
    if coalesce((item->>'unit_cost')::numeric, 0) <= 0 then raise exception 'Unit cost must be greater than zero'; end if;
  end loop;

  for item in select * from jsonb_array_elements(p_items) loop
    new_id := gen_random_uuid()::text;
    insert into public.inventory_lots(
      id, product_id, purchased_at, original_quantity, remaining_quantity,
      unit_cost, supplier, active, deleted_at, qbo_purchase_id
    ) values (
      new_id, item->>'product_id', p_purchased_at,
      (item->>'quantity')::integer, (item->>'quantity')::integer,
      (item->>'unit_cost')::numeric, trim(p_supplier), true, null, null
    );
    insert into public.quickbooks_sync_audit(entity_type, entity_id, action, detail)
    values ('inventory_lot', new_id, 'manual_purchase_added',
      jsonb_build_object('product_id', item->>'product_id', 'quantity', (item->>'quantity')::integer, 'unit_cost', (item->>'unit_cost')::numeric));
    created_ids := array_append(created_ids, new_id);
  end loop;

  return created_ids;
end;
$$;

revoke all on function public.add_inventory_purchases(text,date,jsonb) from public;
grant execute on function public.add_inventory_purchases(text,date,jsonb) to authenticated;

notify pgrst, 'reload schema';
