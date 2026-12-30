-- 014_admin_as_owner_and_requests_rls.sql
-- Ensures is_admin and is_manager exist on public.profiles and grants
-- Owner, Manager, and Admin accounts read/realtime access to passport_requests.

alter table public.profiles
  add column if not exists is_admin boolean not null default false;

alter table public.profiles
  add column if not exists is_manager boolean not null default false;

create index if not exists idx_profiles_is_admin
  on public.profiles (is_admin)
  where is_admin = true;

do $$
begin
  if to_regclass('public.passport_requests') is not null then
    drop policy if exists "Requester or owner can read passport requests" on public.passport_requests;
    drop policy if exists "Requester, owner, or manager can read passport requests" on public.passport_requests;
    drop policy if exists "Requester, owner, manager, or admin can read passport requests" on public.passport_requests;

    create policy "Requester, owner, manager, or admin can read passport requests"
      on public.passport_requests for select
      using (
        auth.uid() = requester_id
        or exists (
          select 1 from public.profiles p
          where p.id = auth.uid()
            and (
              coalesce(p.is_owner, false) = true
              or coalesce(p.is_manager, false) = true
              or coalesce(p.is_admin, false) = true
            )
        )
      );
  end if;
end $$;
