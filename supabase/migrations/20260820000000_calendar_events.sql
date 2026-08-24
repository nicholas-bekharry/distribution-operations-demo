create type public.calendar_event_kind as enum ('meeting', 'deadline');

create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (length(trim(title)) > 0),
  kind public.calendar_event_kind not null default 'meeting',
  starts_at timestamptz not null,
  notes text not null default '',
  notify_minutes_before integer check (notify_minutes_before is null or notify_minutes_before >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index calendar_events_user_start_idx on public.calendar_events(user_id, starts_at);
alter table public.calendar_events enable row level security;
create policy "users read own calendar events" on public.calendar_events for select to authenticated using (user_id = auth.uid());
create policy "users add own calendar events" on public.calendar_events for insert to authenticated with check (user_id = auth.uid());
create policy "users update own calendar events" on public.calendar_events for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "users delete own calendar events" on public.calendar_events for delete to authenticated using (user_id = auth.uid());
