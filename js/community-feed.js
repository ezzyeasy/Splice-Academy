/**
 * SPLICE ACADEMY (SPAC) — HOMEPAGE FORUM & NEWS BULLETIN FEED
 * Loads published News & Forum items from Supabase `public.community_posts`
 * (falling back cleanly to built-in starter posts until the table is created).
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

class CommunityBulletinFeed {
  constructor() {
    this.posts = [];
    this.filter = 'all';

    this.boardEl = document.getElementById('community-board');
    this.emptyEl = document.getElementById('community-empty');
    this.countEl = document.getElementById('community-count');
    this.tabBtns = document.querySelectorAll('[data-community-filter]');

    // Reader Modal
    this.modal = document.getElementById('community-reader-modal');
    this.modalClose = document.getElementById('cr-post-close');
    this.modalType = document.getElementById('cr-post-type');
    this.modalTag = document.getElementById('cr-post-tag');
    this.modalMeta = document.getElementById('cr-post-meta');
    this.modalTitle = document.getElementById('cr-post-title');
    this.modalSummary = document.getElementById('cr-post-summary');
    this.modalBody = document.getElementById('cr-post-body');
    this.modalLinkWrap = document.getElementById('cr-post-link-wrap');
    this.modalLink = document.getElementById('cr-post-link');

    if (!this.boardEl) return;

    this.bindEvents();
    this.load();
  }

  bindEvents() {
    this.tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.filter = btn.dataset.communityFilter || 'all';
        this.tabBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        this.render();
      });
    });

    if (this.modalClose) {
      this.modalClose.addEventListener('click', () => this.closeModal());
    }
    if (this.modal) {
      this.modal.addEventListener('click', (e) => {
        if (e.target === this.modal) this.closeModal();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.modal?.classList.contains('is-active')) {
        this.closeModal();
      }
    });
  }

  openModal(post) {
    if (!this.modal || !post) return;
    const isForum = post.post_type === 'forum';
    if (this.modalType) {
      this.modalType.textContent = isForum ? 'FORUM' : 'NEWS';
      this.modalType.className = `bulletin-type-pill ${isForum ? 'bulletin-type-pill--forum' : 'bulletin-type-pill--news'}`;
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

  closeModal() {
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
          .order('created_at', { ascending: false })
          .limit(12);

        if (!error && Array.isArray(data) && data.length > 0) {
          this.posts = data;
          this.render();
          return;
        }
      } catch {
        // Fall through to starter posts cleanly
      }
    }

    this.posts = FALLBACK_POSTS;
    this.render();
  }

  render() {
    const filtered = this.posts.filter((p) => {
      if (this.filter === 'all') return true;
      return p.post_type === this.filter;
    });

    if (this.countEl) {
      this.countEl.textContent = `${String(filtered.length).padStart(2, '0')} ${filtered.length === 1 ? 'POST' : 'POSTS'}`;
    }

    this.boardEl.innerHTML = '';

    if (filtered.length === 0) {
      if (this.emptyEl) this.emptyEl.hidden = false;
      return;
    }

    if (this.emptyEl) this.emptyEl.hidden = true;

    const [lead, ...rest] = filtered;

    // 1. Lead Dispatch Feature Card (Left)
    const leadCard = document.createElement('article');
    leadCard.className = 'bulletin-lead-card';
    leadCard.tabIndex = 0;
    leadCard.setAttribute('role', 'button');

    const tape = document.createElement('span');
    tape.className = `tape-strip ${lead.post_type === 'forum' ? 'tape-strip--berry' : 'tape-strip--salmon'}`;
    tape.setAttribute('aria-hidden', 'true');

    const leadTop = document.createElement('div');
    leadTop.className = 'bulletin-meta-row';

    const typePill = document.createElement('span');
    typePill.className = `bulletin-type-pill ${lead.post_type === 'forum' ? 'bulletin-type-pill--forum' : 'bulletin-type-pill--news'}`;
    typePill.textContent = lead.is_pinned
      ? `★ ${lead.post_type === 'forum' ? 'FORUM' : 'NEWS'}`
      : (lead.post_type === 'forum' ? 'FORUM' : 'NEWS');

    const tagSpan = document.createElement('span');
    tagSpan.className = 'bulletin-tag';
    tagSpan.textContent = String(lead.tag || 'UPDATE').toUpperCase();

    leadTop.append(typePill, tagSpan);

    const leadTitle = document.createElement('h3');
    leadTitle.className = 'bulletin-lead-card__title';
    leadTitle.textContent = lead.title;

    const leadDesc = document.createElement('p');
    leadDesc.className = 'bulletin-lead-card__desc';
    leadDesc.textContent = lead.summary;

    const leadFoot = document.createElement('div');
    leadFoot.className = 'bulletin-lead-card__footer';

    const leadAuthor = document.createElement('span');
    leadAuthor.className = 'bulletin-date';
    leadAuthor.textContent = `${lead.author_name || 'Splice Desk'} · ${formatDate(lead.created_at)}`;

    const leadCta = document.createElement('span');
    leadCta.className = 'bulletin-read-cta';
    leadCta.textContent = 'Read dispatch →';

    leadFoot.append(leadAuthor, leadCta);
    leadCard.append(tape, leadTop, leadTitle, leadDesc, leadFoot);

    const openLead = () => this.openModal(lead);
    leadCard.addEventListener('click', openLead);
    leadCard.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openLead();
      }
    });

    // 2. Right Column: Stacked Editorial Bulletin Rows
    const feedCol = document.createElement('div');
    feedCol.className = 'bulletin-feed';

    if (rest.length === 0) {
      const hint = document.createElement('div');
      hint.className = 'bulletin-feed-single';
      hint.textContent = 'More news & forum threads can be added anytime from Studio Admin.';
      feedCol.appendChild(hint);
    } else {
      rest.slice(0, 5).forEach((post) => {
        const row = document.createElement('article');
        row.className = 'bulletin-row';
        row.tabIndex = 0;
        row.setAttribute('role', 'button');

        const rowTop = document.createElement('div');
        rowTop.className = 'bulletin-meta-row';

        const rType = document.createElement('span');
        rType.className = `bulletin-type-pill ${post.post_type === 'forum' ? 'bulletin-type-pill--forum' : 'bulletin-type-pill--news'}`;
        rType.textContent = post.is_pinned
          ? `★ ${post.post_type === 'forum' ? 'FORUM' : 'NEWS'}`
          : (post.post_type === 'forum' ? 'FORUM' : 'NEWS');

        const rMeta = document.createElement('span');
        rMeta.className = 'bulletin-row__meta';
        rMeta.textContent = `${String(post.tag || 'UPDATE').toUpperCase()} · ${formatDate(post.created_at)}`;

        rowTop.append(rType, rMeta);

        const rTitle = document.createElement('h3');
        rTitle.className = 'bulletin-row__title';
        rTitle.textContent = post.title;

        const rDesc = document.createElement('p');
        rDesc.className = 'bulletin-row__desc';
        rDesc.textContent = post.summary;

        row.append(rowTop, rTitle, rDesc);

        const openPost = () => this.openModal(post);
        row.addEventListener('click', openPost);
        row.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openPost();
          }
        });

        feedCol.appendChild(row);
      });
    }

    this.boardEl.append(leadCard, feedCol);
  }
}

function bootCommunityFeed() {
  window.spacCommunityFeed = new CommunityBulletinFeed();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootCommunityFeed);
} else {
  bootCommunityFeed();
}
