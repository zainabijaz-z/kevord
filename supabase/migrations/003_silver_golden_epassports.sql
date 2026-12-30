-- 003_silver_golden_epassports.sql
-- Supports holding BOTH Silver e-Passport ('talent') and Golden e-Passport ('employer') simultaneously.

alter table public.profiles
  add column if not exists has_silver_passport boolean not null default false;

alter table public.profiles
  add column if not exists has_golden_passport boolean not null default false;

alter table public.profiles
  drop constraint if exists profiles_passport_type_check;

alter table public.profiles
  add constraint profiles_passport_type_check
  check (passport_type in ('talent', 'employer', 'both'));

-- Backfill existing accounts based on current passport_type / verification flags
update public.profiles
set
  has_silver_passport = case
    when passport_type in ('talent', 'both') then true
    when passport_type is null and has_passport = true and is_verified = true then true
    else has_silver_passport
  end,
  has_golden_passport = case
    when passport_type in ('employer', 'both') then true
    else has_golden_passport
  end
where has_passport = true or is_verified = true or passport_type is not null;
