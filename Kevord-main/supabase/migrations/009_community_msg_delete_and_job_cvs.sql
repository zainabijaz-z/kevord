-- Migration 009: Community message deletion toggle & Job CV applications + hire/reject statuses

alter table public.communities
  add column if not exists allow_message_deletion boolean not null default true;

alter table public.opportunity_applications
  add column if not exists cv_url text,
  add column if not exists cv_name text;

do $$
begin
  alter table public.opportunity_applications
    drop constraint if exists opportunity_applications_status_check;
  alter table public.opportunity_applications
    add constraint opportunity_applications_status_check
    check (status in ('submitted', 'in_progress', 'completed', 'hired', 'rejected'));
exception
  when others then
    null;
end $$;
