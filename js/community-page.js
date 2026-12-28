/**
 * SPLICE ACADEMY (SPAC) — DEDICATED FORUM & NEWS PAGE ENGINE
 * Loads all published News & Forum posts from Supabase `public.community_posts`
 * (with starter fallback), supports type/pinned filtering, live search, and modal reading.
 */

import { supabase, isSupabaseConfigured } from './supabase-config.js';

const FALLBACK_POSTS = [
  {
    id: 'starter-news-1',
    post_type: 'news',
    title: 'Splice Academy V1 Desk Launch: 9 Sections & Free Asset Vault',
    tag: 'Release',
    summary: 'All nine studio disciplines, bookmarkable field notes, and the Google Drive Downloadable Assets Vault are now live.',
    body: 'Welcome to the new Splice Academy desk. Every field note is now organized across nine dedicated sections—from Craft & Theory and Cinematography to Creative Code and Practice & Legal.\n\nYou can pin favorite notes inside any section, save notes to your workspace, and pull free LUTs, SFX kits, and storyboard grids straight from the Assets page.',
    author_name: 'Splice Desk',
    external_url: '',
    is_pinned: true,
    created_at: '2026-12-28T08:00:00Z'
  },
  {
    id: 'starter-forum-1',
    post_type: 'forum',
    title: 'Thread: What color management pipeline are you using for mixed Sony + iPhone shoots?',
    tag: 'Workflow',
    summary: 'Comparing ACEScct vs. DaVinci Wide Gamut when matching 10-bit S-Log3 A-cam footage with Apple Log B-cam clips.',
    body: 'When cutting commercial or documentary pieces that mix cinema log with phone footage, color consistency can fall apart fast in the shadows.\n\nDrop your favorite CST node order, saturation limiter tricks, or LUT transforms—we are compiling the best studio answers into a new Post & Editing field note.',
    author_name: 'Post & Color Desk',
    external_url: '',
    is_pinned: false,
    created_at: '2026-12-26T10:30:00Z'
  },
  {
    id: 'starter-news-2',
    post_type: 'news',
    title: 'Creative Lab Roadmap: Color Randomizer & Spring Curve Tester Up Next',
    tag: 'Roadmap',
    summary: 'Our interactive browser playground is under construction—starting with a cinema palette generator and CSS/AE easing workbench.',
    body: 'The Creative Lab section is currently in maintenance mode while we build lightweight, zero-bloat tools right inside the site.\n\nFirst up: a cinema/editorial Color Palette Randomizer with live contrast checks and one-click CSS variable export, followed by a side-by-side cubic-bezier & spring tester.',
    author_name: 'Splice Lab',
    external_url: '',
    is_pinned: false,
    created_at: '2026-12-24T14:00:00Z'
  },
  {
    id: 'starter-forum-2',
    post_type: 'forum',
    title: 'Critique Swap: Share Your 10-Second Motion Loop or Micro-Interaction',
    tag: 'Critique',
    summary: 'Looking for sharp feedback on pacing, anticipation frames, or hover physics? Post a short clip or prototype link.',
    body: 'Whether it is a kinetic title card in After Effects or a tactile button state in pure CSS, ten seconds is plenty to spot rhythm issues.\n\nTell us what frame rate you targeted and what feel you were aiming for so feedback stays practical and specific.',
    author_name: 'Motion & Code Desk',
    external_url: '',
    is_pinned: false,
    created_at: '2026-12-21T09:15:00Z'
  }
];

function isSafeUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

function formatDate(iso) {
  if (!iso) return 'RECENT';
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).toUpperCase();
  } catch {
    return 'RECENT';
  }
}

class CommunityBulletinPage {
  constructor() {
    this.posts = [];
    this.activeTab = 'all';
    this.searchTerm = '';

    this.nav = document.getElementById('liquid-glass-nav');
    this.progressBar = document.getElementById('nav-scroll-progress-bar');
    this.pinnedBand = document.getElementById('comm-pinned-band');
    this.pinnedGrid = document.getElementById('comm-pinned-grid');
    this.feedGrid = document.getElementById('comm-feed-grid');
    this.emptyEl = document.getElementById('comm-empty');
    this.countEl = document.getElementById('comm-count');
    this.searchInput = document.getElementById('comm-search');
    this.filterBtns = document.querySelectorAll('[data-comm-tab]');

    this.modal = document.getElementById('comm-reader-modal');
    this.modalClose = document.getElementById('cr-close');
    this.modalType = document.getElementById('cr-type');
    this.modalTag = document.getElementById('cr-tag');
    this.modalMeta = document.getElementById('cr-meta');
    this.modalTitle = document.getElementById('cr-title');
    this.modalSummary = document.getElementById('cr-summary');
    this.modalBody = document.getElementById('cr-body');
    this.modalLinkWrap = document.getElementById('cr-link-wrap');
    this.modalLink = document.getElementById('cr-link');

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
        this.activeTab = btn.dataset.commTab || 'all';
        this.filterBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        this.render();
      });
    });

    this.searchInput?.addEventListener('input', (e) => {
      this.searchTerm = e.target.value.trim().toLowerCase();
      this.render();
    });

    this.modalClose?.addEventListener('click', () => this.closeReader());
    this.modal?.addEventListener('click', (e) => {
      if (e.target === this.modal) this.closeReader();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.modal?.classList.contains('is-active')) {
        this.closeReader();
      }
    });
  }

  openReader(post) {
    if (!this.modal || !post) return;
    const isForum = post.post_type === 'forum';
    if (this.modalType) {
      this.modalType.textContent = isForum ? 'FORUM' : 'NEWS';
      this.modalType.className = `comm-type-pill ${isForum ? 'comm-type-pill--forum' : 'comm-type-pill--news'}`;
    }
    if (this.modalTag) this.modalTag.textContent = String(post.tag || 'UPDATE').toUpperCase();
    if (this.modalMeta) {
      this.modalMeta.textContent = `${post.author_name || 'Splice Desk'} · ${formatDate(post.created_at)}`;
    }
    if (this.modalTitle) this.modalTitle.textContent = post.title || 'Studio Dispatch';
    if (this.modalSummary) this.modalSummary.textContent = post.summary || '';

    if (this.modalBody) {
      this.modalBody.innerHTML = '';
      const rawBody = String(post.body || '').trim();
      const paragraphs = rawBody ? rawBody.split(/\n{2,}/) : [];
      paragraphs.forEach((para) => {
        const p = document.createElement('p');
        p.textContent = para.trim();
        this.modalBody.appendChild(p);
      });
    }

    if (this.modalLinkWrap && this.modalLink) {
      if (isSafeUrl(post.external_url)) {
        this.modalLink.href = post.external_url.trim();
        this.modalLinkWrap.hidden = false;
      } else {
        this.modalLinkWrap.hidden = true;
      }
    }

    this.modal.classList.add('is-active');
    this.modal.setAttribute('aria-hidden', 'false');
  }

  closeReader() {
    if (!this.modal) return;
    this.modal.classList.remove('is-active');
    this.modal.setAttribute('aria-hidden', 'true');
  }

  async load() {
    if (supabase && isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('community_posts')
          .select('id, post_type, title, tag, summary, body, author_name, external_url, is_pinned, created_at')
          .eq('is_published', true)
          .order('is_pinned', { ascending: false })
          .order('created_at', { ascending: false });

        if (!error && Array.isArray(data) && data.length > 0) {
          this.posts = data;
          this.render();
          return;
        }
      } catch {
        // Fall back to starter posts cleanly
      }
    }

    this.posts = FALLBACK_POSTS;
    this.render();
  }

  buildCard(post, { pinnedStyle = false } = {}) {
    const isForum = post.post_type === 'forum';
    const card = document.createElement('article');
    card.className = `comm-card${pinnedStyle ? ' comm-card--pinned' : ''}`;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');

    const tape = document.createElement('span');
    tape.className = `tape-strip ${isForum ? 'tape-strip--berry' : 'tape-strip--salmon'}`;
    tape.setAttribute('aria-hidden', 'true');

    const body = document.createElement('div');
    const top = document.createElement('div');
    top.className = 'comm-card__top';

    const badges = document.createElement('div');
    badges.className = 'comm-card__badges';

    const typePill = document.createElement('span');
    typePill.className = `comm-type-pill ${isForum ? 'comm-type-pill--forum' : 'comm-type-pill--news'}`;
    typePill.textContent = post.is_pinned
      ? `★ ${isForum ? 'FORUM' : 'NEWS'}`
      : (isForum ? 'FORUM' : 'NEWS');

    const tag = document.createElement('span');
    tag.className = 'comm-tag';
    tag.textContent = post.tag || 'Update';

    badges.append(typePill, tag);

    const date = document.createElement('span');
    date.className = 'comm-date';
    date.textContent = formatDate(post.created_at);

    top.append(badges, date);

    const title = document.createElement('h2');
    title.className = 'comm-card__title';
    title.textContent = post.title;

    const desc = document.createElement('p');
    desc.className = 'comm-card__desc';
    desc.textContent = post.summary;

    body.append(top, title, desc);

    const footer = document.createElement('div');
    footer.className = 'comm-card__footer';

    const author = document.createElement('span');
    author.className = 'comm-author';
    author.textContent = post.author_name || 'Splice Desk';

    const cta = document.createElement('span');
    cta.className = 'comm-read-cta';
    cta.textContent = 'Read full post →';

    footer.append(author, cta);
    card.append(tape, body, footer);

    const open = () => this.openReader(post);
    card.addEventListener('click', open);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });

    return card;
  }

  render() {
    const filtered = this.posts.filter((p) => {
      if (this.activeTab === 'news' && p.post_type !== 'news') return false;
      if (this.activeTab === 'forum' && p.post_type !== 'forum') return false;
      if (this.activeTab === 'pinned' && !p.is_pinned) return false;
      if (this.searchTerm) {
        const hay = `${p.title} ${p.tag} ${p.post_type} ${p.summary} ${p.body} ${p.author_name}`.toLowerCase();
        if (!hay.includes(this.searchTerm)) return false;
      }
      return true;
    });

    if (this.countEl) {
      this.countEl.textContent = `${String(filtered.length).padStart(2, '0')} ${filtered.length === 1 ? 'POST' : 'POSTS'}`;
    }

    this.pinnedGrid.innerHTML = '';
    this.feedGrid.innerHTML = '';

    if (filtered.length === 0) {
      this.pinnedBand.hidden = true;
      this.emptyEl.hidden = false;
      return;
    }

    this.emptyEl.hidden = true;

    const showPinnedSplit = this.activeTab !== 'pinned' && !this.searchTerm;
    const pinnedItems = showPinnedSplit ? filtered.filter((p) => p.is_pinned) : [];
    const regularItems = showPinnedSplit ? filtered.filter((p) => !p.is_pinned) : filtered;

    if (pinnedItems.length > 0) {
      this.pinnedBand.hidden = false;
      this.pinnedGrid.classList.toggle('is-single', pinnedItems.length === 1);
      pinnedItems.forEach((p) => this.pinnedGrid.appendChild(this.buildCard(p, { pinnedStyle: true })));
    } else {
      this.pinnedBand.hidden = true;
    }

    regularItems.forEach((p) => {
      this.feedGrid.appendChild(this.buildCard(p, { pinnedStyle: this.activeTab === 'pinned' }));
    });
  }
}

function bootCommunityPage() {
  window.spacCommunityPage = new CommunityBulletinPage();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootCommunityPage);
} else {
  bootCommunityPage();
}
