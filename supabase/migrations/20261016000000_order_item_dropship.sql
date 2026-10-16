-- Track direct-to-customer supplier fulfillment separately from inventory.
-- Each invoice line can have one dropship allocation; the remaining quantity
-- continues to be costed through FIFO.
create table public.order_item_dropships (
  order_item_id text primary key references public.order_items(id) on delete cascade,
  supplier text not null check (length(trim(supplier)) >= 2),
  quantity integer not null check (quantity > 0),
  unit_cost numeric(12,4) not null check (unit_cost >= 0),
  fulfilled_at date not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

alter table public.order_item_dropships enable row level security;
create policy "admin read dropship allocations"
  on public.order_item_dropships for select to authenticated
  using (public.current_user_role() = 'admin');

create or replace function public.set_order_item_dropship(
  p_order_item_id text,
  p_supplier text,
  p_quantity integer,
  p_unit_cost numeric,
  p_fulfilled_at date
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  item public.order_items%rowtype;
  product_id text;
begin
  if public.current_user_role() is distinct from 'admin' then
    raise exception 'Only administrators can update dropship costs';
  end if;

  select * into item from public.order_items where id = p_order_item_id for update;
  if not found then raise exception 'Order item not found'; end if;
  product_id := item.product_id;

  if coalesce(p_quantity, 0) = 0 then
    delete from public.order_item_dropships where order_item_id = p_order_item_id;
  else
    if p_quantity < 0 or p_quantity > item.quantity then
      raise exception 'Dropship quantity must be between 1 and the order quantity (%)', item.quantity;
    end if;
    if length(trim(coalesce(p_supplier, ''))) < 2 then raise exception 'Supplier is required'; end if;
    if p_unit_cost is null or p_unit_cost < 0 then raise exception 'Unit cost cannot be negative'; end if;
    if p_fulfilled_at is null then raise exception 'Fulfillment date is required'; end if;

    insert into public.order_item_dropships(order_item_id, supplier, quantity, unit_cost, fulfilled_at, updated_at, updated_by)
    values (p_order_item_id, trim(p_supplier), p_quantity, p_unit_cost, p_fulfilled_at, now(), auth.uid())
    on conflict (order_item_id) do update set
      supplier = excluded.supplier,
      quantity = excluded.quantity,
      unit_cost = excluded.unit_cost,
      fulfilled_at = excluded.fulfilled_at,
      updated_at = now(),
      updated_by = auth.uid();
  end if;

  perform public.reconcile_product_fifo(product_id);
  insert into public.quickbooks_sync_audit(entity_type, entity_id, action, detail)
  values ('invoice_line', p_order_item_id,
    case when coalesce(p_quantity, 0) = 0 then 'dropship_removed' else 'dropship_updated' end,
    jsonb_build_object('quantity', coalesce(p_quantity, 0), 'supplier', p_supplier, 'unit_cost', p_unit_cost, 'fulfilled_at', p_fulfilled_at));
end;
$$;

revoke all on function public.set_order_item_dropship(text,text,integer,numeric,date) from public;
grant execute on function public.set_order_item_dropship(text,text,integer,numeric,date) to authenticated;

-- Rebuild FIFO while excluding units that are fulfilled directly by a supplier.
create or replace function public.reconcile_product_fifo(p_product_id text)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  sale record;
  lot record;
  needed integer;
  take_qty integer;
  total_unallocated integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_product_id, 0));
  perform 1 from public.inventory_lots where product_id = p_product_id for update;

  update public.inventory_lots
  set remaining_quantity = case when active and qbo_purchase_id is null then original_quantity else 0 end
  where product_id = p_product_id;

  delete from public.fifo_consumptions fc
  using public.order_items oi
  where fc.order_item_id = oi.id and oi.product_id = p_product_id;

  for sale in
    select oi.id, oi.quantity - coalesce(d.quantity, 0) as quantity, o.ordered_at
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    left join public.order_item_dropships d on d.order_item_id = oi.id
    where oi.product_id = p_product_id and o.deleted_at is null
      and oi.quantity - coalesce(d.quantity, 0) > 0
    order by o.ordered_at, oi.id
  loop
    needed := sale.quantity;
    for lot in
      select * from public.inventory_lots
      where product_id = p_product_id and active and qbo_purchase_id is null
        and remaining_quantity > 0 and purchased_at <= sale.ordered_at::date
      order by purchased_at, id
      for update
    loop
      exit when needed <= 0;
      take_qty := least(needed, lot.remaining_quantity);
      insert into public.fifo_consumptions(order_item_id, inventory_lot_id, label, quantity, unit_cost)
      values (sale.id, lot.id, 'FIFO · ' || lot.purchased_at, take_qty, lot.unit_cost);
      update public.inventory_lots set remaining_quantity = remaining_quantity - take_qty where id = lot.id;
      needed := needed - take_qty;
    end loop;
    total_unallocated := total_unallocated + needed;
  end loop;
  return total_unallocated;
end;
$$;

revoke all on function public.reconcile_product_fifo(text) from public;
grant execute on function public.reconcile_product_fifo(text) to service_role;

-- Preserve matching invoice line IDs during QuickBooks updates so local
-- dropship allocations survive an invoice refresh. Removed invoice lines still
-- cascade-delete their local fulfillment records.
create or replace function public.sync_quickbooks_invoice(p_data jsonb)
returns void language plpgsql security definer set search_path = public
as $$
declare
  item jsonb;
  product_id text;
  affected_products text[] := array[]::text[];
begin
  select coalesce(array_agg(distinct oi.product_id), array[]::text[]) into affected_products
  from public.order_items oi where oi.order_id = p_data->>'id';

  if exists (
    select 1
    from jsonb_array_elements(coalesce(p_data->'line_items', '[]'::jsonb)) incoming
    join public.order_item_dropships d on d.order_item_id = incoming->>'id'
    where coalesce((incoming->>'quantity')::integer, 0) < d.quantity
  ) then
    raise exception 'Invoice quantity is below its dropship allocation; update the dropship quantity before syncing this invoice';
  end if;

  insert into public.orders(id, number, customer_id, ordered_at, status, deleted_at, qbo_updated_at, qbo_sync_token)
  values (p_data->>'id', p_data->>'number', p_data->>'customer_id', (p_data->>'ordered_at')::timestamptz,
    (p_data->>'status')::public.order_status, null, (p_data->>'qbo_updated_at')::timestamptz, p_data->>'qbo_sync_token')
  on conflict (id) do update set number = excluded.number, customer_id = excluded.customer_id,
    ordered_at = excluded.ordered_at, status = excluded.status, deleted_at = null,
    qbo_updated_at = excluded.qbo_updated_at, qbo_sync_token = excluded.qbo_sync_token;

  for item in select * from jsonb_array_elements(coalesce(p_data->'line_items', '[]'::jsonb)) loop
    product_id := item->>'product_id';
    insert into public.order_items(id, order_id, product_id, quantity, unit_price)
    values (item->>'id', p_data->>'id', product_id, (item->>'quantity')::integer, (item->>'unit_price')::numeric)
    on conflict (id) do update set order_id = excluded.order_id, product_id = excluded.product_id,
      quantity = excluded.quantity, unit_price = excluded.unit_price;
    if not product_id = any(affected_products) then affected_products := array_append(affected_products, product_id); end if;
  end loop;

  delete from public.order_items oi
  where oi.order_id = p_data->>'id'
    and not exists (
      select 1 from jsonb_array_elements(coalesce(p_data->'line_items', '[]'::jsonb)) incoming
      where incoming->>'id' = oi.id
    );

  foreach product_id in array affected_products loop
    perform public.reconcile_product_fifo(product_id);
  end loop;
end;
$$;

revoke all on function public.sync_quickbooks_invoice(jsonb) from public;
grant execute on function public.sync_quickbooks_invoice(jsonb) to service_role;

notify pgrst, 'reload schema';
