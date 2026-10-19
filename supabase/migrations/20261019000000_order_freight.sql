-- Outbound freight is owned by the application and survives invoice line rebuilds.
create table public.order_freight (
  order_id text primary key references public.orders(id) on delete cascade,
  cost numeric(12,2) not null check (cost >= 0)
);
alter table public.order_freight enable row level security;
create policy "admins manage order freight" on public.order_freight
  for all to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');
