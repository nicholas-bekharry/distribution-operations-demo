alter table public.profiles
  add column fiscal_year_start date not null default date '2026-08-17';

create or replace function public.set_fiscal_year_start(p_start date)
returns date
language sql
security definer
set search_path = public
as $$
  update public.profiles
  set fiscal_year_start = p_start, updated_at = now()
  where id = auth.uid()
  returning fiscal_year_start;
$$;

grant execute on function public.set_fiscal_year_start(date) to authenticated;
