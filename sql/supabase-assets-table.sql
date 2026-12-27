-- ============================================================================
-- SPLICE ACADEMY (SPAC) — DOWNLOADABLE ASSETS TABLE (GOOGLE DRIVE VAULT)
-- Supports featured homepage pinning (`is_featured`) & admin-only writes.
-- Safe to run fresh OR on an existing `public.assets` table.
-- ============================================================================

create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'LUTs',
  file_type text not null default 'ZIP',
  file_size text,
  description text not null,
  drive_url text not null,
  is_published boolean not null default true,
  is_featured boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Safe column add if `public.assets` already existed before this update
alter table public.assets
  add column if not exists is_featured boolean not null default false;

create index if not exists assets_published_created_idx
  on public.assets (is_featured desc, created_at desc)
  where is_published = true;

create index if not exists assets_created_by_idx on public.assets (created_by);

create or replace function private.touch_assets_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists assets_touch_updated_at on public.assets;
create trigger assets_touch_updated_at
  before update on public.assets
  for each row
  execute function private.touch_assets_updated_at();

alter table public.assets enable row level security;

revoke all on public.assets from public, anon, authenticated;
grant select on public.assets to anon, authenticated;
grant insert, update, delete on public.assets to authenticated;

drop policy if exists "assets_select_published_anon" on public.assets;
create policy "assets_select_published_anon"
  on public.assets
  for select
  to anon
  using (is_published = true);

drop policy if exists "assets_select_published_or_admin" on public.assets;
create policy "assets_select_published_or_admin"
  on public.assets
  for select
  to authenticated
  using (is_published = true or (select private.is_admin()));

drop policy if exists "assets_insert_admin" on public.assets;
create policy "assets_insert_admin"
  on public.assets
  for insert
  to authenticated
  with check ((select private.is_admin()));

drop policy if exists "assets_update_admin" on public.assets;
create policy "assets_update_admin"
  on public.assets
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "assets_delete_admin" on public.assets;
create policy "assets_delete_admin"
  on public.assets
  for delete
  to authenticated
  using ((select private.is_admin()));

-- Seed 3 starter featured packs if table is empty
insert into public.assets (
  title, category, file_type, file_size, description, drive_url, is_published, is_featured
)
select * from (values
  (
    'S-Log3 → Rec.709 Base LUT Pack',
    'LUTs',
    'CUBE / ZIP',
    '14 MB',
    'Three clean technical conversion LUTs plus a subtle film-print split-tone curve tuned for mirrorless 10-bit log footage.',
    'https://drive.google.com',
    true,
    true
  ),
  (
    'Tactile UI & Edit Bay SFX Kit',
    'SFX & Audio',
    'WAV · 48kHz',
    '38 MB',
    '42 crisp film-splice clicks, analog fader ticks, camera shutters, and subtle room-tone loops mastered to -14 LUFS.',
    'https://drive.google.com',
    true,
    true
  ),
  (
    'Editorial Swiss Grid & Storyboard Deck',
    'Templates',
    'FIG / PDF',
    '19 MB',
    'Printable shot-list sheets, 16:9 storyboard frames, and 12-column web layout grids ready to duplicate.',
    'https://drive.google.com',
    true,
    true
  )
) as seed(title, category, file_type, file_size, description, drive_url, is_published, is_featured)
where not exists (select 1 from public.assets limit 1);
