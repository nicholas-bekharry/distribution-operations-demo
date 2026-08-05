create extension if not exists pgcrypto;

create table public.customers (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  location text not null default '',
  email text not null unique,
  phone text not null default '',
  since date not null default current_date,
  created_at timestamptz not null default now()
);

create table public.products (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  sku text not null unique,
  category text not null,
  reorder_point integer not null default 0 check (reorder_point >= 0),
  average_price numeric(12,2) not null default 0 check (average_price >= 0),
  created_at timestamptz not null default now()
);

create table public.inventory_lots (
  id text primary key default gen_random_uuid()::text,
  product_id text not null references public.products(id) on delete restrict,
  purchased_at date not null,
  original_quantity integer not null check (original_quantity > 0),
  remaining_quantity integer not null check (remaining_quantity between 0 and original_quantity),
  unit_cost numeric(12,4) not null check (unit_cost >= 0),
  supplier text not null,
  created_at timestamptz not null default now()
);

create type public.order_status as enum ('Paid', 'Pending', 'Overdue');
create table public.orders (
  id text primary key default gen_random_uuid()::text,
  number text not null unique,
  customer_id text not null references public.customers(id) on delete restrict,
  ordered_at timestamptz not null default now(),
  status public.order_status not null default 'Pending',
  created_at timestamptz not null default now()
);

create table public.order_items (
  id text primary key default gen_random_uuid()::text,
  order_id text not null references public.orders(id) on delete cascade,
  product_id text not null references public.products(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,4) not null check (unit_price >= 0)
);

create table public.fifo_consumptions (
  id text primary key default gen_random_uuid()::text,
  order_item_id text not null references public.order_items(id) on delete cascade,
  inventory_lot_id text not null references public.inventory_lots(id) on delete restrict,
  label text not null,
  quantity integer not null check (quantity > 0),
  unit_cost numeric(12,4) not null check (unit_cost >= 0)
);

create table public.customer_notes (
  id text primary key default gen_random_uuid()::text,
  customer_id text not null references public.customers(id) on delete cascade,
  body text not null check (length(trim(body)) > 0),
  author text not null,
  created_at timestamptz not null default now()
);

create index inventory_lots_product_fifo_idx on public.inventory_lots(product_id, purchased_at) where remaining_quantity > 0;
create index orders_customer_date_idx on public.orders(customer_id, ordered_at desc);
create index order_items_order_idx on public.order_items(order_id);
create index fifo_consumptions_item_idx on public.fifo_consumptions(order_item_id);
create index customer_notes_customer_date_idx on public.customer_notes(customer_id, created_at desc);

alter table public.customers enable row level security;
alter table public.products enable row level security;
alter table public.inventory_lots enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.fifo_consumptions enable row level security;
alter table public.customer_notes enable row level security;

-- This demo has no sign-in screen yet. The publishable client may read business data
-- and use only the two write paths exposed by the current UI.
create policy "public read customers" on public.customers for select to anon, authenticated using (true);
create policy "public read products" on public.products for select to anon, authenticated using (true);
create policy "public read inventory" on public.inventory_lots for select to anon, authenticated using (true);
create policy "public add inventory" on public.inventory_lots for insert to anon, authenticated with check (true);
create policy "public read orders" on public.orders for select to anon, authenticated using (true);
create policy "public read order items" on public.order_items for select to anon, authenticated using (true);
create policy "public read fifo" on public.fifo_consumptions for select to anon, authenticated using (true);
create policy "public read notes" on public.customer_notes for select to anon, authenticated using (true);
create policy "public add notes" on public.customer_notes for insert to anon, authenticated with check (true);
create policy "public delete notes" on public.customer_notes for delete to anon, authenticated using (true);
