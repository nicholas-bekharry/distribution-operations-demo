-- Repair deployments where the inventory-edit RPC migration was not applied or
-- PostgREST did not refresh its function schema cache.
create or replace function public.update_inventory_purchase(
  p_lot_id text,
  p_supplier text,
  p_product_id text,
  p_purchased_at date,
  p_quantity integer,
  p_unit_cost numeric
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  current_lot public.inventory_lots%rowtype;
  consumed_quantity integer;
begin
  if public.current_user_role() is null or public.current_user_role() not in ('admin', 'warehouse') then
    raise exception 'You do not have permission to edit inventory purchases';
  end if;
  if length(trim(p_supplier)) < 2 then raise exception 'Supplier is required'; end if;
  if p_quantity <= 0 then raise exception 'Quantity must be greater than zero'; end if;
  if p_unit_cost <= 0 then raise exception 'Unit cost must be greater than zero'; end if;

  select * into current_lot
  from public.inventory_lots
  where id = p_lot_id and active
  for update;
  if not found then raise exception 'Inventory purchase not found'; end if;

  select coalesce(sum(quantity), 0)::integer into consumed_quantity
  from public.fifo_consumptions
  where inventory_lot_id = p_lot_id;

  if p_quantity < consumed_quantity then
    raise exception 'Quantity cannot be less than % units already sold', consumed_quantity;
  end if;
  if consumed_quantity > 0 and p_product_id <> current_lot.product_id then
    raise exception 'The product cannot be changed after stock has been sold';
  end if;

  update public.inventory_lots set
    supplier = trim(p_supplier),
    product_id = p_product_id,
    purchased_at = p_purchased_at,
    original_quantity = p_quantity,
    remaining_quantity = p_quantity - consumed_quantity,
    unit_cost = p_unit_cost
  where id = p_lot_id;

  update public.fifo_consumptions
  set unit_cost = p_unit_cost
  where inventory_lot_id = p_lot_id;
end;
$$;

revoke all on function public.update_inventory_purchase(text,text,text,date,integer,numeric) from public;
grant execute on function public.update_inventory_purchase(text,text,text,date,integer,numeric) to authenticated;

notify pgrst, 'reload schema';
