-- 015_set_kevord_official_owner.sql
-- Grants primary Owner + Admin role to zainabijaz6633@gmail.com for managing
-- KEVORD Official, Team & Roles, E-Passport requests, and platform settings.

update public.profiles
set
  is_owner = true,
  is_admin = true,
  updated_at = now()
where lower(email) = lower('zainabijaz6633@gmail.com');
