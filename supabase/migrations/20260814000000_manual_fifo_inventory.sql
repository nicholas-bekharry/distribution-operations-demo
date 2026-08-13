-- Application-owned inventory and FIFO costing.
-- QuickBooks remains the source for products and invoices, but stock is the sum
-- of active manual inventory lots after chronological FIFO allocation.

create or replace function public.reconcile_product_fifo(p_product_id text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  sale record;
  lot record;
  needed integer;
  take_qty integer;
  total_unallocated integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_product_id, 0));
  perform 1 from public.inventory_lots where product_id=p_product_id for update;

  -- Only application-owned lots participate in stock and FIFO. Retain old QBO
  -- purchase rows as audit history, but give them no available quantity.
  update public.inventory_lots
  set remaining_quantity=case
    when active and qbo_purchase_id is null then original_quantity
    else 0
  end
  where product_id=p_product_id;

  delete from public.fifo_consumptions fc
  using public.order_items oi
  where fc.order_item_id=oi.id and oi.product_id=p_product_id;

  for sale in
    select oi.id,oi.quantity,o.ordered_at
    from public.order_items oi
    join public.orders o on o.id=oi.order_id
    where oi.product_id=p_product_id and o.deleted_at is null
    order by o.ordered_at,oi.id
  loop
    needed:=sale.quantity;
    for lot in
      select * from public.inventory_lots
      where product_id=p_product_id and active and qbo_purchase_id is null
        and remaining_quantity>0 and purchased_at <= sale.ordered_at::date
      order by purchased_at,id
      for update
    loop
      exit when needed<=0;
      take_qty:=least(needed,lot.remaining_quantity);
      insert into public.fifo_consumptions(order_item_id,inventory_lot_id,label,quantity,unit_cost)
      values(sale.id,lot.id,'FIFO · '||lot.purchased_at,take_qty,lot.unit_cost);
      update public.inventory_lots set remaining_quantity=remaining_quantity-take_qty where id=lot.id;
      needed:=needed-take_qty;
    end loop;
    total_unallocated:=total_unallocated+needed;
  end loop;
  return total_unallocated;
end;
$$;

create or replace function public.add_inventory_purchase(
  p_supplier text,
  p_product_id text,
  p_purchased_at date,
  p_quantity integer,
  p_unit_cost numeric
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id text := gen_random_uuid()::text;
begin
  if public.current_user_role() is null or public.current_user_role() not in ('admin', 'warehouse') then
    raise exception 'You do not have permission to add inventory purchases';
  end if;
  if length(trim(coalesce(p_supplier, ''))) < 2 then raise exception 'Supplier is required'; end if;
  if not exists (select 1 from public.products where id = p_product_id and active) then
    raise exception 'Active product not found';
  end if;
  if p_purchased_at is null then raise exception 'Purchase date is required'; end if;
  if p_quantity <= 0 then raise exception 'Quantity must be greater than zero'; end if;
  if p_unit_cost <= 0 then raise exception 'Unit cost must be greater than zero'; end if;

  insert into public.inventory_lots(
    id, product_id, purchased_at, original_quantity, remaining_quantity,
    unit_cost, supplier, active, deleted_at, qbo_purchase_id
  ) values (
    new_id, p_product_id, p_purchased_at, p_quantity, p_quantity,
    p_unit_cost, trim(p_supplier), true, null, null
  );

  insert into public.quickbooks_sync_audit(entity_type, entity_id, action, detail)
  values ('inventory_lot', new_id, 'manual_purchase_added',
    jsonb_build_object('product_id', p_product_id, 'quantity', p_quantity, 'unit_cost', p_unit_cost));

  return new_id;
end;
$$;

-- Restore editing and deletion after the QtyOnHand migration revoked them.
grant execute on function public.add_inventory_purchase(text,text,date,integer,numeric) to authenticated;
grant execute on function public.update_inventory_purchase(text,text,text,date,integer,numeric) to authenticated;
grant execute on function public.delete_inventory_purchase(text) to authenticated;
revoke all on function public.add_inventory_purchase(text,text,date,integer,numeric) from public;

-- QuickBooks product synchronization no longer changes application-owned stock.
create or replace function public.sync_quickbooks_product(p_data jsonb)
returns void language plpgsql security definer set search_path = public
as $$
begin
  insert into public.products(
    id,name,description,sku,category,quantity_on_hand,reorder_point,average_price,
    active,deleted_at,qbo_updated_at,qbo_sync_token
  ) values (
    p_data->>'id',p_data->>'name',coalesce(p_data->>'description',''),p_data->>'sku',p_data->>'category',0,
    coalesce((p_data->>'reorder_point')::integer,0),coalesce((p_data->>'average_price')::numeric,0),
    coalesce((p_data->>'active')::boolean,true),(p_data->>'deleted_at')::timestamptz,
    (p_data->>'qbo_updated_at')::timestamptz,p_data->>'qbo_sync_token'
  )
  on conflict(id) do update set
    name=excluded.name,description=excluded.description,sku=excluded.sku,category=excluded.category,
    reorder_point=excluded.reorder_point,average_price=excluded.average_price,active=excluded.active,
    deleted_at=excluded.deleted_at,qbo_updated_at=excluded.qbo_updated_at,qbo_sync_token=excluded.qbo_sync_token
  where products.qbo_updated_at is null or excluded.qbo_updated_at is null
    or excluded.qbo_updated_at >= products.qbo_updated_at;
end;
$$;

notify pgrst, 'reload schema';

-- Rebuild all products once so legacy QuickBooks lots stop contributing and
-- manual lots are allocated consistently against the current invoice history.
do $$
declare product_id text;
begin
  for product_id in select id from public.products loop
    perform public.reconcile_product_fifo(product_id);
  end loop;
end;
$$;
