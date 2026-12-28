/**
 * SPLICE ACADEMY (SPAC) — DEDICATED DOWNLOADABLE ASSETS PAGE ENGINE
 * Loads all published packs from Supabase `public.assets` (with built-in starter fallback),
 * supports category filtering & live search.
 */

import { supabase, isSupabaseConfigured } from './supabase-config.js';

const FALLBACK_ASSETS = [
  {
    id: 'starter-lut',
    title: 'S-Log3 → Rec.709 Base LUT Pack',
    category: 'LUTs',
    file_type: 'CUBE / ZIP',
    file_size: '14 MB',
    description: 'Three clean technical conversion LUTs plus a subtle film-print split-tone curve tuned for mirrorless 10-bit log footage.',
    drive_url: 'https://drive.google.com',
    is_featured: true
  },
  {
    id: 'starter-sfx',
    title: 'Tactile UI & Edit Bay SFX Kit',
    category: 'SFX & Audio',
    file_type: 'WAV · 48kHz',
    file_size: '38 MB',
    description: '42 crisp film-splice clicks, analog fader ticks, camera shutters, and subtle room-tone loops mastered to -14 LUFS.',
    drive_url: 'https://drive.google.com',
    is_featured: true
  },
  {
    id: 'starter-grid',
    title: 'Editorial Swiss Grid & Storyboard Deck',
    category: 'Templates',
    file_type: 'FIG / PDF',
    file_size: '19 MB',
    description: 'Printable shot-list sheets, 16:9 storyboard frames, and 12-column web layout grids ready to duplicate.',
    drive_url: 'https://drive.google.com',
    is_featured: true
  }
];

function isSafeUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

class AssetsVaultPage {
  constructor() {
    this.items = [];
    this.activeCategory = 'all';
    this.searchTerm = '';

    this.nav = document.getElementById('liquid-glass-nav');
    this.progressBar = document.getElementById('nav-scroll-progress-bar');
    this.grid = document.getElementById('vault-grid');
    this.empty = document.getElementById('vault-empty');
    this.countEl = document.getElementById('vault-count');
    this.searchInput = document.getElementById('vault-search');
    this.filterBtns = document.querySelectorAll('.vault-filter-btn');

    this.setupNavbar();
    this.bindEvents();
    this.load();
  }

  setupNavbar() {
    let collapsed = false;
    let ticking = false;
    const onScroll = () => {
      const y = Math.max(0, window.pageYOffset || document.documentElement.scrollTop);
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      if (this.progressBar) this.progressBar.style.width = `${Math.min(100, (y / max) * 100).toFixed(2)}%`;
      if (this.nav) {
        if (!collapsed && y > 84) {
          collapsed = true;
          this.nav.classList.add('is-collapsed');
        } else if (collapsed && y < 52) {
          collapsed = false;
          this.nav.classList.remove('is-collapsed');
        }
      }
      ticking = false;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) {
        window.requestAnimationFrame(onScroll);
        ticking = true;
      }
    }, { passive: true });
    onScroll();

    const wrap = document.getElementById('nav-sections-wrap');
    const secBtn = document.getElementById('nav-sections-btn');
    const secMenu = document.getElementById('nav-sections-menu');
    if (wrap && secBtn && secMenu) {
      secBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = secMenu.classList.toggle('is-open');
        secBtn.setAttribute('aria-expanded', String(open));
      });
      document.addEventListener('click', (e) => {
        if (!wrap.contains(e.target) && secMenu.classList.contains('is-open')) {
          secMenu.classList.remove('is-open');
          secBtn.setAttribute('aria-expanded', 'false');
        }
      });
    }

    const ham = document.getElementById('nav-hamburger-btn');
    const sheet = document.getElementById('mobile-glass-sheet');
    if (ham && sheet) {
      ham.addEventListener('click', () => {
        const open = sheet.classList.toggle('is-open');
        ham.setAttribute('aria-expanded', String(open));
      });
      document.addEventListener('click', (e) => {
        if (!sheet.contains(e.target) && !ham.contains(e.target) && sheet.classList.contains('is-open')) {
          sheet.classList.remove('is-open');
          ham.setAttribute('aria-expanded', 'false');
        }
      });
    }
  }

  bindEvents() {
    this.filterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCategory = btn.dataset.cat;
        this.filterBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        this.render();
      });
    });

    this.searchInput?.addEventListener('input', (e) => {
      this.searchTerm = e.target.value.trim().toLowerCase();
      this.render();
    });
  }

  async load() {
    if (supabase && isSupabaseConfigured()) {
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

      if (!error && Array.isArray(data) && data.length > 0) {
        this.items = data;
        this.render();
        return;
      }
    }

    this.items = FALLBACK_ASSETS;
    this.render();
  }

  render() {
    const filtered = this.items.filter((item) => {
      if (this.activeCategory !== 'all' && item.category !== this.activeCategory) return false;
      if (this.searchTerm) {
        const hay = `${item.title} ${item.category} ${item.file_type} ${item.description}`.toLowerCase();
        if (!hay.includes(this.searchTerm)) return false;
      }
      return true;
    });

    this.grid.innerHTML = '';
    if (this.countEl) {
      this.countEl.textContent = `${String(filtered.length).padStart(2, '0')} ${filtered.length === 1 ? 'PACK' : 'PACKS'}`;
    }

    if (filtered.length === 0) {
      this.empty.hidden = false;
      return;
    }

    this.empty.hidden = true;
    const tapes = ['tape-strip--salmon', 'tape-strip--berry', 'tape-strip--gray', 'tape-strip--violet'];

    filtered.forEach((asset, idx) => {
      const card = document.createElement('article');
      card.className = `vault-card${asset.is_featured ? ' vault-card--featured' : ''}`;

      const tape = document.createElement('span');
      tape.className = `tape-strip ${tapes[idx % tapes.length]}`;
      tape.setAttribute('aria-hidden', 'true');

      const body = document.createElement('div');
      const top = document.createElement('div');
      top.className = 'vault-card__top';

      const pill = document.createElement('span');
      pill.className = 'vault-pill';
      pill.textContent = asset.is_featured ? `★ ${asset.category || 'Featured'}` : (asset.category || 'Pack');

      const spec = document.createElement('span');
      spec.className = 'vault-spec';
      spec.textContent = [asset.file_type, asset.file_size].filter(Boolean).join(' · ') || 'DRIVE';

      top.append(pill, spec);

      const title = document.createElement('h2');
      title.className = 'vault-card__title';
      title.textContent = asset.title;

      const desc = document.createElement('p');
      desc.className = 'vault-card__desc';
      desc.textContent = asset.description;

      body.append(top, title, desc);

      const footer = document.createElement('div');
      footer.className = 'vault-card__footer';
      const dl = document.createElement('a');
      dl.className = 'vault-dl-btn';
      dl.href = isSafeUrl(asset.drive_url) ? asset.drive_url.trim() : '#';
      dl.target = '_blank';
      dl.rel = 'noopener noreferrer';
      dl.textContent = 'Download via Google Drive ↗';
      footer.appendChild(dl);

      card.append(tape, body, footer);
      this.grid.appendChild(card);
    });
  }
}

function bootAssetsVault() {
  window.spacAssetsVault = new AssetsVaultPage();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootAssetsVault);
} else {
  bootAssetsVault();
}
