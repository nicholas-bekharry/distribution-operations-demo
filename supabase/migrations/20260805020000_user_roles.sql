create type public.app_role as enum ('admin', 'sales', 'warehouse');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role public.app_role not null default 'warehouse',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Backfill users created before this migration. They receive the safest role.
insert into public.profiles (id, full_name)
select id, coalesce(raw_user_meta_data ->> 'full_name', '')
from auth.users
on conflict (id) do nothing;

create or replace function public.current_user_role()
returns public.app_role
language sql
stable
security definer set search_path = ''
as $$
  select role from public.profiles where id = auth.uid();
$$;

revoke all on function public.current_user_role() from public;
grant execute on function public.current_user_role() to authenticated;

create policy "users read own profile"
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.current_user_role() = 'admin');
create policy "admins update profiles"
  on public.profiles for update to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Replace broad authenticated access with role-aware policies.
drop policy if exists "authenticated read customers" on public.customers;
drop policy if exists "authenticated read products" on public.products;
drop policy if exists "authenticated read inventory" on public.inventory_lots;
drop policy if exists "authenticated add inventory" on public.inventory_lots;
drop policy if exists "authenticated read orders" on public.orders;
drop policy if exists "authenticated read order items" on public.order_items;
drop policy if exists "authenticated read fifo" on public.fifo_consumptions;
drop policy if exists "authenticated read notes" on public.customer_notes;
drop policy if exists "authenticated add notes" on public.customer_notes;
drop policy if exists "authenticated delete notes" on public.customer_notes;

create policy "role read customers" on public.customers for select to authenticated
  using (public.current_user_role() in ('admin', 'sales'));
create policy "role read products" on public.products for select to authenticated
  using (public.current_user_role() in ('admin', 'sales', 'warehouse'));
create policy "role read inventory" on public.inventory_lots for select to authenticated
  using (public.current_user_role() in ('admin', 'sales', 'warehouse'));
create policy "role add inventory" on public.inventory_lots for insert to authenticated
  with check (public.current_user_role() in ('admin', 'warehouse'));
create policy "role read orders" on public.orders for select to authenticated
  using (public.current_user_role() in ('admin', 'sales'));
create policy "role read order items" on public.order_items for select to authenticated
  using (public.current_user_role() in ('admin', 'sales'));
create policy "admin read fifo" on public.fifo_consumptions for select to authenticated
  using (public.current_user_role() = 'admin');
create policy "role read notes" on public.customer_notes for select to authenticated
  using (public.current_user_role() in ('admin', 'sales'));
create policy "role add notes" on public.customer_notes for insert to authenticated
  with check (public.current_user_role() in ('admin', 'sales'));
create policy "role delete notes" on public.customer_notes for delete to authenticated
  using (public.current_user_role() in ('admin', 'sales'));
