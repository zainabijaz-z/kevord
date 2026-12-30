-- 016_clean_axion_member_and_official_owners.sql
-- 1. Removes the legacy 'Axion Member' default and existing values on public.profiles.
-- 2. Grants permanent read/realtime RLS access on public.passport_requests to the
--    two official Kevord Owner emails even when their visual is_owner badge is off.

alter table public.profiles
  alter column headline set default '';

alter table public.profiles
  alter column passport_role set default '';

update public.profiles
set headline = ''
where lower(trim(coalesce(headline, ''))) = 'axion member';

update public.profiles
set passport_role = ''
where lower(trim(coalesce(passport_role, ''))) = 'axion member';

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
        or lower(coalesce(auth.jwt() ->> 'email', '')) in (
          'zainabijaz6633@gmail.com',
          'aliahmad20091023@gmail.com'
        )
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
