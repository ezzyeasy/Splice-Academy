-- ============================================================================
-- SPLICE ACADEMY (SPAC) — FORUM & NEWS TABLE (`public.community_posts`)
-- Run once in: Supabase Dashboard -> SQL Editor -> New Query
-- Supports News announcements & Forum discussion posts managed from Studio Admin.
-- ============================================================================

create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  post_type text not null default 'news' check (post_type in ('news', 'forum')),
  title text not null,
  tag text not null default 'Update',
  summary text not null,
  body text not null default '',
  author_name text not null default 'Splice Desk',
  external_url text,
  is_pinned boolean not null default false,
  is_published boolean not null default true,
  author_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Fast index for public homepage feed (pinned first, newest first)
create index if not exists idx_community_posts_public_feed
  on public.community_posts (is_pinned desc, created_at desc)
  where is_published = true;

create index if not exists idx_community_posts_type
  on public.community_posts (post_type, created_at desc);

-- Auto-maintain updated_at
create or replace function public.touch_community_posts_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_community_posts_updated_at on public.community_posts;
create trigger trg_community_posts_updated_at
  before update on public.community_posts
  for each row
  execute function public.touch_community_posts_updated_at();

-- Grants & Row Level Security
alter table public.community_posts enable row level security;

revoke all on table public.community_posts from anon, authenticated;
grant select on table public.community_posts to anon, authenticated;
grant insert, update, delete on table public.community_posts to authenticated;

-- Public (anon) can only read published posts (never calls private.is_admin())
drop policy if exists "community_posts_select_anon" on public.community_posts;
create policy "community_posts_select_anon"
  on public.community_posts
  for select
  to anon
  using (is_published = true);

-- Authenticated users read published posts; admins also see drafts
drop policy if exists "community_posts_select_authenticated" on public.community_posts;
create policy "community_posts_select_authenticated"
  on public.community_posts
  for select
  to authenticated
  using (is_published = true or (select private.is_admin()));

-- Admin-only writes
drop policy if exists "community_posts_insert_admin" on public.community_posts;
create policy "community_posts_insert_admin"
  on public.community_posts
  for insert
  to authenticated
  with check ((select private.is_admin()));

drop policy if exists "community_posts_update_admin" on public.community_posts;
create policy "community_posts_update_admin"
  on public.community_posts
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "community_posts_delete_admin" on public.community_posts;
create policy "community_posts_delete_admin"
  on public.community_posts
  for delete
  to authenticated
  using ((select private.is_admin()));

-- Seed starter News & Forum posts if the table is empty
insert into public.community_posts (post_type, title, tag, summary, body, author_name, is_pinned, is_published)
select * from (
  values
    (
      'news',
      'Splice Academy V1 Desk Launch: 9 Sections & Free Asset Vault',
      'Release',
      'All nine studio disciplines, bookmarkable field notes, and the Google Drive Downloadable Assets Vault are now live.',
      'Welcome to the new Splice Academy desk. Every field note is now organized across nine dedicated sections—from Craft & Theory and Cinematography to Creative Code and Practice & Legal.\n\nYou can pin favorite notes inside any section, save notes to your workspace, and pull free LUTs, SFX kits, and storyboard grids straight from the Assets page.',
      'Splice Desk',
      true,
      true
    ),
    (
      'forum',
      'Thread: What color management pipeline are you using for mixed Sony + iPhone shoots?',
      'Workflow',
      'Comparing ACEScct vs. DaVinci Wide Gamut when matching 10-bit S-Log3 A-cam footage with Apple Log B-cam clips.',
      'When cutting commercial or documentary pieces that mix cinema log with phone footage, color consistency can fall apart fast in the shadows.\n\nDrop your favorite CST node order, saturation limiter tricks, or LUT transforms—we are compiling the best studio answers into a new Post & Editing field note.',
      'Post & Color Desk',
      false,
      true
    ),
    (
      'news',
      'Creative Lab Roadmap: Color Randomizer & Spring Curve Tester Up Next',
      'Roadmap',
      'Our interactive browser playground is under construction—starting with a cinema palette generator and CSS/AE easing workbench.',
      'The Creative Lab section is currently in maintenance mode while we build lightweight, zero-bloat tools right inside the site.\n\nFirst up: a cinema/editorial Color Palette Randomizer with live contrast checks and one-click CSS variable export, followed by a side-by-side cubic-bezier & spring tester.',
      'Splice Lab',
      false,
      true
    ),
    (
      'forum',
      'Critique Swap: Share Your 10-Second Motion Loop or Micro-Interaction',
      'Critique',
      'Looking for sharp feedback on pacing, anticipation frames, or hover physics? Post a short clip or prototype link.',
      'Whether it is a kinetic title card in After Effects or a tactile button state in pure CSS, ten seconds is plenty to spot rhythm issues.\n\nTell us what frame rate you targeted and what feel you were aiming for so feedback stays practical and specific.',
      'Motion & Code Desk',
      false,
      true
    )
) as seed(post_type, title, tag, summary, body, author_name, is_pinned, is_published)
where not exists (select 1 from public.community_posts limit 1);
