-- 007_manager_badge.sql
-- Adds the Manager badge (is_manager) to public.profiles so Managers can
-- view and process E-Passport requests alongside Owners (without Updates or
-- account deletion access).

alter table public.profiles
  add column if not exists is_manager boolean not null default false;

create index if not exists idx_profiles_is_manager
  on public.profiles (is_manager)
  where is_manager = true;

-- Allow Managers as well as Owners (and the requester) to read passport_requests
do $$
begin
  if to_regclass('public.passport_requests') is not null then
    drop policy if exists "Requester or owner can read passport requests" on public.passport_requests;
    drop policy if exists "Requester, owner, or manager can read passport requests" on public.passport_requests;
    create policy "Requester, owner, or manager can read passport requests"
      on public.passport_requests for select
      using (
        auth.uid() = requester_id
        or exists (
          select 1 from public.profiles p
          where p.id = auth.uid()
            and (p.is_owner = true or p.is_manager = true)
        )
      );
  end if;
end $$;

-- Grant Manager badge to Zainab Ijaz if her profile exists
update public.profiles
set
  is_manager = true,
  updated_at = now()
where lower(email) = 'zainabijaz6633@gmail.com';

