-- ============================================================================
-- SPLICE ACADEMY (SPAC) — USER SAVED / BOOKMARKED NOTES
-- Run this once in: Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

create table if not exists public.saved_notes (
  user_id uuid not null references auth.users (id) on delete cascade,
  note_id uuid not null references public.notes (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, note_id)
);

-- Indexes for fast "newest saved first" user queries & FK cascades
create index if not exists saved_notes_user_created_idx
  on public.saved_notes (user_id, created_at desc);

create index if not exists saved_notes_note_id_idx
  on public.saved_notes (note_id);

-- Enable Row Level Security & explicit Data API grants
alter table public.saved_notes enable row level security;

revoke all on public.saved_notes from public, anon, authenticated;
grant select, insert, delete on public.saved_notes to authenticated;

-- Users can only view their own saved notes
drop policy if exists "saved_notes_select_own" on public.saved_notes;
create policy "saved_notes_select_own"
  on public.saved_notes
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Users can only save published notes (or any note if admin) under their own user_id
drop policy if exists "saved_notes_insert_own" on public.saved_notes;
create policy "saved_notes_insert_own"
  on public.saved_notes
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.notes n
      where n.id = note_id
        and (n.is_published = true or (select private.is_admin()))
    )
  );

-- Users can only remove their own saved notes
drop policy if exists "saved_notes_delete_own" on public.saved_notes;
create policy "saved_notes_delete_own"
  on public.saved_notes
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
