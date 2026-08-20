-- QuickBooks TxnDate is a calendar date without a timezone. Older n8n
-- normalizers convert it to midnight UTC, which renders as the preceding date
-- in America/Toronto. Normalize QBO invoice midnights to noon UTC at the
-- database boundary so every current or older workflow writes safe dates.

create or replace function public.normalize_quickbooks_invoice_ordered_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.id like 'qbo:invoice:%'
     and (new.ordered_at at time zone 'UTC')::time = time '00:00:00'
  then
    new.ordered_at := (
      (new.ordered_at at time zone 'UTC')::date + time '12:00:00'
    ) at time zone 'UTC';
  end if;

  return new;
end;
$$;

drop trigger if exists normalize_qbo_invoice_ordered_at on public.orders;
create trigger normalize_qbo_invoice_ordered_at
before insert or update of ordered_at on public.orders
for each row
execute function public.normalize_quickbooks_invoice_ordered_at();

-- Repair invoices already imported by the old midnight-UTC normalizer.
update public.orders
set ordered_at = (
  (ordered_at at time zone 'UTC')::date + time '12:00:00'
) at time zone 'UTC'
where id like 'qbo:invoice:%'
  and (ordered_at at time zone 'UTC')::time = time '00:00:00';

revoke all on function public.normalize_quickbooks_invoice_ordered_at() from public;
