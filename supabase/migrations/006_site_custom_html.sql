-- 006_site_custom_html.sql
-- Stores uploaded .html override pages shown exclusively to non-owner users
-- (users without the Owner badge). Owners always keep full access to Kevord.

create table if not exists public.site_custom_html_pages (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 2097152),
  sha256 text not null,
  html_content text not null,
  uploaded_by_owner_id uuid references public.profiles(id) on delete set null,
  uploaded_by_owner_name text not null default 'Owner',
  created_at timestamptz not null default now()
);

create index if not exists idx_site_custom_html_pages_created
  on public.site_custom_html_pages (created_at desc);

alter table public.site_custom_html_pages enable row level security;

-- Lock table down to server-side service role access only so unpublished HTML
-- cannot be read or modified directly by browser clients.
drop policy if exists "Owners can read custom html pages metadata" on public.site_custom_html_pages;
create policy "Owners can read custom html pages metadata"
  on public.site_custom_html_pages for select
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_owner = true
    )
  );

-- Extend immutable site_update_history event_type check constraint
alter table public.site_update_history
  drop constraint if exists site_update_history_event_type_check;

alter table public.site_update_history
  add constraint site_update_history_event_type_check
  check (
    event_type in (
      'baseline_snapshot',
      'snapshot',
      'go_live',
      'rollback',
      'merge',
      'github_combine',
      'scheduled_live',
      'schedule_cancelled',
      'custom_html',
      'custom_html_disabled'
    )
  );
