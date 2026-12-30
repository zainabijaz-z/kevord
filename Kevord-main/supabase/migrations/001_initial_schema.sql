-- Axion Platform PostgreSQL Schema (Zero Seed Data - Empty Initial State)
-- Run this script once inside your Supabase Project -> SQL Editor.

create extension if not exists pgcrypto;

-- 1. Profiles & e-Passport Identity
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  first_name text not null,
  full_name text not null,
  initials text not null,
  headline text not null default 'Axion Member',
  passport_role text not null default 'Axion Member',
  location text not null default '',
  about text not null default '',
  avatar_url text,
  banner_url text,
  has_passport boolean not null default false,
  is_verified boolean not null default false,
  is_admin boolean not null default false,
  is_instructor boolean not null default false,
  is_owner boolean not null default false,
  passport_id text unique,
  badge text not null default 'none' check (badge in ('none', 'available', 'hiring')),
  last_seen_at timestamptz default now(),
  learning_streak_days integer not null default 0,
  scores jsonb not null default '[{"label":"Frontend","value":0},{"label":"Systems","value":0},{"label":"Cloud","value":0}]'::jsonb,
  experience jsonb not null default '[]'::jsonb,
  skills jsonb not null default '[]'::jsonb,
  certificates jsonb not null default '[]'::jsonb,
  projects jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Assign Passport No. strictly when verified (has_passport = true and is_verified = true)
create or replace function public.enforce_profile_passport_rules()
returns trigger
language plpgsql
as $$
declare
  v_generated_id text;
begin
  if coalesce(new.has_passport, false) and coalesce(new.is_verified, false) then
    new.has_passport := true;
    new.is_verified := true;
    if new.passport_id is null or new.passport_id = '' then
      loop
        v_generated_id :=
          chr(65 + floor(random() * 26)::int) ||
          chr(65 + floor(random() * 26)::int) ||
          chr(65 + floor(random() * 26)::int) ||
          chr(65 + floor(random() * 26)::int) ||
          '-' ||
          lpad(floor(random() * 1000000)::int::text, 6, '0');
        exit when not exists (select 1 from public.profiles p where p.passport_id = v_generated_id);
      end loop;
      new.passport_id := v_generated_id;
    end if;
  else
    new.has_passport := false;
    new.is_verified := false;
    new.passport_id := null;
    if new.badge in ('available', 'hiring') and not coalesce(new.is_owner, false) and not coalesce(new.is_admin, false) then
      raise exception 'An active e-Passport is required to use Available or Hiring status.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_enforce_profile_passport_rules on public.profiles;
create trigger trg_enforce_profile_passport_rules
before insert or update on public.profiles
for each row execute function public.enforce_profile_passport_rules();

-- 2. User Preferences & 2FA Flag
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email_digest boolean not null default true,
  live_session_reminders boolean not null default true,
  job_match_alerts boolean not null default true,
  public_passport boolean not null default true,
  open_to_recruiters boolean not null default true,
  two_factor_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 3. Server-Only Encrypted TOTP Secrets (Google Authenticator 2FA)
-- No client-side RLS policies are created on this table; accessed exclusively by server service role.
create table if not exists public.user_totp_secrets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  encrypted_secret text not null,
  is_confirmed boolean not null default false,
  last_verified_step bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Billing Wallet & Immutable Transactions Ledger
create table if not exists public.wallet_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  total_earnings numeric(12,2) not null default 0,
  available_balance numeric(12,2) not null default 0 check (available_balance >= 0),
  pending_balance numeric(12,2) not null default 0 check (pending_balance >= 0),
  payout_methods jsonb not null default '["JazzCash", "Bank Transfer (ACH)", "PayPal", "Wise"]'::jsonb,
  selected_payout_method text not null default 'JazzCash',
  updated_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('deposit', 'withdrawal', 'passport_purchase', 'earning', 'course_purchase')),
  description text not null,
  amount numeric(12,2) not null,
  created_at timestamptz not null default now()
);

-- Backend JazzCash Treasury Account Ledger (server-managed via service role)
-- Records every deposit, purchase, and withdrawal routed through the platform JazzCash account.
-- user_id uses ON DELETE SET NULL so financial audit history remains intact if a user deletes their account.
create table if not exists public.treasury_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('deposit', 'withdrawal', 'passport_purchase', 'course_purchase')),
  direction text not null check (direction in ('inflow', 'outflow')),
  amount_usd numeric(12,2) not null check (amount_usd >= 0),
  amount_pkr numeric(14,2) not null default 0 check (amount_pkr >= 0),
  reference_id text not null,
  counterparty_account text,
  counterparty_name text,
  external_tid text,
  payment_method text not null default 'JazzCash',
  description text not null,
  created_at timestamptz not null default now()
);

-- 5. Home Feed Posts, Likes & Nested Comments
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  tag text not null check (tag in ('News', 'Tip', 'Question', 'Achievement', 'Guide')),
  body text not null,
  media_type text check (media_type in ('image', 'video')),
  media_url text,
  media_name text,
  shares_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.comment_likes (
  comment_id uuid not null references public.post_comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (comment_id, user_id)
);

create table if not exists public.comment_replies (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.post_comments(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  reply_to_author_id uuid references public.profiles(id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.reply_likes (
  reply_id uuid not null references public.comment_replies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (reply_id, user_id)
);

-- 6. Communities & Live Chat
create table if not exists public.communities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  initials text not null,
  category text not null default 'General',
  description text not null default '',
  avatar_url text,
  banner_url text,
  shade_variant smallint not null default 0,
  invite_only boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.community_members (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (community_id, user_id)
);

create table if not exists public.community_messages (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

-- 7. Courses & Enrollments
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  instructor text not null,
  category text not null check (category in ('Frontend', 'Cloud', 'Security', 'Systems')),
  level text not null check (level in ('Beginner', 'Intermediate', 'Advanced')),
  total_seats integer default null check (total_seats is null or total_seats > 0),
  seats_left integer default null check (seats_left is null or seats_left >= 0),
  price numeric(10,2) not null default 0 check (price >= 0),
  meeting_link text,
  banner_url text,
  shade_variant smallint not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.course_enrollments (
  course_id uuid not null references public.courses(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  primary key (course_id, user_id)
);

-- 8. Opportunities & Verified Applications
create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  posted_by_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  company text not null,
  country text not null,
  rate_label text not null,
  is_remote boolean not null default true,
  pricing_type text not null check (pricing_type in ('Fixed price', 'Hourly')),
  duration text,
  experience_level text,
  description text,
  responsibilities jsonb not null default '[]'::jsonb,
  requirements jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.opportunity_applications (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  cover_note text,
  status text not null default 'submitted' check (status in ('submitted', 'in_progress', 'completed')),
  created_at timestamptz not null default now(),
  unique (opportunity_id, applicant_id)
);

-- 9. Bidirectional Supporter Requests (Pending incoming / Sent outgoing / Accepted)
create table if not exists public.supporter_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create unique index if not exists idx_supporter_pair_unique
  on public.supporter_requests (least(sender_id, recipient_id), greatest(sender_id, recipient_id));

-- 10. Notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  title text not null,
  target_tab text not null default 'home',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- Auto-bootstrap profile, settings, and empty wallet on new Supabase Auth user signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_first_name text;
  v_initials text;
  v_location text;
  v_parts text[];
begin
  v_full_name := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1));
  v_parts := regexp_split_to_array(v_full_name, '\s+');
  v_first_name := coalesce(v_parts[1], v_full_name);
  if array_length(v_parts, 1) >= 2 then
    v_initials := upper(substr(v_parts[1], 1, 1) || substr(v_parts[2], 1, 1));
  else
    v_initials := upper(substr(v_full_name, 1, 2));
  end if;
  v_location := coalesce(trim(new.raw_user_meta_data->>'location'), '');

  insert into public.profiles (
    id, email, first_name, full_name, initials, location, has_passport, is_verified, passport_id, badge
  ) values (
    new.id, new.email, v_first_name, v_full_name, v_initials, v_location, false, false, null, 'none'
  ) on conflict (id) do nothing;

  insert into public.user_settings (user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.wallet_accounts (user_id) values (new.id) on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Atomic Server-Called Billing RPCs
create or replace function public.billing_deposit(p_user_id uuid, p_amount numeric)
returns public.wallet_accounts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet public.wallet_accounts;
begin
  if p_amount <= 0 then
    raise exception 'Deposit amount must be positive';
  end if;

  insert into public.wallet_accounts (user_id) values (p_user_id) on conflict (user_id) do nothing;

  update public.wallet_accounts
  set available_balance = available_balance + p_amount,
      updated_at = now()
  where user_id = p_user_id
  returning * into v_wallet;

  insert into public.transactions (user_id, kind, description, amount)
  values (p_user_id, 'deposit', 'Wallet deposit', p_amount);

  return v_wallet;
end;
$$;

create or replace function public.billing_withdraw(p_user_id uuid, p_amount numeric, p_method text)
returns public.wallet_accounts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet public.wallet_accounts;
begin
  if p_amount <= 0 then
    raise exception 'Withdrawal amount must be positive';
  end if;

  select * into v_wallet from public.wallet_accounts where user_id = p_user_id for update;
  if not found or v_wallet.available_balance < p_amount then
    raise exception 'Insufficient available balance';
  end if;

  update public.wallet_accounts
  set available_balance = available_balance - p_amount,
      updated_at = now()
  where user_id = p_user_id
  returning * into v_wallet;

  insert into public.transactions (user_id, kind, description, amount)
  values (p_user_id, 'withdrawal', 'Withdrawal to ' || coalesce(nullif(trim(p_method), ''), v_wallet.selected_payout_method), -p_amount);

  return v_wallet;
end;
$$;

create or replace function public.billing_purchase_passport(p_user_id uuid, p_price numeric)
returns table (passport_id text, available_balance numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet public.wallet_accounts;
  v_profile public.profiles;
  v_new_passport_id text;
  v_remaining_balance numeric;
begin
  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Profile not found';
  end if;
  if v_profile.has_passport then
    raise exception 'e-Passport is already active on this account';
  end if;

  select * into v_wallet from public.wallet_accounts where user_id = p_user_id for update;
  if not found or v_wallet.available_balance < p_price then
    raise exception 'Insufficient available balance to purchase e-Passport';
  end if;

  loop
    v_new_passport_id :=
      chr(65 + floor(random() * 26)::int) ||
      chr(65 + floor(random() * 26)::int) ||
      chr(65 + floor(random() * 26)::int) ||
      chr(65 + floor(random() * 26)::int) ||
      '-' ||
      lpad(floor(random() * 1000000)::int::text, 6, '0');
    exit when not exists (select 1 from public.profiles p where p.passport_id = v_new_passport_id);
  end loop;

  update public.wallet_accounts wa
  set available_balance = wa.available_balance - p_price,
      updated_at = now()
  where wa.user_id = p_user_id
  returning wa.available_balance into v_remaining_balance;

  update public.profiles
  set has_passport = true,
      is_verified = true,
      passport_id = v_new_passport_id,
      updated_at = now()
  where id = p_user_id;

  insert into public.transactions (user_id, kind, description, amount)
  values (p_user_id, 'passport_purchase', 'Verified e-Passport activation (' || v_new_passport_id || ')', -p_price);

  insert into public.notifications (user_id, actor_id, title, target_tab)
  values (p_user_id, p_user_id, 'Your e-Passport ' || v_new_passport_id || ' is now verified', 'profile');

  passport_id := v_new_passport_id;
  available_balance := v_remaining_balance;
  return next;
end;
$$;

-- Atomic One-Time Paid Course Enrollment
create or replace function public.toggle_course_enrollment(p_course_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_exists boolean;
  v_seats integer;
  v_total integer;
  v_creator uuid;
  v_price numeric;
  v_title text;
  v_wallet public.wallet_accounts;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select creator_id, total_seats, seats_left, coalesce(price, 0), title
    into v_creator, v_total, v_seats, v_price, v_title
    from public.courses
    where id = p_course_id
    for update;
  if not found then
    raise exception 'Course not found';
  end if;

  if v_creator = v_user_id then
    raise exception 'Course creators cannot enroll in their own course';
  end if;

  select exists(
    select 1 from public.course_enrollments
    where course_id = p_course_id and user_id = v_user_id
  ) into v_exists;

  if v_exists then
    raise exception 'You are already enrolled in this course. Enrollment is one-time';
  end if;

  if v_seats is not null and v_seats <= 0 then
    raise exception 'No seats remaining in this course';
  end if;

  if v_price > 0 then
    insert into public.wallet_accounts (user_id) values (v_user_id) on conflict (user_id) do nothing;
    select * into v_wallet from public.wallet_accounts where user_id = v_user_id for update;
    if not found or v_wallet.available_balance < v_price then
      raise exception 'Insufficient available balance to enroll in this course';
    end if;

    update public.wallet_accounts
    set available_balance = available_balance - v_price,
        updated_at = now()
    where user_id = v_user_id;

    insert into public.transactions (user_id, kind, description, amount)
    values (v_user_id, 'course_purchase', 'Course enrollment: ' || v_title, -v_price);
  end if;

  insert into public.course_enrollments (course_id, user_id) values (p_course_id, v_user_id);
  if v_seats is not null then
    update public.courses set seats_left = v_seats - 1 where id = p_course_id;
  end if;
  return true;
end;
$$;

-- Enable Row Level Security Across All Tables
alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.user_totp_secrets enable row level security;
alter table public.wallet_accounts enable row level security;
alter table public.transactions enable row level security;
alter table public.treasury_ledger enable row level security;
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.comment_likes enable row level security;
alter table public.comment_replies enable row level security;
alter table public.reply_likes enable row level security;
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.community_messages enable row level security;
alter table public.courses enable row level security;
alter table public.course_enrollments enable row level security;
alter table public.opportunities enable row level security;
alter table public.opportunity_applications enable row level security;
alter table public.supporter_requests enable row level security;
alter table public.notifications enable row level security;

-- RLS Policies
create policy "Public read profiles" on public.profiles for select to authenticated using (true);
create policy "Users update own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

create policy "Users read own settings" on public.user_settings for select to authenticated using (auth.uid() = user_id);
create policy "Users update own settings" on public.user_settings for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users read own wallet" on public.wallet_accounts for select to authenticated using (auth.uid() = user_id);
create policy "Users update payout selection" on public.wallet_accounts for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users read own transactions" on public.transactions for select to authenticated using (auth.uid() = user_id);

create policy "Authenticated read posts" on public.posts for select to authenticated using (true);
create policy "Authenticated create posts" on public.posts for insert to authenticated with check (auth.uid() = author_id);
create policy "Authors delete own posts" on public.posts for delete to authenticated using (auth.uid() = author_id);

create policy "Authenticated read post_likes" on public.post_likes for select to authenticated using (true);
create policy "Users toggle own post_likes" on public.post_likes for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Authenticated read comments" on public.post_comments for select to authenticated using (true);
create policy "Users create comments" on public.post_comments for insert to authenticated with check (auth.uid() = author_id);
create policy "Authors delete own comments" on public.post_comments for delete to authenticated using (auth.uid() = author_id);

create policy "Authenticated read comment_likes" on public.comment_likes for select to authenticated using (true);
create policy "Users toggle comment_likes" on public.comment_likes for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Authenticated read replies" on public.comment_replies for select to authenticated using (true);
create policy "Users create replies" on public.comment_replies for insert to authenticated with check (auth.uid() = author_id);

create policy "Authenticated read reply_likes" on public.reply_likes for select to authenticated using (true);
create policy "Users toggle reply_likes" on public.reply_likes for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Authenticated read communities" on public.communities for select to authenticated using (true);
create policy "Users create communities" on public.communities for insert to authenticated with check (auth.uid() = owner_id);
create policy "Owners update communities" on public.communities for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy "Owners delete communities" on public.communities for delete to authenticated using (auth.uid() = owner_id);

create policy "Authenticated read community_members" on public.community_members for select to authenticated using (true);
create policy "Users join public or owner adds members" on public.community_members for insert to authenticated
  with check (
    auth.uid() = user_id
    or exists (select 1 from public.communities c where c.id = community_id and c.owner_id = auth.uid())
  );
create policy "Members leave or owners remove" on public.community_members for delete to authenticated
  using (
    auth.uid() = user_id
    or exists (select 1 from public.communities c where c.id = community_id and c.owner_id = auth.uid())
  );

create policy "Members read community_messages" on public.community_messages for select to authenticated
  using (exists (select 1 from public.community_members m where m.community_id = community_messages.community_id and m.user_id = auth.uid()));
create policy "Members send community_messages" on public.community_messages for insert to authenticated
  with check (
    auth.uid() = sender_id
    and exists (select 1 from public.community_members m where m.community_id = community_messages.community_id and m.user_id = auth.uid())
  );

create policy "Authenticated read courses" on public.courses for select to authenticated using (true);
create policy "Users create courses" on public.courses for insert to authenticated
  with check (
    auth.uid() = creator_id
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and (p.is_owner = true or p.is_instructor = true)
        and p.has_passport = true
        and p.is_verified = true
    )
  );
create policy "Authenticated read enrollments" on public.course_enrollments for select to authenticated using (auth.uid() = user_id);

create policy "Authenticated read opportunities" on public.opportunities for select to authenticated using (true);
create policy "Users create opportunities" on public.opportunities for insert to authenticated with check (auth.uid() = posted_by_id);
create policy "Owners delete opportunities" on public.opportunities for delete to authenticated using (auth.uid() = posted_by_id);

create policy "Applicants and posters read applications" on public.opportunity_applications for select to authenticated
  using (
    auth.uid() = applicant_id
    or exists (select 1 from public.opportunities o where o.id = opportunity_id and o.posted_by_id = auth.uid())
  );
create policy "Verified passport holders apply" on public.opportunity_applications for insert to authenticated
  with check (
    auth.uid() = applicant_id
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.has_passport = true and p.is_verified = true)
  );

create policy "Users read own supporter_requests" on public.supporter_requests for select to authenticated
  using (auth.uid() = sender_id or auth.uid() = recipient_id);
create policy "Users send supporter_requests" on public.supporter_requests for insert to authenticated
  with check (auth.uid() = sender_id);
create policy "Recipients update supporter_requests" on public.supporter_requests for update to authenticated
  using (auth.uid() = recipient_id);
create policy "Participants delete supporter_requests" on public.supporter_requests for delete to authenticated
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

create policy "Users read own notifications" on public.notifications for select to authenticated using (auth.uid() = user_id);
create policy "Users mark own notifications read" on public.notifications for update to authenticated using (auth.uid() = user_id);

-- Media Storage Bucket
insert into storage.buckets (id, name, public)
values ('axion-media', 'axion-media', true)
on conflict (id) do nothing;

drop policy if exists "Public read axion-media" on storage.objects;
create policy "Public read axion-media"
  on storage.objects for select
  using (bucket_id = 'axion-media');

drop policy if exists "Users upload own axion-media" on storage.objects;
create policy "Users upload own axion-media"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'axion-media' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users delete own axion-media" on storage.objects;
create policy "Users delete own axion-media"
  on storage.objects for delete to authenticated
  using (bucket_id = 'axion-media' and (storage.foldername(name))[1] = auth.uid()::text);

-- Realtime Subscriptions (includes child/interaction tables for real-time cascading deletes)
alter publication supabase_realtime add table public.profiles;
alter publication supabase_realtime add table public.posts;
alter publication supabase_realtime add table public.post_likes;
alter publication supabase_realtime add table public.post_comments;
alter publication supabase_realtime add table public.comment_likes;
alter publication supabase_realtime add table public.comment_replies;
alter publication supabase_realtime add table public.reply_likes;
alter publication supabase_realtime add table public.communities;
alter publication supabase_realtime add table public.community_members;
alter publication supabase_realtime add table public.community_messages;
alter publication supabase_realtime add table public.courses;
alter publication supabase_realtime add table public.course_enrollments;
alter publication supabase_realtime add table public.opportunities;
alter publication supabase_realtime add table public.opportunity_applications;
alter publication supabase_realtime add table public.supporter_requests;
alter publication supabase_realtime add table public.notifications;
