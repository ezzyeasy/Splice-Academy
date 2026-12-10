-- ============================================================================
-- SPLICE ACADEMY (SPAC) — NOTES CMS TABLE, RLS POLICIES & INITIAL SEED
-- Prerequisite: run `supabase-profiles-role.sql` first so `private.is_admin()` exists.
-- Run this in: Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. Notes table (mirrors Master Project Documentation V2 schema + studio card styles)
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  slug text not null unique,
  title text not null,
  pillar text not null check (pillar in ('video', 'coding', 'audio', 'workflow')),
  summary text not null,
  read_time_minutes integer not null default 5 check (read_time_minutes > 0),
  steps jsonb not null default '[]'::jsonb,
  code_lang text,
  code_snippet text,
  video_url text,
  card_style text not null default 'dark' check (card_style in ('dark', 'paper', 'berry')),
  is_published boolean not null default false,
  published_at timestamptz,
  author_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Indexes for fast public feed & filtered queries
create index if not exists notes_published_feed_idx
  on public.notes (published_at desc, created_at desc)
  where is_published = true;

create index if not exists notes_pillar_idx on public.notes (pillar);
create index if not exists notes_author_id_idx on public.notes (author_id);

-- 3. Automatic updated_at & published_at maintenance
create or replace function private.touch_notes_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if new.is_published = true and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists notes_touch_timestamps on public.notes;
create trigger notes_touch_timestamps
  before insert or update on public.notes
  for each row
  execute function private.touch_notes_timestamps();

-- 4. Enable Row Level Security & explicit Data API grants
alter table public.notes enable row level security;

revoke all on public.notes from public, anon, authenticated;
grant select on public.notes to anon, authenticated;
grant insert, update, delete on public.notes to authenticated;

-- 5. RLS Policies
-- Public visitors (anon): read published notes only
drop policy if exists "notes_select_published_anon" on public.notes;
create policy "notes_select_published_anon"
  on public.notes
  for select
  to anon
  using (is_published = true);

-- Signed-in users: read published notes, or ALL notes (including drafts) if admin
drop policy if exists "notes_select_published_or_admin" on public.notes;
create policy "notes_select_published_or_admin"
  on public.notes
  for select
  to authenticated
  using (is_published = true or (select private.is_admin()));

-- Admin-only writes (database-enforced via private.is_admin())
drop policy if exists "notes_insert_admin" on public.notes;
create policy "notes_insert_admin"
  on public.notes
  for insert
  to authenticated
  with check ((select private.is_admin()));

drop policy if exists "notes_update_admin" on public.notes;
create policy "notes_update_admin"
  on public.notes
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "notes_delete_admin" on public.notes;
create policy "notes_delete_admin"
  on public.notes
  for delete
  to authenticated
  using ((select private.is_admin()));

-- 6. Seed the 6 starter Splice Academy field notes (safe to re-run)
insert into public.notes (
  code, slug, title, pillar, summary, read_time_minutes,
  steps, code_lang, code_snippet, card_style, is_published, published_at
) values
(
  'SPAC-014',
  'camera-log-to-web-ready-video',
  'From Camera Log to Web-Ready Video Component',
  'video',
  'DaVinci Resolve ACES color transforms, clean AV1 & H.264 ladders, and zero-shift HTML5 playback.',
  12,
  '[
    "00:00 — Project color management: set Color Science to ACEScct and tag clips accurately on ingest.",
    "03:40 — Export mezzanine ProRes 422 HQ, then transcode AV1 + H.264 fallback ladders via FFmpeg.",
    "08:15 — Wrap the player in an explicit aspect-ratio container with an AVIF first-frame poster."
  ]'::jsonb,
  'bash · ffmpeg web ladder',
  E'ffmpeg -i master_prores.mov \\\n  -c:v libsvtav1 -crf 30 -preset 6 -pix_fmt yuv420p10le \\\n  -movflags +faststart -an \\\n  splice_hero_av1.mp4',
  'paper',
  true,
  '2026-09-05T00:00:00Z'
),
(
  'SPAC-013',
  'matching-audio-cuts-scroll-timelines',
  'Matching Audio Cuts with Interactive Scroll Timelines',
  'coding',
  'Borrow edit-bay timing: sync beat markers from your NLE straight to GSAP ScrollTrigger pins at 60fps.',
  8,
  '[
    "00:00 — Export timeline marker timestamps from DaVinci Resolve or Premiere as a lightweight JSON array.",
    "02:50 — Normalize timestamps into 0..1 scroll progress stops for GSAP ScrollTrigger or native rAF.",
    "05:30 — Pair springy micro-overshoot curves on enter with crisp eased settles on rest."
  ]'::jsonb,
  'js · frame-locked cue map',
  E'const cues = [0.0, 0.24, 0.52, 0.78]; // normalized beat markers\nfunction activeCue(progress) {\n  return cues.reduce((idx, stop, i) => (progress >= stop ? i : idx), 0);\n}',
  'dark',
  true,
  '2026-09-01T00:00:00Z'
),
(
  'SPAC-012',
  'dialogue-normalization-phase-alignment',
  'Dialogue Normalization & Multi-Mic Phase Alignment',
  'audio',
  'Stop hollow boom-plus-lav recordings in 3 minutes flat and hit clean -14 LUFS web loudness.',
  15,
  '[
    "00:00 — Zoom into a sharp plosive consonant (\"P\" or \"T\") to inspect waveform polarity and arrival delay.",
    "04:20 — Slip the lavalier track by 1–4 milliseconds until the first positive peaks stack identically.",
    "10:05 — Run a gentle 80Hz high-pass filter and target -14 LUFS integrated loudness for web playback."
  ]'::jsonb,
  'spec · loudness targets',
  E'Target Integrated : -14.0 LUFS\nTrue Peak Ceiling :  -1.0 dBTP\nDialogue Floor    : -24.0 to -18.0 LUFS\nHigh-Pass Roll-off:  80 Hz @ 12 dB/oct',
  'dark',
  true,
  '2026-08-28T00:00:00Z'
),
(
  'SPAC-011',
  'zero-egress-media-pipelines-r2',
  'Zero-Egress Media Pipelines with Sanity & Cloudflare R2',
  'workflow',
  'Serve heavy studio video clips for pennies with R2 buckets, Sanity TypeGen, and instant webhooks.',
  6,
  '[
    "00:00 — Register the modular note schema with slug, category enum, readTime, and videoUrl.",
    "02:15 — Upload encoded MP4/AV1 clips directly to an R2 public bucket fronted by a custom cache domain.",
    "04:30 — Trigger a webhook on publish to revalidate only the changed note route."
  ]'::jsonb,
  'sql · live published notes',
  E'select code, title, pillar, read_time_minutes\nfrom public.notes\nwhere is_published = true\norder by published_at desc;',
  'dark',
  true,
  '2026-08-22T00:00:00Z'
),
(
  'SPAC-010',
  'zero-js-syntax-highlighting-shiki',
  'Zero-JS Syntax Highlighting with Shiki & Portable Text',
  'coding',
  'Render crisp TextMate-accurate code snippets on the server with tactile one-click copy controls.',
  9,
  '[
    "00:00 — Configure Shiki once in a server helper using a high-contrast darkroom theme.",
    "03:10 — Map custom code blocks with optional filename headers.",
    "06:45 — Attach a tiny 12-line copy-to-clipboard button with tactile confirmation feedback."
  ]'::jsonb,
  'ts · server highlighter',
  E'import { codeToHtml } from ''shiki'';\n\nexport async function renderSnippet(code: string, lang = ''ts'') {\n  return codeToHtml(code, { lang, theme: ''vesper'' });\n}',
  'berry',
  true,
  '2026-08-19T00:00:00Z'
),
(
  'SPAC-009',
  'visual-cadence-match-cutting',
  'Visual Cadence, Eye-Trace, and Match Cutting Mechanics',
  'video',
  'Why a great jump cut and a great UI spring feel identical—and how to design motion people feel.',
  14,
  '[
    "00:00 — Track where the viewer looks in the last 6 frames before a cut, then place the next focal anchor there.",
    "05:15 — Use deliberate stillness right before a kinetic move so motion feels intentional instead of noisy.",
    "10:30 — Translate cut rhythm into UI choreography: fast departures, unhurried arrivals."
  ]'::jsonb,
  'css · editorial motion curves',
  E':root {\n  --ease-pickup: cubic-bezier(0.22, 1.25, 0.36, 1);\n  --ease-settle: cubic-bezier(0.22, 1, 0.36, 1);\n}',
  'dark',
  true,
  '2026-08-15T00:00:00Z'
)
on conflict (slug) do nothing;
