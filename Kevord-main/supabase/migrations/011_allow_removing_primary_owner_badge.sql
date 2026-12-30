-- 011_allow_removing_primary_owner_badge.sql
-- Removes the trigger that forced is_owner = true and is_admin = true on updates
-- for aliahmad20091023@gmail.com so the Owner badge can be explicitly removed.

drop trigger if exists trg_protect_primary_owner_ali_ahmad on public.profiles;
drop function if exists public.protect_primary_owner_ali_ahmad();
