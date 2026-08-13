-- QuickBooks Item.QtyOnHand is the sole source for displayed stock levels.
-- FIFO lots remain a cost-allocation read model and are not user-editable.
alter table public.products
  add column quantity_on_hand numeric(14,4) not null default 0;

create or replace function public.sync_quickbooks_product(p_data jsonb)
returns void language plpgsql security definer set search_path = public
as $$
begin
  insert into public.products(
    id,name,description,sku,category,quantity_on_hand,reorder_point,average_price,
    active,deleted_at,qbo_updated_at,qbo_sync_token
  )
  values (
    p_data->>'id',p_data->>'name',coalesce(p_data->>'description',''),p_data->>'sku',p_data->>'category',
    coalesce((p_data->>'quantity_on_hand')::numeric,0),coalesce((p_data->>'reorder_point')::integer,0),
    coalesce((p_data->>'average_price')::numeric,0),coalesce((p_data->>'active')::boolean,true),
    (p_data->>'deleted_at')::timestamptz,(p_data->>'qbo_updated_at')::timestamptz,p_data->>'qbo_sync_token'
  )
  on conflict(id) do update set
    name=excluded.name,description=excluded.description,sku=excluded.sku,category=excluded.category,
    quantity_on_hand=excluded.quantity_on_hand,reorder_point=excluded.reorder_point,
    average_price=excluded.average_price,active=excluded.active,deleted_at=excluded.deleted_at,
    qbo_updated_at=excluded.qbo_updated_at,qbo_sync_token=excluded.qbo_sync_token
  where products.qbo_updated_at is null
    or excluded.qbo_updated_at is null
    or excluded.qbo_updated_at >= products.qbo_updated_at;
end;
$$;

drop policy if exists "authenticated add inventory" on public.inventory_lots;
revoke all on function public.update_inventory_purchase(text,text,text,date,integer,numeric) from authenticated;
revoke all on function public.delete_inventory_purchase(text) from authenticated;
revoke all on function public.sync_quickbooks_product(jsonb) from public;
grant execute on function public.sync_quickbooks_product(jsonb) to service_role;
