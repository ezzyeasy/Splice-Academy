/**
 * SPLICE ACADEMY (SPAC) — SUPABASE CLIENT CONFIGURATION
 *
 * Setup:
 * 1. Open your Supabase Dashboard -> Project Settings -> API Keys.
 * 2. Paste your Project URL and Publishable Key (sb_publishable_...) below.
 *    (Legacy `anon` keys also work during the transition window.)
 * 3. NEVER put a `service_role` or `sb_secret_...` key in client-side files.
 */

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm';

export const SUPABASE_URL = 'https://mebonvbbkbqhdgzcfsky.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_7hj74knpcXWA2F8IAHqUOw_CXvNC7ZP';

export function isSupabaseConfigured() {
  const hasUrl =
    typeof SUPABASE_URL === 'string' &&
    SUPABASE_URL.startsWith('https://') &&
    !SUPABASE_URL.includes('https://mebonvbbkbqhdgzcfsky.supabase.co');

  const hasKey =
    typeof SUPABASE_PUBLISHABLE_KEY === 'string' &&
    SUPABASE_PUBLISHABLE_KEY.trim().length > 20 &&
    !SUPABASE_PUBLISHABLE_KEY.includes('sb_publishable_7hj74knpcXWA2F8IAHqUOw_CXvNC7ZP');

  return hasUrl && hasKey;
}

export const supabase = isSupabaseConfigured()
  ? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce'
    }
  })
  : null;
