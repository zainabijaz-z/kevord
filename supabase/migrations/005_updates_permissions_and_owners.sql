-- 005_updates_permissions_and_owners.sql
-- Adds per-owner Updates permission controls and protects permanent primary owner
-- Ali Ahmad (aliahmad20091023@gmail.com). Zero plaintext passwords stored here.

create table if not exists public.site_updates_access (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  can_manage_updates boolean not null default false,
  granted_by_email text,
  updated_at timestamptz not null default now()
);

alter table public.site_updates_access enable row level security;

drop policy if exists "Owners can read updates access list" on public.site_updates_access;
create policy "Owners can read updates access list"
  on public.site_updates_access for select
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_owner = true
    )
  );

-- Ensure Ali Ahmad always keeps Owner badge if present in public.profiles
update public.profiles
set
  is_owner = true,
  is_admin = true,
  is_verified = true,
  has_passport = true,
  updated_at = now()
where lower(email) = 'aliahmad20091023@gmail.com';

-- Prevent removing Owner badge from Ali Ahmad
create or replace function public.protect_primary_owner_ali_ahmad()
returns trigger
language plpgsql
as $$
begin
  if lower(old.email) = 'aliahmad20091023@gmail.com' then
    new.is_owner := true;
    new.is_admin := true;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_primary_owner_ali_ahmad on public.profiles;
create trigger trg_protect_primary_owner_ali_ahmad
  before update on public.profiles
  for each row
  execute function public.protect_primary_owner_ali_ahmad();

create or replace function public.prevent_delete_primary_owner_ali_ahmad()
returns trigger
language plpgsql
as $$
begin
  if lower(old.email) = 'aliahmad20091023@gmail.com' then
    raise exception 'Primary Owner Ali Ahmad cannot be deleted.';
  end if;
  return old;
end;
$$;

drop trigger if exists trg_prevent_delete_primary_owner_ali_ahmad on public.profiles;
create trigger trg_prevent_delete_primary_owner_ali_ahmad
  before delete on public.profiles
  for each row
  execute function public.prevent_delete_primary_owner_ali_ahmad();
