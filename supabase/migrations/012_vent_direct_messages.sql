-- 012_vent_direct_messages.sql
-- Adds direct messaging table for the right-sidebar Vent chat between supporters.

create table if not exists public.vent_messages (
  id uuid primary key default gen_random_uuid(),
  thread_key text not null,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  text text not null default '',
  deleted_for_everyone boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_vent_messages_thread_created
  on public.vent_messages (thread_key, created_at asc);

create index if not exists idx_vent_messages_recipient_created
  on public.vent_messages (recipient_id, created_at desc);

alter table public.vent_messages enable row level security;

drop policy if exists "Users can read their own vent messages" on public.vent_messages;
create policy "Users can read their own vent messages"
  on public.vent_messages for select
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

drop policy if exists "Users can send vent messages as themselves" on public.vent_messages;
create policy "Users can send vent messages as themselves"
  on public.vent_messages for insert
  with check (auth.uid() = sender_id and sender_id <> recipient_id);

drop policy if exists "Senders can delete their own vent messages" on public.vent_messages;
create policy "Senders can delete their own vent messages"
  on public.vent_messages for update
  using (auth.uid() = sender_id)
  with check (auth.uid() = sender_id);
