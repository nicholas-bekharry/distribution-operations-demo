-- Revenue is visible to authenticated sales users, but FIFO unit costs are not.
-- Expose only the allocated quantity needed to exclude unallocated sales from revenue.
create or replace function public.get_fifo_allocated_quantities()
returns table(order_item_id uuid, quantity bigint)
language sql
stable
security definer
set search_path = public
as $$
  select fc.order_item_id, sum(fc.quantity)::bigint
  from public.fifo_consumptions fc
  join public.order_items oi on oi.id = fc.order_item_id
  join public.orders o on o.id = oi.order_id
  where o.deleted_at is null
  group by fc.order_item_id;
$$;

revoke all on function public.get_fifo_allocated_quantities() from public;
grant execute on function public.get_fifo_allocated_quantities() to authenticated;
