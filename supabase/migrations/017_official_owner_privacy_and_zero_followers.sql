-- 017_official_owner_privacy_and_zero_followers.sql
-- Removes the visual is_owner badge flag from the two official Kevord owner
-- accounts so Owner role is shown only on the KEVORD Official page.
-- Full owner permissions remain active via email checks in RLS and backend APIs.

update public.profiles
set
  is_owner = false,
  updated_at = now()
where lower(email) in (
  'zainabijaz6633@gmail.com',
  'aliahmad20091023@gmail.com'
);

-- Reset KEVORD Official follower table so counts reflect only real new follows.
do $$
begin
  if to_regclass('public.official_followers') is not null then
    delete from public.official_followers;
  end if;
end $$;

