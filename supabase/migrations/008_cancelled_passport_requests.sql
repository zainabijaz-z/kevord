-- 008_cancelled_passport_requests.sql
-- Allows 'cancelled' status in public.passport_requests so Owners and Managers
-- can explicitly cancel pending or unpaid E-Passport requests.

alter table public.passport_requests
  drop constraint if exists passport_requests_status_check;

alter table public.passport_requests
  add constraint passport_requests_status_check
  check (status in ('requested', 'pending', 'payment_submitted', 'confirmed', 'rejected', 'cancelled'));
