/**
 * SPLICE ACADEMY (SPAC) — LIVE SUPABASE NOTES FEED & BOOKMARK HYDRATOR
 * - Fetches published notes from `public.notes`
 * - Syncs per-user saved note IDs from `public.saved_notes`
 * - Wires Save / Unsave toggles on pinned cards and inside the Note Reader modal
 */

import { supabase, isSupabaseConfigured } from './supabase-config.js';
import { getVerifiedAuth } from './auth.js';
import { fetchSavedNoteIds, toggleSaveNote } from './saved-notes.js';

let currentUser = null;
let savedIds = new Set();

function syncAppSaveState() {
  if (window.spacApp && typeof window.spacApp.setSavedIds === 'function') {
    window.spacApp.setSavedIds(savedIds);
  }
}

async function handleToggleSave(noteUuid) {
  if (!noteUuid) return { saved: false };

  if (!currentUser) {
    window.location.href = 'login.html?next=index.html%23archive';
    return { saved: false };
  }

  const currentlySaved = savedIds.has(noteUuid);

  // Optimistic update for snappy tactile feel
  if (currentlySaved) savedIds.delete(noteUuid);
  else savedIds.add(noteUuid);
  syncAppSaveState();

  const { saved, error } = await toggleSaveNote(currentUser.id, noteUuid, currentlySaved);

  if (error) {
    // Roll back on failure
    if (currentlySaved) savedIds.add(noteUuid);
    else savedIds.delete(noteUuid);
    syncAppSaveState();

    const msg = String(error.message || '');
    if (msg.toLowerCase().includes('saved_notes')) {
      window.alert('Run sql/supabase-saved-notes.sql in your Supabase SQL Editor first to enable saving notes.');
    } else {
      window.alert(msg || 'Could not update saved note.');
    }
    return { saved: currentlySaved };
  }

  if (saved) savedIds.add(noteUuid);
  else savedIds.delete(noteUuid);
  syncAppSaveState();
  return { saved };
}

async function loadLiveNotesAndBookmarks() {
  if (!supabase || !isSupabaseConfigured()) return;

  try {
    let { data, error } = await supabase
      .from('notes')
      .select(
        'id, code, slug, title, pillar, summary, read_time_minutes, steps, blocks, code_lang, code_snippet, video_url, card_style, is_featured, published_at, created_at'
      )
      .eq('is_published', true)
      .order('is_featured', { ascending: false, nullsFirst: false })
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (error && /blocks|is_featured/i.test(String(error.message || ''))) {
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

    const auth = await getVerifiedAuth();
    currentUser = auth.user;

    if (currentUser) {
      const res = await fetchSavedNoteIds(currentUser.id);
      savedIds = res.ids;
    } else {
      savedIds = new Set();
    }

    const applyToApp = () => {
      if (!window.spacApp) return;
      window.spacApp.onToggleSave = handleToggleSave;
      if (!error && Array.isArray(data) && data.length > 0 && typeof window.spacApp.setNotes === 'function') {
        window.spacApp.setNotes(data);
      }
      syncAppSaveState();
    };

    if (window.spacApp) {
      applyToApp();
    } else {
      window.addEventListener('DOMContentLoaded', applyToApp, { once: true });
    }

    // Keep bookmarks synced when user signs in/out
    supabase.auth.onAuthStateChange(async (_event, session) => {
      currentUser = session?.user || null;
      if (currentUser) {
        const res = await fetchSavedNoteIds(currentUser.id);
        savedIds = res.ids;
      } else {
        savedIds = new Set();
      }
      syncAppSaveState();
    });
  } catch {
    // Keep built-in fallback notes on error
  }
}

loadLiveNotesAndBookmarks();
