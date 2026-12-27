/**
 * SPLICE ACADEMY (SPAC) — SAVED NOTES (BOOKMARKS) SUPABASE MODULE
 * Handles per-user bookmarked notes backed by `public.saved_notes` + RLS.
 */

import { supabase, isSupabaseConfigured } from './supabase-config.js';

/**
 * Returns `{ ids: Set<string>, tableReady: boolean, error }` for a signed-in user.
 */
export async function fetchSavedNoteIds(userId) {
  if (!supabase || !isSupabaseConfigured() || !userId) {
    return { ids: new Set(), tableReady: true, error: null };
  }

  const { data, error } = await supabase
    .from('saved_notes')
    .select('note_id')
    .eq('user_id', userId);

  if (error) {
    const missing = String(error.message || '').toLowerCase().includes('saved_notes');
    return { ids: new Set(), tableReady: !missing, error };
  }

  return {
    ids: new Set((data || []).map((row) => row.note_id)),
    tableReady: true,
    error: null
  };
}

/**
 * Fetches full saved notes (single joined query, newest saved first) for a user's workspace.
 */
export async function fetchSavedNotes(userId) {
  if (!supabase || !isSupabaseConfigured() || !userId) {
    return { items: [], tableReady: true, error: null };
  }

  let { data, error } = await supabase
    .from('saved_notes')
    .select(`
      created_at,
      note_id,
      note:notes (
        id, code, slug, title, pillar, summary, read_time_minutes,
        steps, blocks, code_lang, code_snippet, video_url, card_style,
        is_published, published_at, created_at
      )
    `)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  // Graceful fallback if `blocks` column hasn't been added yet
  if (error && String(error.message || '').toLowerCase().includes('blocks')) {
    const retry = await supabase
      .from('saved_notes')
      .select(`
        created_at,
        note_id,
        note:notes (
          id, code, slug, title, pillar, summary, read_time_minutes,
          steps, code_lang, code_snippet, video_url, card_style,
          is_published, published_at, created_at
        )
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    const missing = String(error.message || '').toLowerCase().includes('saved_notes');
    return { items: [], tableReady: !missing, error };
  }

  // Filter out any rows whose note became inaccessible/unpublished
  const items = (data || [])
    .filter((row) => row.note)
    .map((row) => ({
      savedAt: row.created_at,
      ...row.note
    }));

  return { items, tableReady: true, error: null };
}

/**
 * Toggles a note bookmark for the signed-in user.
 */
export async function toggleSaveNote(userId, noteId, currentlySaved) {
  if (!supabase || !isSupabaseConfigured() || !userId || !noteId) {
    return { saved: currentlySaved, error: new Error('Sign in required to save notes.') };
  }

  if (currentlySaved) {
    const { error } = await supabase
      .from('saved_notes')
      .delete()
      .eq('user_id', userId)
      .eq('note_id', noteId);
    if (error) return { saved: true, error };
    return { saved: false, error: null };
  }

  const { error } = await supabase
    .from('saved_notes')
    .insert({ user_id: userId, note_id: noteId });

  if (error) return { saved: false, error };
  return { saved: true, error: null };
}
