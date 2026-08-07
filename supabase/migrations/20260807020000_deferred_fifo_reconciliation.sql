-- Allow invoices to arrive before inventory lots. Adding or editing a dated lot
-- rebuilds FIFO for that product across all active invoices in chronological order.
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
  -- Serialize reconciliation per product, including concurrent n8n/app writes.
  perform pg_advisory_xact_lock(hashtextextended(p_product_id, 0));

  perform 1 from public.inventory_lots where product_id=p_product_id for update;
  update public.inventory_lots
  set remaining_quantity=case when active then original_quantity else 0 end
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
      where product_id=p_product_id and active and remaining_quantity>0
        and purchased_at <= sale.ordered_at::date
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

create or replace function public.reconcile_fifo_after_lot_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op='UPDATE' and old.product_id is distinct from new.product_id then
    perform public.reconcile_product_fifo(old.product_id);
  end if;
  perform public.reconcile_product_fifo(new.product_id);
  return new;
end;
$$;

create trigger reconcile_fifo_after_inventory_insert
  after insert on public.inventory_lots
  for each row execute function public.reconcile_fifo_after_lot_change();
create trigger reconcile_fifo_after_inventory_update
  after update of product_id,purchased_at,original_quantity,unit_cost,active on public.inventory_lots
  for each row execute function public.reconcile_fifo_after_lot_change();

create or replace function public.sync_quickbooks_invoice(p_data jsonb)
returns void language plpgsql security definer set search_path = public
as $$
declare
  item jsonb;
  product_id text;
  affected_products text[] := array[]::text[];
begin
  select coalesce(array_agg(distinct oi.product_id),array[]::text[]) into affected_products
  from public.order_items oi where oi.order_id=p_data->>'id';

  delete from public.order_items where order_id=p_data->>'id';
  insert into public.orders(id,number,customer_id,ordered_at,status,deleted_at,qbo_updated_at,qbo_sync_token)
  values(p_data->>'id',p_data->>'number',p_data->>'customer_id',(p_data->>'ordered_at')::timestamptz,
    (p_data->>'status')::public.order_status,null,(p_data->>'qbo_updated_at')::timestamptz,p_data->>'qbo_sync_token')
  on conflict(id) do update set number=excluded.number,customer_id=excluded.customer_id,ordered_at=excluded.ordered_at,
    status=excluded.status,deleted_at=null,qbo_updated_at=excluded.qbo_updated_at,qbo_sync_token=excluded.qbo_sync_token;

  for item in select * from jsonb_array_elements(coalesce(p_data->'line_items','[]'::jsonb)) loop
    product_id:=item->>'product_id';
    insert into public.order_items(id,order_id,product_id,quantity,unit_price)
    values(item->>'id',p_data->>'id',product_id,(item->>'quantity')::integer,(item->>'unit_price')::numeric);
    if not product_id=any(affected_products) then affected_products:=array_append(affected_products,product_id); end if;
  end loop;

  foreach product_id in array affected_products loop
    perform public.reconcile_product_fifo(product_id);
  end loop;
end;
$$;

create or replace function public.delete_quickbooks_invoice(p_order_id text)
returns void language plpgsql security definer set search_path = public
as $$
declare product_id text; affected_products text[];
begin
  select coalesce(array_agg(distinct oi.product_id),array[]::text[]) into affected_products
  from public.order_items oi where oi.order_id=p_order_id;
  delete from public.orders where id=p_order_id;
  foreach product_id in array affected_products loop perform public.reconcile_product_fifo(product_id); end loop;
  insert into public.quickbooks_sync_audit(entity_type,entity_id,action) values('invoice',p_order_id,'deleted');
end;
$$;

revoke all on function public.reconcile_product_fifo(text) from public;
revoke all on function public.sync_quickbooks_invoice(jsonb) from public;
revoke all on function public.delete_quickbooks_invoice(text) from public;
grant execute on function public.reconcile_product_fifo(text) to service_role;
grant execute on function public.sync_quickbooks_invoice(jsonb) to service_role;
grant execute on function public.delete_quickbooks_invoice(text) to service_role;

-- Bring any records imported before this migration onto the same allocation model.
do $$
declare product_id text;
begin
  for product_id in select id from public.products loop
    perform public.reconcile_product_fifo(product_id);
  end loop;
end;
$$;
