/**
 * SPLICE ACADEMY (SPAC) — FEATURED ASSETS LOADER (HOMEPAGE)
 * Hydrates `#assets-grid` on index.html with admin-pinned featured assets (`is_featured = true`,
 * up to 3, falling back to latest 3 published assets).
 */

import { supabase, isSupabaseConfigured } from './supabase-config.js';

function isSafeExternalUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

function renderFeaturedAssets(rows) {
  const grid = document.getElementById('assets-grid');
  const countEl = document.getElementById('assets-count');
  if (!grid || !Array.isArray(rows) || rows.length === 0) return;

  const featured = rows.filter((r) => Boolean(r.is_featured));
  const display = (featured.length > 0 ? featured : rows).slice(0, 3);
  const tapes = ['tape-strip--salmon', 'tape-strip--berry', 'tape-strip--gray'];

  grid.innerHTML = '';

  display.forEach((asset, idx) => {
    const card = document.createElement('article');
    card.className = `asset-card${idx === 0 ? ' asset-card--paper' : ''}`;

    const tape = document.createElement('span');
    tape.className = `tape-strip ${tapes[idx % tapes.length]}`;
    tape.setAttribute('aria-hidden', 'true');

    const top = document.createElement('div');
    top.className = 'asset-card__top';

    const cat = document.createElement('span');
    cat.className = 'asset-cat-pill';
    cat.textContent = `★ ${asset.category || 'Resource'}`;

    const spec = document.createElement('span');
    spec.className = 'asset-spec-tag';
    spec.textContent = [asset.file_type, asset.file_size].filter(Boolean).join(' · ') || 'DRIVE';

    top.append(cat, spec);

    const title = document.createElement('h3');
    title.className = 'asset-card__title';
    title.textContent = asset.title;

    const desc = document.createElement('p');
    desc.className = 'asset-card__desc';
    desc.textContent = asset.description;

    const footer = document.createElement('div');
    footer.className = 'asset-card__footer';

    const link = document.createElement('a');
    link.className = 'asset-dl-btn';
    link.href = isSafeExternalUrl(asset.drive_url) ? asset.drive_url.trim() : 'assets.html';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Download via Drive ↗';

    footer.appendChild(link);

    const body = document.createElement('div');
    body.append(top, title, desc);

    card.append(tape, body, footer);
    grid.appendChild(card);
  });

  if (countEl) {
    countEl.textContent = `${String(display.length).padStart(2, '0')} FEATURED`;
  }
}

async function loadFeaturedAssets() {
  if (!supabase || !isSupabaseConfigured()) return;

  try {
    let { data, error } = await supabase
      .from('assets')
      .select('id, title, category, file_type, file_size, description, drive_url, is_featured, created_at')
      .eq('is_published', true)
      .order('is_featured', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (error && String(error.message || '').toLowerCase().includes('is_featured')) {
      const retry = await supabase
        .from('assets')
        .select('id, title, category, file_type, file_size, description, drive_url, created_at')
        .eq('is_published', true)
        .order('created_at', { ascending: false });
      data = retry.data;
      error = retry.error;
    }

    if (error || !Array.isArray(data) || data.length === 0) return;
    renderFeaturedAssets(data);
  } catch {
    // Keep starter HTML cards silently
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', loadFeaturedAssets);
} else {
  loadFeaturedAssets();
}
