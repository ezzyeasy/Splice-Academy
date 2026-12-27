/**
 * SPLICE ACADEMY (SPAC) — SUPABASE AUTH & PROTECTED ROUTE HELPERS
 *
 * Security notes:
 * - Always verify sessions via `getClaims()` / `getUser()` for protected views.
 * - Never use editable `user_metadata` for authorization checks (UI display only).
 * - Sanitize `?next=` redirect params so external URLs are rejected.
 */

import { supabase, isSupabaseConfigured } from './supabase-config.js';

/**
 * Allows only relative, same-origin paths for post-login redirects.
 */
export function sanitizeNextUrl(rawNext, fallback = 'studio.html') {
  if (!rawNext || typeof rawNext !== 'string') return fallback;
  const trimmed = rawNext.trim();
  // Reject full URLs, protocol-relative URLs, javascript:, or backslashes
  if (
    !trimmed ||
    trimmed.startsWith('//') ||
    trimmed.includes('://') ||
    trimmed.includes('\\') ||
    /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}

/**
 * Verifies the active session against Supabase Auth (JWKS / server validation).
 * Returns `{ user, claims, error }`.
 */
export async function getVerifiedAuth() {
  if (!supabase || !isSupabaseConfigured()) {
    return { user: null, claims: null, configured: false, error: null };
  }

  try {
    // Prefer getClaims() when available for JWKS-verified JWT claims, then fetch user profile
    let claims = null;
    if (typeof supabase.auth.getClaims === 'function') {
      const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
      if (claimsError || !claimsData?.claims) {
        return { user: null, claims: null, configured: true, error: claimsError || null };
      }
      claims = claimsData.claims;
    }

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      return { user: null, claims: null, configured: true, error: userError || null };
    }

    return {
      user: userData.user,
      claims,
      configured: true,
      error: null
    };
  } catch (err) {
    return { user: null, claims: null, configured: true, error: err };
  }
}

/**
 * Fetches the signed-in user's row from `public.profiles` (including `role`).
 * Fails gracefully if the `profiles` table has not been created yet.
 */
export async function getUserProfile(userId) {
  if (!supabase || !isSupabaseConfigured() || !userId) {
    return { profile: null, error: null };
  }

  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, email, display_name, role')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      return { profile: null, error };
    }

    return { profile: data || null, error: null };
  } catch (err) {
    return { profile: null, error: err };
  }
}

/**
 * Protects a page: verifies auth before revealing content.
 * Redirects unauthenticated visitors to `login.html?next=<currentPage>`.
 */
export async function requireAuth({ loginPath = 'login.html', requireAdminRole = false } = {}) {
  const currentPage = window.location.pathname.split('/').pop() || 'studio.html';
  const query = window.location.search || '';
  const returnTo = encodeURIComponent(`${currentPage}${query}`);

  const auth = await getVerifiedAuth();

  if (!auth.configured) {
    return { authenticated: false, configured: false, isAdmin: false, user: null, profile: null, claims: null };
  }

  if (!auth.user) {
    window.location.replace(`${loginPath}?next=${returnTo}`);
    return { authenticated: false, configured: true, isAdmin: false, user: null, profile: null, claims: null };
  }

  const { profile } = await getUserProfile(auth.user.id);
  const isAdmin = profile?.role === 'admin';

  if (requireAdminRole && !isAdmin) {
    window.location.replace('index.html');
    return { authenticated: true, configured: true, isAdmin: false, user: auth.user, profile, claims: auth.claims };
  }

  // Subscribe so signing out in another tab immediately protects this view
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      window.location.replace(`${loginPath}?next=${returnTo}`);
    }
  });

  return { authenticated: true, configured: true, isAdmin, user: auth.user, profile, claims: auth.claims };
}

/**
 * Signs out the current user and redirects cleanly.
 */
export async function signOutAndRedirect(target = 'index.html') {
  if (supabase) {
    await supabase.auth.signOut();
  }
  window.location.href = target;
}

/**
 * Syncs navbar auth buttons across public pages (e.g. index.html).
 */
export async function mountNavbarAuth() {
  const loginLink = document.getElementById('nav-login-btn');
  const userMenuWrap = document.getElementById('nav-user-menu');
  const userToggle = document.getElementById('nav-user-toggle');
  const userAvatar = document.getElementById('nav-user-avatar');
  const userEmailEl = document.getElementById('nav-user-email');
  const userDropdown = document.getElementById('nav-user-dropdown');
  const signOutBtn = document.getElementById('nav-signout-btn');
  const mobileAuthLink = document.getElementById('mobile-auth-link');

  if (!loginLink && !userMenuWrap) return;

  const basePrefix = window.location.pathname.includes('/notes/') ? '../' : '';

  const renderUser = (user) => {
    if (user) {
      if (loginLink) loginLink.hidden = true;
      if (userMenuWrap) userMenuWrap.hidden = false;

      const labelSource = user.user_metadata?.display_name || user.email || 'U';
      if (userAvatar) {
        userAvatar.textContent = labelSource.trim().charAt(0).toUpperCase();
      }
      if (userEmailEl) {
        userEmailEl.textContent = user.email || 'Signed in';
      }
      if (mobileAuthLink) {
        mobileAuthLink.href = `${basePrefix}studio.html`;
        mobileAuthLink.textContent = 'Studio Workspace';
      }
    } else {
      if (loginLink) loginLink.hidden = false;
      if (userMenuWrap) userMenuWrap.hidden = true;
      if (mobileAuthLink) {
        mobileAuthLink.href = `${basePrefix}login.html`;
        mobileAuthLink.innerHTML = 'Log In <span class="mono-label">→</span>';
      }
    }
  };

  if (userToggle && userDropdown) {
    userToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = userDropdown.classList.toggle('is-open');
      userToggle.setAttribute('aria-expanded', String(open));
    });

    document.addEventListener('click', (e) => {
      if (!userMenuWrap.contains(e.target) && userDropdown.classList.contains('is-open')) {
        userDropdown.classList.remove('is-open');
        userToggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  if (signOutBtn) {
    signOutBtn.addEventListener('click', () => signOutAndRedirect(`${basePrefix}index.html`));
  }

  if (!supabase || !isSupabaseConfigured()) {
    renderUser(null);
    return;
  }

  const { user } = await getVerifiedAuth();
  renderUser(user);

  supabase.auth.onAuthStateChange((_event, session) => {
    renderUser(session?.user || null);
  });
}

// Auto-mount navbar auth UI whenever imported on pages that have the navbar
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => mountNavbarAuth());
} else {
  mountNavbarAuth();
}
