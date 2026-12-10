/**
 * SPLICE ACADEMY (SPAC) — LIVE SUPABASE NOTES FEED HYDRATOR
 * Fetches published notes (including modular `blocks`) from `public.notes`
 * and hydrates the homepage pinboard, ⌘K search palette, and Note Reader.
 */

import { supabase, isSupabaseConfigured } from './supabase-config.js';

async function loadLiveNotes() {
  if (!supabase || !isSupabaseConfigured()) return;

  try {
    let { data, error } = await supabase
      .from('notes')
      .select(
        'id, code, slug, title, pillar, summary, read_time_minutes, steps, blocks, code_lang, code_snippet, video_url, card_style, published_at, created_at'
      )
      .eq('is_published', true)
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });

    // Graceful fallback if the `blocks` column hasn't been added yet
    if (error && String(error.message || '').toLowerCase().includes('blocks')) {
      const retry = await supabase
        .from('notes')
        .select(
          'id, code, slug, title, pillar, summary, read_time_minutes, steps, code_lang, code_snippet, video_url, card_style, published_at, created_at'
        )
        .eq('is_published', true)
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
      data = retry.data;
      error = retry.error;
    }

    if (error || !Array.isArray(data) || data.length === 0) {
      return;
    }

    const applyToApp = () => {
      if (window.spacApp && typeof window.spacApp.setNotes === 'function') {
        window.spacApp.setNotes(data);
      }
    };

    if (window.spacApp) {
      applyToApp();
    } else {
      window.addEventListener('DOMContentLoaded', applyToApp, { once: true });
    }
  } catch {
    // Keep built-in fallback notes on error
  }
}

loadLiveNotes();
