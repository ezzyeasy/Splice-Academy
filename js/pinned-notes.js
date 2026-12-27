/**
 * SPLICE ACADEMY (SPAC) — USER PINNED FEATURED NOTES MODULE
 * Lets users pin/unpin featured notes per section/page.
 * Syncs to Supabase `public.pinned_notes` when signed in (with localStorage fallback).
 */

import { supabase, isSupabaseConfigured } from './supabase-config.js';

const LOCAL_PIN_KEY = 'spac_user_pinned_notes_v1';

function readLocalPins() {
  try {
    const raw = window.localStorage.getItem(LOCAL_PIN_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function writeLocalPins(set) {
  try {
    window.localStorage.setItem(LOCAL_PIN_KEY, JSON.stringify([...set]));
  } catch {
    // Ignore storage quota errors
  }
}

function isUuid(val) {
  return typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

export async function fetchPinnedNoteIds(userId) {
  const localPins = readLocalPins();

  if (!supabase || !isSupabaseConfigured() || !userId) {
    return { ids: localPins, synced: false, error: null };
  }

  const { data, error } = await supabase
    .from('pinned_notes')
    .select('note_id')
    .eq('user_id', userId);

  if (error) {
    return { ids: localPins, synced: false, error };
  }

  const remoteSet = new Set((data || []).map((row) => row.note_id));
  // Keep any non-UUID local fallback pins merged cleanly
  localPins.forEach((id) => {
    if (!isUuid(id)) remoteSet.add(id);
  });

  return { ids: remoteSet, synced: true, error: null };
}

export async function togglePinNote(userId, noteId, currentlyPinned) {
  if (!noteId) return { pinned: currentlyPinned, synced: false, error: null };

  // Local fallback for unsigned visitors or non-UUID fallback notes
  if (!supabase || !isSupabaseConfigured() || !userId || !isUuid(noteId)) {
    const pins = readLocalPins();
    if (currentlyPinned) pins.delete(noteId);
    else pins.add(noteId);
    writeLocalPins(pins);
    return { pinned: !currentlyPinned, synced: false, error: null };
  }

  if (currentlyPinned) {
    const { error } = await supabase
      .from('pinned_notes')
      .delete()
      .eq('user_id', userId)
      .eq('note_id', noteId);
    if (error) {
      // Fallback locally if table isn't created yet
      if (String(error.message || '').toLowerCase().includes('pinned_notes')) {
        const pins = readLocalPins();
        pins.delete(noteId);
        writeLocalPins(pins);
        return { pinned: false, synced: false, error: null };
      }
      return { pinned: true, synced: false, error };
    }
    return { pinned: false, synced: true, error: null };
  }

  const { error } = await supabase
    .from('pinned_notes')
    .insert({ user_id: userId, note_id: noteId });

  if (error) {
    if (String(error.message || '').toLowerCase().includes('pinned_notes')) {
      const pins = readLocalPins();
      pins.add(noteId);
      writeLocalPins(pins);
      return { pinned: true, synced: false, error: null };
    }
    return { pinned: false, synced: false, error };
  }

  return { pinned: true, synced: true, error: null };
}
