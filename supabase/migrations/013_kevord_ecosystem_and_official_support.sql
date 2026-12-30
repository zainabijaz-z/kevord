-- Kevord Ecosystem Expansion: Official Platform Page, Support Messaging (RBAC),
-- Marketplace Services/Freelance/Orders, Collaboration Projects, Events,
-- Skill Exchange, Organizations, and Saved Items.
-- Additive migration only: preserves all existing tables and user records.

alter table public.profiles
  add column if not exists staff_role text check (staff_role in ('owner', 'admin', 'support_admin', 'editor'));

alter table public.profiles
  add column if not exists education jsonb not null default '[]'::jsonb;

alter table public.profiles
  add column if not exists portfolio_links jsonb not null default '[]'::jsonb;

-- 1. Official Platform Posts (KEVORD Official)
create table if not exists public.official_posts (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in ('feed', 'updates', 'news', 'events', 'guidelines')),
  title text not null,
  body text not null,
  author_id uuid references public.profiles(id) on delete set null,
  author_name text not null default 'KEVORD Official',
  author_role text not null default 'Official',
  comments_enabled boolean not null default true,
  pinned boolean not null default false,
  event_date text,
  event_location text,
  reactions jsonb not null default '[]'::jsonb,
  comments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_official_posts_section_created
  on public.official_posts(section, created_at desc);

create table if not exists public.official_followers (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 2. Official Support Messaging System (private per user + RBAC staff inbox)
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  user_name text not null,
  user_initials text not null,
  category text not null,
  subject text not null,
  status text not null default 'new' check (status in ('new', 'in_progress', 'resolved', 'archived')),
  assigned_to_id uuid references public.profiles(id) on delete set null,
  assigned_to_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_support_tickets_user_updated
  on public.support_tickets(user_id, updated_at desc);
create index if not exists idx_support_tickets_status_updated
  on public.support_tickets(status, updated_at desc);

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  sender_name text not null,
  sender_role text not null default 'user',
  body text not null,
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_support_messages_ticket_created
  on public.support_messages(ticket_id, created_at asc);

-- 3. Unified Ecosystem Store for Marketplace (freelance, services, orders),
-- Collaboration (projects, invitations, workspace tasks), Events, Skill Exchange,
-- Organizations, and Saved Items (avoids proliferating duplicate tables).
create table if not exists public.ecosystem_records (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in (
    'service',
    'freelance_project',
    'marketplace_order',
    'collab_project',
    'collab_invitation',
    'collab_task',
    'event',
    'skill_exchange',
    'organization',
    'saved_item'
  )),
  owner_id uuid references public.profiles(id) on delete cascade,
  status text not null default 'active',
  title text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ecosystem_records_kind_created
  on public.ecosystem_records(kind, created_at desc);
create index if not exists idx_ecosystem_records_owner_kind
  on public.ecosystem_records(owner_id, kind);
