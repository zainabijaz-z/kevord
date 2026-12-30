-- 002_dual_epassport_and_requests.sql
-- Adds dual e-Passport types ('talent' = Standard e-Passport, 'employer' = Hiring e-Passport),
-- owner-saved Raast number, and the manual owner-approved e-Passport request workflow table.

alter table public.profiles
  add column if not exists passport_type text
    check (passport_type in ('talent', 'employer'));

alter table public.profiles
  add column if not exists raast_number text;

-- Backfill existing verified e-Passport holders to Standard ('talent') if unset
update public.profiles
set passport_type = 'talent'
where has_passport = true
  and is_verified = true
  and passport_type is null;

create table if not exists public.passport_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  requester_name text not null,
  requester_initials text not null default 'U',
  requester_email text,
  passport_type text not null check (passport_type in ('talent', 'employer')),
  amount_pkr numeric not null check (amount_pkr > 0),
  status text not null default 'requested'
    check (status in ('requested', 'pending', 'payment_submitted', 'confirmed', 'rejected')),
  accepted_by_owner_id uuid references public.profiles(id) on delete set null,
  accepted_by_owner_name text,
  accepted_at timestamptz,
  raast_number text,
  raast_qr_url text,
  payer_account_name text,
  payer_account_number text,
  payment_submitted_at timestamptz,
  confirmed_by_owner_id uuid references public.profiles(id) on delete set null,
  confirmed_by_owner_name text,
  confirmed_at timestamptz,
  issued_passport_id text,
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_passport_requests_requester
  on public.passport_requests (requester_id, created_at desc);

create index if not exists idx_passport_requests_status
  on public.passport_requests (status, created_at desc);

alter table public.passport_requests enable row level security;

drop policy if exists "Requester or owner can read passport requests" on public.passport_requests;
create policy "Requester or owner can read passport requests"
  on public.passport_requests for select
  using (
    auth.uid() = requester_id
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_owner = true
    )
  );
