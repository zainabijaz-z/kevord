-- 004_site_updates_and_github.sql
-- Immutable website Updates history, live feature state, scheduled rollouts,
-- and server-side encrypted multi-account GitHub OAuth connections.

create table if not exists public.site_update_history (
  id uuid primary key default gen_random_uuid(),
  version_label text not null,
  title text not null,
  summary text not null default '',
  event_type text not null default 'snapshot'
    check (
      event_type in (
        'baseline_snapshot',
        'snapshot',
        'go_live',
        'rollback',
        'merge',
        'github_combine',
        'scheduled_live',
        'schedule_cancelled'
      )
    ),
  status text not null default 'archived'
    check (status in ('live', 'scheduled', 'applied', 'cancelled', 'archived')),
  is_live boolean not null default false,
  owner_id uuid references public.profiles(id) on delete set null,
  owner_name text not null default 'Owner',
  owner_avatar_url text,
  config_snapshot jsonb not null default '{}'::jsonb,
  files_changed jsonb not null default '[]'::jsonb,
  file_manifest jsonb not null default '[]'::jsonb,
  merged_from jsonb not null default '[]'::jsonb,
  github_meta jsonb,
  schedule_meta jsonb,
  audit_log jsonb not null default '[]'::jsonb,
  scheduled_for_utc timestamptz,
  executed_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by_owner_id uuid references public.profiles(id) on delete set null,
  cancelled_by_owner_name text,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_site_update_history_created
  on public.site_update_history (created_at desc);

create index if not exists idx_site_update_history_status
  on public.site_update_history (status, scheduled_for_utc asc);

create table if not exists public.site_live_state (
  id text primary key default 'primary',
  active_history_id uuid references public.site_update_history(id) on delete restrict,
  version_label text not null default 'v1.0.0',
  config jsonb not null default '{}'::jsonb,
  activated_by_owner_id uuid references public.profiles(id) on delete set null,
  activated_by_owner_name text not null default 'System',
  activated_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.github_connections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete cascade,
  github_user_id text not null,
  login text not null,
  display_name text not null default '',
  avatar_url text,
  html_url text,
  scope text not null default 'repo read:user',
  encrypted_token text not null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, github_user_id)
);

-- Enforce permanent immutable history: block DELETE on site_update_history
create or replace function public.prevent_site_update_history_delete()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Website update history is immutable and cannot be deleted.';
end;
$$;

drop trigger if exists trg_prevent_site_update_history_delete on public.site_update_history;
create trigger trg_prevent_site_update_history_delete
  before delete on public.site_update_history
  for each row
  execute function public.prevent_site_update_history_delete();

alter table public.site_update_history enable row level security;
alter table public.site_live_state enable row level security;
alter table public.github_connections enable row level security;

drop policy if exists "Owners can read site update history" on public.site_update_history;
create policy "Owners can read site update history"
  on public.site_update_history for select
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_owner = true
    )
  );

drop policy if exists "Anyone can read active site live state" on public.site_live_state;
create policy "Anyone can read active site live state"
  on public.site_live_state for select
  using (true);

drop policy if exists "Owners can read own github connections metadata" on public.github_connections;
create policy "Owners can read own github connections metadata"
  on public.github_connections for select
  using (
    auth.uid() = owner_id
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_owner = true
    )
  );
