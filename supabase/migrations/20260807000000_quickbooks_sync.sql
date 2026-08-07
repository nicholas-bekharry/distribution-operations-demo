-- QuickBooks synchronization metadata, durable queue, and atomic business operations.
alter table public.customers drop constraint if exists customers_email_key;
alter table public.products drop constraint if exists products_sku_key;

alter table public.customers
  add column active boolean not null default true,
  add column deleted_at timestamptz,
  add column qbo_updated_at timestamptz,
  add column qbo_sync_token text;
alter table public.products
  add column active boolean not null default true,
  add column deleted_at timestamptz,
  add column qbo_updated_at timestamptz,
  add column qbo_sync_token text;
alter table public.orders
  add column deleted_at timestamptz,
  add column qbo_updated_at timestamptz,
  add column qbo_sync_token text;
alter table public.inventory_lots
  add column active boolean not null default true,
  add column deleted_at timestamptz,
  add column qbo_purchase_id text,
  add column qbo_updated_at timestamptz,
  add column qbo_sync_token text;

create index customers_active_idx on public.customers(active) where active;
create index products_active_idx on public.products(active) where active;
create index inventory_lots_active_fifo_idx on public.inventory_lots(product_id, purchased_at) where active and remaining_quantity > 0;
create index inventory_lots_qbo_purchase_idx on public.inventory_lots(qbo_purchase_id) where qbo_purchase_id is not null;

create table public.quickbooks_sync_events (
  id uuid primary key default gen_random_uuid(),
  event_id text not null unique,
  realm_id text not null,
  entity_type text not null,
  quickbooks_id text not null,
  operation text not null,
  event_time timestamptz not null,
  status text not null default 'pending' check (status in ('pending','processing','completed','failed')),
  attempts integer not null default 0,
  error_message text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index quickbooks_sync_events_work_idx on public.quickbooks_sync_events(status, event_time);

create table public.quickbooks_sync_state (
  entity_type text primary key,
  last_successful_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create table public.quickbooks_sync_audit (
  id bigint generated always as identity primary key,
  entity_type text not null,
  entity_id text not null,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.quickbooks_sync_events enable row level security;
alter table public.quickbooks_sync_state enable row level security;
alter table public.quickbooks_sync_audit enable row level security;

create or replace function public.claim_quickbooks_sync_event()
returns setof public.quickbooks_sync_events
language plpgsql security definer set search_path = public
as $$
begin
  return query
  update public.quickbooks_sync_events e set status='processing', attempts=e.attempts+1, error_message=null
  where e.id = (
    select id from public.quickbooks_sync_events
    where status in ('pending','failed') and attempts < 5
    order by event_time, created_at for update skip locked limit 1
  ) returning e.*;
end;
$$;

create or replace function public.finish_quickbooks_sync_event(p_id uuid, p_error text default null)
returns void language sql security definer set search_path = public
as $$
  update public.quickbooks_sync_events
  set status=case when p_error is null then 'completed' else 'failed' end,
      error_message=p_error, processed_at=case when p_error is null then now() else null end
  where id=p_id;
$$;

create or replace function public.sync_quickbooks_customer(p_data jsonb)
returns void language plpgsql security definer set search_path = public
as $$
begin
  insert into public.customers(id,name,location,email,phone,since,active,deleted_at,qbo_updated_at,qbo_sync_token)
  values (p_data->>'id',p_data->>'name',coalesce(p_data->>'location',''),p_data->>'email',coalesce(p_data->>'phone',''),
    coalesce((p_data->>'since')::date,current_date),coalesce((p_data->>'active')::boolean,true),
    (p_data->>'deleted_at')::timestamptz,(p_data->>'qbo_updated_at')::timestamptz,p_data->>'qbo_sync_token')
  on conflict(id) do update set name=excluded.name,location=excluded.location,email=excluded.email,phone=excluded.phone,
    since=excluded.since,active=excluded.active,deleted_at=excluded.deleted_at,qbo_updated_at=excluded.qbo_updated_at,qbo_sync_token=excluded.qbo_sync_token
  where customers.qbo_updated_at is null or excluded.qbo_updated_at is null or excluded.qbo_updated_at >= customers.qbo_updated_at;
end;
$$;

create or replace function public.sync_quickbooks_product(p_data jsonb)
returns void language plpgsql security definer set search_path = public
as $$
begin
  insert into public.products(id,name,sku,category,reorder_point,average_price,active,deleted_at,qbo_updated_at,qbo_sync_token)
  values (p_data->>'id',p_data->>'name',p_data->>'sku',p_data->>'category',coalesce((p_data->>'reorder_point')::integer,0),
    coalesce((p_data->>'average_price')::numeric,0),coalesce((p_data->>'active')::boolean,true),
    (p_data->>'deleted_at')::timestamptz,(p_data->>'qbo_updated_at')::timestamptz,p_data->>'qbo_sync_token')
  on conflict(id) do update set name=excluded.name,sku=excluded.sku,category=excluded.category,reorder_point=excluded.reorder_point,
    average_price=excluded.average_price,active=excluded.active,deleted_at=excluded.deleted_at,qbo_updated_at=excluded.qbo_updated_at,qbo_sync_token=excluded.qbo_sync_token
  where products.qbo_updated_at is null or excluded.qbo_updated_at is null or excluded.qbo_updated_at >= products.qbo_updated_at;
end;
$$;

create or replace function public.sync_quickbooks_purchase_lot(p_data jsonb)
returns void language plpgsql security definer set search_path = public
as $$
declare old_lot public.inventory_lots%rowtype; consumed integer;
begin
  select * into old_lot from public.inventory_lots where id=p_data->>'id' for update;
  select coalesce(sum(quantity),0)::integer into consumed from public.fifo_consumptions where inventory_lot_id=p_data->>'id';
  if found and consumed > 0 and old_lot.product_id <> p_data->>'product_id' then raise exception 'Cannot change product on a consumed lot'; end if;
  if (p_data->>'original_quantity')::integer < consumed then raise exception 'Purchase quantity is below % consumed units', consumed; end if;
  insert into public.inventory_lots(id,product_id,purchased_at,original_quantity,remaining_quantity,unit_cost,supplier,active,deleted_at,qbo_purchase_id,qbo_updated_at,qbo_sync_token)
  values (p_data->>'id',p_data->>'product_id',(p_data->>'purchased_at')::date,(p_data->>'original_quantity')::integer,
    (p_data->>'original_quantity')::integer-consumed,(p_data->>'unit_cost')::numeric,p_data->>'supplier',true,null,
    p_data->>'qbo_purchase_id',(p_data->>'qbo_updated_at')::timestamptz,p_data->>'qbo_sync_token')
  on conflict(id) do update set product_id=excluded.product_id,purchased_at=excluded.purchased_at,original_quantity=excluded.original_quantity,
    remaining_quantity=excluded.remaining_quantity,unit_cost=excluded.unit_cost,supplier=excluded.supplier,active=true,deleted_at=null,
    qbo_purchase_id=excluded.qbo_purchase_id,qbo_updated_at=excluded.qbo_updated_at,qbo_sync_token=excluded.qbo_sync_token
  where inventory_lots.qbo_updated_at is null or excluded.qbo_updated_at is null or excluded.qbo_updated_at >= inventory_lots.qbo_updated_at;
  update public.fifo_consumptions set unit_cost=(p_data->>'unit_cost')::numeric where inventory_lot_id=p_data->>'id';
end;
$$;

create or replace function public.sync_quickbooks_invoice(p_data jsonb)
returns void language plpgsql security definer set search_path = public
as $$
declare item jsonb; lot record; needed integer; take_qty integer; item_id text;
begin
  -- Undo prior allocation before replacing an edited invoice.
  update public.inventory_lots l set remaining_quantity=least(l.original_quantity,l.remaining_quantity+x.qty)
  from (select fc.inventory_lot_id,sum(fc.quantity)::integer qty from public.fifo_consumptions fc
    join public.order_items oi on oi.id=fc.order_item_id where oi.order_id=p_data->>'id' group by fc.inventory_lot_id) x
  where l.id=x.inventory_lot_id;
  delete from public.order_items where order_id=p_data->>'id';

  insert into public.orders(id,number,customer_id,ordered_at,status,deleted_at,qbo_updated_at,qbo_sync_token)
  values(p_data->>'id',p_data->>'number',p_data->>'customer_id',(p_data->>'ordered_at')::timestamptz,
    (p_data->>'status')::public.order_status,null,(p_data->>'qbo_updated_at')::timestamptz,p_data->>'qbo_sync_token')
  on conflict(id) do update set number=excluded.number,customer_id=excluded.customer_id,ordered_at=excluded.ordered_at,status=excluded.status,
    deleted_at=null,qbo_updated_at=excluded.qbo_updated_at,qbo_sync_token=excluded.qbo_sync_token;

  for item in select * from jsonb_array_elements(coalesce(p_data->'line_items','[]'::jsonb)) loop
    item_id:=item->>'id'; needed:=(item->>'quantity')::integer;
    insert into public.order_items(id,order_id,product_id,quantity,unit_price)
    values(item_id,p_data->>'id',item->>'product_id',needed,(item->>'unit_price')::numeric);
    for lot in select * from public.inventory_lots where product_id=item->>'product_id' and active and remaining_quantity>0 order by purchased_at,id for update loop
      exit when needed<=0; take_qty:=least(needed,lot.remaining_quantity);
      insert into public.fifo_consumptions(order_item_id,inventory_lot_id,label,quantity,unit_cost)
      values(item_id,lot.id,'QuickBooks FIFO · '||lot.purchased_at,take_qty,lot.unit_cost);
      update public.inventory_lots set remaining_quantity=remaining_quantity-take_qty where id=lot.id;
      needed:=needed-take_qty;
    end loop;
    if needed>0 then insert into public.quickbooks_sync_audit(entity_type,entity_id,action,detail)
      values('invoice',p_data->>'id','insufficient_fifo_stock',jsonb_build_object('order_item_id',item_id,'unallocated_quantity',needed)); end if;
  end loop;
end;
$$;

create or replace function public.delete_quickbooks_invoice(p_order_id text)
returns void language plpgsql security definer set search_path = public
as $$
begin
  update public.inventory_lots l set remaining_quantity=least(l.original_quantity,l.remaining_quantity+x.qty)
  from (select fc.inventory_lot_id,sum(fc.quantity)::integer qty from public.fifo_consumptions fc
    join public.order_items oi on oi.id=fc.order_item_id where oi.order_id=p_order_id group by fc.inventory_lot_id) x
  where l.id=x.inventory_lot_id;
  delete from public.orders where id=p_order_id;
  insert into public.quickbooks_sync_audit(entity_type,entity_id,action) values('invoice',p_order_id,'deleted');
end;
$$;

create or replace function public.delete_quickbooks_purchase(p_purchase_id text)
returns void language plpgsql security definer set search_path = public
as $$
begin
  update public.inventory_lots l set active=false,deleted_at=now(),remaining_quantity=0
  where qbo_purchase_id=p_purchase_id;
  insert into public.quickbooks_sync_audit(entity_type,entity_id,action,detail)
  values('purchase',p_purchase_id,'deleted_requires_fifo_review',jsonb_build_object('message','Re-run affected invoices chronologically'));
end;
$$;

revoke all on function public.claim_quickbooks_sync_event() from public;
revoke all on function public.finish_quickbooks_sync_event(uuid,text) from public;
revoke all on function public.sync_quickbooks_customer(jsonb) from public;
revoke all on function public.sync_quickbooks_product(jsonb) from public;
revoke all on function public.sync_quickbooks_purchase_lot(jsonb) from public;
revoke all on function public.sync_quickbooks_invoice(jsonb) from public;
revoke all on function public.delete_quickbooks_invoice(text) from public;
revoke all on function public.delete_quickbooks_purchase(text) from public;
grant execute on function public.claim_quickbooks_sync_event() to service_role;
grant execute on function public.finish_quickbooks_sync_event(uuid,text) to service_role;
grant execute on function public.sync_quickbooks_customer(jsonb) to service_role;
grant execute on function public.sync_quickbooks_product(jsonb) to service_role;
grant execute on function public.sync_quickbooks_purchase_lot(jsonb) to service_role;
grant execute on function public.sync_quickbooks_invoice(jsonb) to service_role;
grant execute on function public.delete_quickbooks_invoice(text) to service_role;
grant execute on function public.delete_quickbooks_purchase(text) to service_role;
