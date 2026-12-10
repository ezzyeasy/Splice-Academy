-- ============================================================================
-- SPLICE ACADEMY (SPAC) — ADD MODULAR `blocks` COLUMN TO `public.notes`
-- Run this once in: Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

alter table public.notes
  add column if not exists blocks jsonb not null default '[]'::jsonb;
