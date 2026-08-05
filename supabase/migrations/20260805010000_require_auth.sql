-- The application now requires a Supabase Auth session. Remove the anonymous
-- bootstrap policies and replace them with authenticated-only access.
drop policy if exists "public read customers" on public.customers;
drop policy if exists "public read products" on public.products;
drop policy if exists "public read inventory" on public.inventory_lots;
drop policy if exists "public add inventory" on public.inventory_lots;
drop policy if exists "public read orders" on public.orders;
drop policy if exists "public read order items" on public.order_items;
drop policy if exists "public read fifo" on public.fifo_consumptions;
drop policy if exists "public read notes" on public.customer_notes;
drop policy if exists "public add notes" on public.customer_notes;
drop policy if exists "public delete notes" on public.customer_notes;

create policy "authenticated read customers" on public.customers for select to authenticated using (true);
create policy "authenticated read products" on public.products for select to authenticated using (true);
create policy "authenticated read inventory" on public.inventory_lots for select to authenticated using (true);
create policy "authenticated add inventory" on public.inventory_lots for insert to authenticated with check (true);
create policy "authenticated read orders" on public.orders for select to authenticated using (true);
create policy "authenticated read order items" on public.order_items for select to authenticated using (true);
create policy "authenticated read fifo" on public.fifo_consumptions for select to authenticated using (true);
create policy "authenticated read notes" on public.customer_notes for select to authenticated using (true);
create policy "authenticated add notes" on public.customer_notes for insert to authenticated with check (true);
create policy "authenticated delete notes" on public.customer_notes for delete to authenticated using (true);
