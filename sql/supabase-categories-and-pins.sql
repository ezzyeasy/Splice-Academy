-- ============================================================================
-- SPLICE ACADEMY (SPAC) — 9 NOTE CATEGORIES + USER PINNED FEATURED NOTES
-- Run this once in: Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. Expand `public.notes.pillar` to the 9 Splice Academy disciplines
--    and safely migrate any existing 4-pillar rows first.
alter table public.notes
  drop constraint if exists notes_pillar_check;

update public.notes set pillar = 'post-editing'    where pillar = 'video';
update public.notes set pillar = 'creative-code'   where pillar = 'coding';
update public.notes set pillar = 'live-production' where pillar = 'audio';
update public.notes set pillar = 'practice-legal'  where pillar = 'workflow';

alter table public.notes
  add constraint notes_pillar_check check (
    pillar in (
      'craft-theory',
      'cinematography',
      'post-editing',
      'motion-vfx',
      'brand-graphic',
      'creative-code',
      'marketing-strategic',
      'live-production',
      'practice-legal'
    )
  );

-- 2. Optional admin-curated default featured flag on notes
alter table public.notes
  add column if not exists is_featured boolean not null default false;

create index if not exists notes_pillar_featured_idx
  on public.notes (pillar, is_featured desc, published_at desc)
  where is_published = true;

-- 3. Per-user pinned featured notes table (`public.pinned_notes`)
create table if not exists public.pinned_notes (
  user_id uuid not null references auth.users (id) on delete cascade,
  note_id uuid not null references public.notes (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, note_id)
);

create index if not exists pinned_notes_user_created_idx
  on public.pinned_notes (user_id, created_at desc);

create index if not exists pinned_notes_note_id_idx
  on public.pinned_notes (note_id);

alter table public.pinned_notes enable row level security;

revoke all on public.pinned_notes from public, anon, authenticated;
grant select, insert, delete on public.pinned_notes to authenticated;

drop policy if exists "pinned_notes_select_own" on public.pinned_notes;
create policy "pinned_notes_select_own"
  on public.pinned_notes
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "pinned_notes_insert_own" on public.pinned_notes;
create policy "pinned_notes_insert_own"
  on public.pinned_notes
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

drop policy if exists "pinned_notes_delete_own" on public.pinned_notes;
create policy "pinned_notes_delete_own"
  on public.pinned_notes
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 4. Seed starter notes across the new categories (safe to re-run)
insert into public.notes (
  code, slug, title, pillar, summary, read_time_minutes,
  blocks, card_style, is_published, is_featured, published_at
) values
(
  'SPAC-015',
  'rhythm-contrast-visual-storytelling',
  'Rhythm, Contrast & Eye-Trace in Screen Storytelling',
  'craft-theory',
  'How tension, negative space, and visual rhythm hold attention before a single effect is added.',
  9,
  '[
    {"type":"heading","timecode":"01","text":"Eye-Trace Continuity"},
    {"type":"text","text":"Before cutting from shot A to shot B, map where the viewer''s eyes rest in the last six frames. Place your next focal point inside that exact quadrant so the cut feels invisible."},
    {"type":"callout","text":"Rule of thumb: stillness creates momentum. Hold one beat longer before a high-energy cut so the impact actually lands."}
  ]'::jsonb,
  'paper', true, true, now()
),
(
  'SPAC-016',
  'exposure-slog3-false-color-guide',
  'Exposing 10-Bit Log Footage with False Color & Waveforms',
  'cinematography',
  'Practical exposure targets for skin tones, highlight roll-off, and clean shadows on mirrorless cinema bodies.',
  11,
  '[
    {"type":"heading","timecode":"00:00","text":"Protect Highlights, Feed Shadows"},
    {"type":"text","text":"In S-Log3, middle grey sits around 41 IRE. Exposing skin tones roughly +1 stop over nominal keeps shadow noise floor clean when brought down in DaVinci Resolve."},
    {"type":"code","lang":"spec · exposure cheat sheet","code":"Middle Grey (18%) : 41 IRE\nSkin Tones        : 52 - 58 IRE (Pink/Green on False Color)\nHighlight Clip    : 94 IRE"}
  ]'::jsonb,
  'dark', true, true, now()
),
(
  'SPAC-017',
  'spring-curves-after-effects-graph-editor',
  'Natural Spring Overshoot in After Effects Graph Editor',
  'motion-vfx',
  'Ditch linear keyframes: sculpt physical inertia and clean follow-through in the Speed Graph.',
  8,
  '[
    {"type":"heading","timecode":"01","text":"Asymmetric Velocity"},
    {"type":"text","text":"Start fast out of the gate and spend 70% of the duration settling gently into rest. That single change makes typography and UI motion feel hand-crafted."},
    {"type":"code","lang":"js · ae overshoot expression","code":"amp = 0.04; freq = 2.4; decay = 5.5;\nn = nearestKey(time).index;\nif (key(n).time > time) n--;\nt = time - key(n).time;\nvalue + velocityAtTime(key(n).time - 0.001) * amp * Math.sin(freq * t * 2 * Math.PI) / Math.exp(decay * t);"}
  ]'::jsonb,
  'berry', true, true, now()
),
(
  'SPAC-018',
  'swiss-grid-systems-editorial-identity',
  'Building Tactile Brand Systems from a 4-Color Hierarchy',
  'brand-graphic',
  'How disciplined color ratios, tight display tracking, and hairline grids give studio brands unmistakable character.',
  7,
  '[
    {"type":"heading","timecode":"01","text":"The 40 / 30 / 20 / 10 Ratio"},
    {"type":"text","text":"A bold palette stays readable when one neutral surface carries the room and accent hues play distinct roles instead of competing for attention everywhere."},
    {"type":"callout","text":"Test every logo lockup in pure monochrome first—if the silhouette holds without color, the color version will sing."}
  ]'::jsonb,
  'paper', true, true, now()
),
(
  'SPAC-019',
  'creative-brief-positioning-hooks',
  'Structuring Creative Hooks for Short-Form & Launch Reels',
  'marketing-strategic',
  'A repeatable 3-beat framing structure for the first 4 seconds of any product launch film or creator breakdown.',
  6,
  '[
    {"type":"heading","timecode":"00:00","text":"Show the Payoff Before the Setup"},
    {"type":"text","text":"Open on the finished frame, live interaction, or sonic hit—then rewind and show how you built it. Viewers stay when they already know the destination is worth it."}
  ]'::jsonb,
  'dark', true, true, now()
),
(
  'SPAC-020',
  'freelance-licensing-mit-editorial-rights',
  'Dual Licensing: MIT Code Snippets vs. Proprietary Media',
  'practice-legal',
  'How creative studios share open-source frontend code while protecting original film captures, LUTs, and brand art.',
  8,
  '[
    {"type":"heading","timecode":"01","text":"Separate Code from Media"},
    {"type":"text","text":"State clearly in your footer and repository license that raw scripts and components are MIT-licensed, while essays, video captures, and bespoke diagrams remain All Rights Reserved."},
    {"type":"callout","text":"Always keep raw camera masters, signed talent releases, and music cue sheets in a dated project archive folder."}
  ]'::jsonb,
  'dark', true, true, now()
)
on conflict (slug) do nothing;
