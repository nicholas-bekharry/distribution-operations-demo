-- Purchase and Bill records do not control application-owned inventory.
-- Retire already queued records and prevent them from being claimed again.
update public.quickbooks_sync_events
set status = 'completed',
    error_message = 'Ignored: inventory purchases are application-owned',
    processed_at = now()
where lower(entity_type) in ('purchase', 'bill')
  and status in ('pending', 'processing', 'failed');

create or replace function public.claim_quickbooks_sync_event()
returns setof public.quickbooks_sync_events
language plpgsql security definer set search_path = public
as $$
begin
  return query
  update public.quickbooks_sync_events e
  set status = 'processing', attempts = e.attempts + 1, error_message = null
  where e.id = (
    select id
    from public.quickbooks_sync_events
    where status in ('pending', 'failed')
      and attempts < 5
      and lower(entity_type) in ('customer', 'item', 'invoice')
    order by event_time, created_at
    for update skip locked
    limit 1
  )
  returning e.*;
end;
$$;
