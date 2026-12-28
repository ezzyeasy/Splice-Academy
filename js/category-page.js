/**
 * SPLICE ACADEMY (SPAC) — SHARED CATEGORY PAGE ENGINE (ALL 9 NOTE PAGES)
 * - Loads live Supabase notes for the active category (with built-in starter fallback)
 * - Lets users Pin/Unpin featured notes per section (synced to Supabase + local fallback)
 * - Lets users Save/Unsave notes to their Workspace (`public.saved_notes`)
 * - Renders modular blocks (Heading, Text, Code, Image, Video, Callout) in the Reader
 */

import { supabase, isSupabaseConfigured } from './supabase-config.js';
import { getVerifiedAuth } from './auth.js';
import { CATEGORIES, getCategoryMeta, normalizeCategorySlug, FALLBACK_NOTES } from './categories.js';
import { fetchSavedNoteIds, toggleSaveNote } from './saved-notes.js';
import { fetchPinnedNoteIds, togglePinNote } from './pinned-notes.js';
import { renderRichTextInto } from './rich-text.js';

function isUuid(val) {
  return typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

function isSafeMediaUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const t = url.trim();
  return /^https?:\/\//i.test(t) || /^(?:\.\.\/)?assets\/[a-zA-Z0-9._/-]+$/.test(t);
}

function parseVideoEmbed(rawUrl) {
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl.trim())) return null;
  const url = rawUrl.trim();
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (yt) return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${yt[1]}` };
  const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm) return { kind: 'iframe', src: `https://player.vimeo.com/video/${vm[1]}` };
  if (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url)) return { kind: 'video', src: url };
  return { kind: 'link', src: url };
}

function normalizeBlocks(note) {
  if (Array.isArray(note.blocks) && note.blocks.length > 0) return note.blocks;
  const out = [];
  if (note.video_url) out.push({ type: 'video', url: note.video_url, caption: '' });
  if (Array.isArray(note.steps)) {
    note.steps.forEach((s) => out.push({ type: 'callout', text: String(s) }));
  }
  if (note.code_snippet) {
    out.push({ type: 'code', lang: note.code_lang || 'snippet', code: note.code_snippet });
  }
  return out;
}

class CategoryPageApp {
  constructor() {
    this.categorySlug = document.body.dataset.category || 'craft-theory';
    this.categoryMeta = getCategoryMeta(this.categorySlug);
    this.user = null;
    this.notes = [];
    this.pinnedIds = new Set();
    this.savedIds = new Set();
    this.searchTerm = '';
    this.activeNote = null;

    this.nav = document.getElementById('liquid-glass-nav');
    this.progressBar = document.getElementById('nav-scroll-progress-bar');

    this.featuredGrid = document.getElementById('featured-notes-grid');
    this.featuredEmpty = document.getElementById('featured-empty');
    this.featuredCount = document.getElementById('featured-count');

    this.allGrid = document.getElementById('category-notes-grid');
    this.allEmpty = document.getElementById('category-empty');
    this.allCount = document.getElementById('category-count');
    this.searchInput = document.getElementById('category-search');

    // Reader Modal
    this.modal = document.getElementById('cat-reader-modal');
    this.readerPillar = document.getElementById('cr-pillar');
    this.readerMeta = document.getElementById('cr-meta');
    this.readerTitle = document.getElementById('cr-title');
    this.readerSummary = document.getElementById('cr-summary');
    this.readerBlocks = document.getElementById('cr-blocks');
    this.readerPinBtn = document.getElementById('cr-pin-btn');
    this.readerSaveBtn = document.getElementById('cr-save-btn');
    this.readerCloseBtn = document.getElementById('cr-close-btn');

    this.init();
  }

  async init() {
    this.setupNavbarBehavior();
    this.renderSwitcherStrip();
    this.bindUIEvents();
    await this.loadData();
  }

  setupNavbarBehavior() {
    // Scroll collapse & progress bar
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

    // Sections dropdown & mobile menu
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

    const hamBtn = document.getElementById('nav-hamburger-btn');
    const sheet = document.getElementById('mobile-glass-sheet');
    if (hamBtn && sheet) {
      hamBtn.addEventListener('click', () => {
        const open = sheet.classList.toggle('is-open');
        hamBtn.setAttribute('aria-expanded', String(open));
      });
      document.addEventListener('click', (e) => {
        if (!sheet.contains(e.target) && !hamBtn.contains(e.target) && sheet.classList.contains('is-open')) {
          sheet.classList.remove('is-open');
          hamBtn.setAttribute('aria-expanded', 'false');
        }
      });
    }
  }

  renderSwitcherStrip() {
    const strip = document.getElementById('cat-switcher');
    if (!strip) return;
    strip.innerHTML = '';

    CATEGORIES.forEach((cat) => {
      const a = document.createElement('a');
      a.href = `${cat.slug}.html`;
      a.className = `cat-pill${cat.slug === this.categorySlug ? ' is-active' : ''}`;
      const num = document.createElement('span');
      num.className = 'cat-pill__num';
      num.textContent = cat.num;
      a.append(num, document.createTextNode(cat.name));
      strip.appendChild(a);
    });
  }

  bindUIEvents() {
    this.searchInput?.addEventListener('input', (e) => {
      this.searchTerm = e.target.value.trim().toLowerCase();
      this.render();
    });

    this.readerCloseBtn?.addEventListener('click', () => this.closeReader());
    this.modal?.addEventListener('click', (e) => {
      if (e.target === this.modal) this.closeReader();
    });

    this.readerPinBtn?.addEventListener('click', async () => {
      if (!this.activeNote) return;
      await this.handleTogglePin(this.activeNote);
      this.updateReaderButtons();
    });

    this.readerSaveBtn?.addEventListener('click', async () => {
      if (!this.activeNote) return;
      await this.handleToggleSave(this.activeNote);
      this.updateReaderButtons();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.modal?.classList.contains('is-active')) {
        this.closeReader();
      }
    });
  }

  async loadData() {
    const auth = await getVerifiedAuth();
    this.user = auth.user;

    const [pinsRes, savedRes] = await Promise.all([
      fetchPinnedNoteIds(this.user?.id),
      this.user ? fetchSavedNoteIds(this.user.id) : Promise.resolve({ ids: new Set() })
    ]);
    this.pinnedIds = pinsRes.ids;
    this.savedIds = savedRes.ids;

    // Load live notes from Supabase (matching both new category slug & legacy aliases)
    let liveNotes = [];
    if (supabase && isSupabaseConfigured()) {
      const { data, error } = await supabase
        .from('notes')
        .select('*')
        .eq('is_published', true)
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data)) {
        liveNotes = data.filter((row) => normalizeCategorySlug(row.pillar) === this.categorySlug);
      }
    }

    if (liveNotes.length > 0) {
      this.notes = liveNotes;
    } else {
      this.notes = FALLBACK_NOTES.filter((n) => normalizeCategorySlug(n.pillar) === this.categorySlug);
    }

    this.render();
  }

  isNotePinned(note) {
    return this.pinnedIds.has(note.id) || Boolean(note.is_featured);
  }

  async handleTogglePin(note) {
    const currentlyUserPinned = this.pinnedIds.has(note.id);
    // If admin-featured and user hasn't explicitly pinned yet, pinning adds to user pins;
    // if already pinned, unpins cleanly.
    const nextTargetPinned = !currentlyUserPinned;

    if (nextTargetPinned) this.pinnedIds.add(note.id);
    else this.pinnedIds.delete(note.id);
    this.render();

    const { pinned } = await togglePinNote(this.user?.id, note.id, currentlyUserPinned);
    if (pinned) this.pinnedIds.add(note.id);
    else this.pinnedIds.delete(note.id);
    this.render();
  }

  async handleToggleSave(note) {
    if (!isUuid(note.id)) return;
    if (!this.user) {
      window.location.href = `../login.html?next=notes/${this.categorySlug}.html`;
      return;
    }

    const currentlySaved = this.savedIds.has(note.id);
    if (currentlySaved) this.savedIds.delete(note.id);
    else this.savedIds.add(note.id);
    this.render();

    const { saved, error } = await toggleSaveNote(this.user.id, note.id, currentlySaved);
    if (error) {
      if (currentlySaved) this.savedIds.add(note.id);
      else this.savedIds.delete(note.id);
    } else if (saved) {
      this.savedIds.add(note.id);
    } else {
      this.savedIds.delete(note.id);
    }
    this.render();
  }

  buildCard(note, { spotlight = false } = {}) {
    const card = document.createElement('article');
    let variant = '';
    if (spotlight) variant = ' note-card--featured';
    else if (note.card_style === 'paper') variant = ' note-card--featured';
    else if (note.card_style === 'berry') variant = ' note-card--berry';
    card.className = `note-card${variant}`;

    const tape = document.createElement('span');
    tape.className = `tape-strip ${note.card_style === 'berry' && !spotlight ? 'tape-strip--cream' : this.categoryMeta.tapeClass}`;
    tape.setAttribute('aria-hidden', 'true');

    const body = document.createElement('div');
    const top = document.createElement('div');
    top.className = 'note-card__top';

    const code = document.createElement('span');
    code.className = 'note-card__code';
    code.textContent = note.code || 'SPAC';

    const badges = document.createElement('div');
    badges.className = 'note-card__badges';

    const userPinned = this.pinnedIds.has(note.id);
    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = `pin-chip-btn${userPinned ? ' is-pinned' : ''}`;
    pinBtn.textContent = userPinned ? '📌 Pinned' : '📌 Pin';
    pinBtn.title = userPinned ? 'Unpin from featured notes' : 'Pin to featured notes';
    pinBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handleTogglePin(note);
    });
    badges.appendChild(pinBtn);

    if (isUuid(note.id)) {
      const saved = this.savedIds.has(note.id);
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = `save-chip-btn${saved ? ' is-saved' : ''}`;
      saveBtn.textContent = saved ? '★' : '☆';
      saveBtn.title = saved ? 'Saved in workspace' : 'Save to workspace';
      saveBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handleToggleSave(note);
      });
      badges.appendChild(saveBtn);
    }

    top.append(code, badges);

    const title = document.createElement('h3');
    title.className = 'note-card__title';
    title.textContent = note.title;

    const summary = document.createElement('p');
    summary.className = 'note-card__summary';
    summary.textContent = note.summary;

    body.append(top, title, summary);

    const footer = document.createElement('div');
    footer.className = 'note-card__meta';
    const rt = document.createElement('span');
    rt.textContent = `${note.read_time_minutes || 6} min read`;
    const cue = document.createElement('span');
    cue.textContent = spotlight && !userPinned && note.is_featured ? '★ Featured · Open ↗' : 'Open note ↗';
    footer.append(rt, cue);

    card.append(tape, body, footer);
    card.addEventListener('click', () => this.openReader(note));
    return card;
  }

  render() {
    // 1. Pinned & Featured Shelf (user-pinned first, then admin-featured)
    const featured = this.notes.filter((n) => this.pinnedIds.has(n.id) || Boolean(n.is_featured));
    featured.sort((a, b) => Number(this.pinnedIds.has(b.id)) - Number(this.pinnedIds.has(a.id)));

    this.featuredGrid.innerHTML = '';
    if (this.featuredCount) {
      this.featuredCount.textContent = `${String(featured.length).padStart(2, '0')} FEATURED`;
    }

    if (featured.length === 0) {
      this.featuredEmpty.hidden = false;
    } else {
      this.featuredEmpty.hidden = true;
      featured.forEach((n) => this.featuredGrid.appendChild(this.buildCard(n, { spotlight: true })));
    }

    // 2. All Section Notes Grid (filtered by search)
    const filtered = this.notes.filter((n) => {
      if (!this.searchTerm) return true;
      const hay = `${n.code} ${n.title} ${n.summary}`.toLowerCase();
      return hay.includes(this.searchTerm);
    });

    this.allGrid.innerHTML = '';
    if (this.allCount) {
      this.allCount.textContent = `${String(filtered.length).padStart(2, '0')} ${filtered.length === 1 ? 'NOTE' : 'NOTES'}`;
    }

    if (filtered.length === 0) {
      this.allEmpty.hidden = false;
    } else {
      this.allEmpty.hidden = true;
      filtered.forEach((n) => this.allGrid.appendChild(this.buildCard(n)));
    }
  }

  updateReaderButtons() {
    if (!this.activeNote) return;
    const pinned = this.pinnedIds.has(this.activeNote.id);
    this.readerPinBtn.classList.toggle('is-active', pinned);
    this.readerPinBtn.textContent = pinned ? '📌 Pinned' : '📌 Pin';

    if (isUuid(this.activeNote.id)) {
      this.readerSaveBtn.hidden = false;
      const saved = this.savedIds.has(this.activeNote.id);
      this.readerSaveBtn.classList.toggle('is-active', saved);
      this.readerSaveBtn.textContent = saved ? '★ Saved' : '☆ Save';
    } else {
      this.readerSaveBtn.hidden = true;
    }
  }

  openReader(note) {
    this.activeNote = note;
    this.readerPillar.textContent = this.categoryMeta.name;
    this.readerMeta.textContent = `${note.code || 'SPAC'} · ${note.read_time_minutes || 6} min read`;
    this.readerTitle.textContent = note.title;
    this.readerSummary.textContent = note.summary;
    this.updateReaderButtons();

    const blocks = normalizeBlocks(note);
    this.readerBlocks.innerHTML = '';

    blocks.forEach((b) => {
      if (b.type === 'break') {
        const safeStyle = ['space', 'line', 'dashed', 'dotted', 'dots', 'splice'].includes(b.style) ? b.style : 'line';
        const safeSize = ['sm', 'md', 'lg'].includes(b.size) ? b.size : 'md';
        const brk = document.createElement('div');
        brk.className = `rt-break rt-break--${safeStyle} rt-break--${safeSize}`;
        brk.setAttribute('role', safeStyle === 'space' ? 'presentation' : 'separator');
        if (safeStyle === 'dots' || safeStyle === 'splice') {
          const orn = document.createElement('span');
          orn.className = 'rt-break__ornament';
          orn.textContent = safeStyle === 'dots' ? '•  •  •' : '✂';
          brk.appendChild(orn);
        }
        this.readerBlocks.appendChild(brk);
      } else if (b.type === 'heading' && b.text?.trim()) {
        const wrap = document.createElement('div');
        wrap.className = 'rb-heading';
        if (b.timecode?.trim()) {
          const t = document.createElement('span');
          t.className = 'rb-time';
          t.textContent = b.timecode.trim();
          wrap.appendChild(t);
        }
        const h = document.createElement('h3');
        h.className = 'rb-h3';
        h.textContent = b.text.trim();
        wrap.appendChild(h);
        this.readerBlocks.appendChild(wrap);
      } else if (b.type === 'text' && b.text?.trim()) {
        const wrap = document.createElement('div');
        wrap.className = 'rb-text rt-content';
        renderRichTextInto(wrap, b.text);
        this.readerBlocks.appendChild(wrap);
      } else if (b.type === 'callout' && b.text?.trim()) {
        const box = document.createElement('div');
        box.className = 'rb-callout rt-content';
        renderRichTextInto(box, b.text);
        this.readerBlocks.appendChild(box);
      } else if (b.type === 'code' && b.code?.trim()) {
        const wrap = document.createElement('div');
        wrap.className = 'rb-code-wrap';
        const head = document.createElement('div');
        head.className = 'rb-code-head';
        const lang = document.createElement('span');
        lang.textContent = b.lang?.trim() || 'snippet';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rb-copy-btn';
        btn.textContent = 'Copy snippet';
        btn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(b.code);
            btn.textContent = 'Copied ✓';
            setTimeout(() => { btn.textContent = 'Copy snippet'; }, 1600);
          } catch {
            btn.textContent = 'Select & Copy';
          }
        });
        head.append(lang, btn);
        const pre = document.createElement('pre');
        pre.className = 'rb-code-pre';
        const code = document.createElement('code');
        code.textContent = b.code;
        pre.appendChild(code);
        wrap.append(head, pre);
        this.readerBlocks.appendChild(wrap);
      } else if (b.type === 'image' && isSafeMediaUrl(b.url)) {
        const fig = document.createElement('figure');
        fig.className = 'rb-figure';
        const img = document.createElement('img');
        img.src = b.url.trim();
        img.alt = b.caption?.trim() || 'Visual';
        img.loading = 'lazy';
        fig.appendChild(img);
        if (b.caption?.trim()) {
          const cap = document.createElement('figcaption');
          cap.className = 'rb-caption';
          cap.textContent = b.caption.trim();
          fig.appendChild(cap);
        }
        this.readerBlocks.appendChild(fig);
      } else if (b.type === 'video' && b.url?.trim()) {
        const parsed = parseVideoEmbed(b.url);
        if (!parsed) return;
        const fig = document.createElement('figure');
        fig.className = 'rb-figure';
        if (parsed.kind === 'iframe' || parsed.kind === 'video') {
          const frame = document.createElement('div');
          frame.className = 'rb-video';
          if (parsed.kind === 'iframe') {
            const iframe = document.createElement('iframe');
            iframe.src = parsed.src;
            iframe.allowFullscreen = true;
            iframe.loading = 'lazy';
            frame.appendChild(iframe);
          } else {
            const vid = document.createElement('video');
            vid.src = parsed.src;
            vid.controls = true;
            vid.playsInline = true;
            vid.preload = 'metadata';
            frame.appendChild(vid);
          }
          fig.appendChild(frame);
        }
        if (b.caption?.trim()) {
          const cap = document.createElement('figcaption');
          cap.className = 'rb-caption';
          cap.textContent = b.caption.trim();
          fig.appendChild(cap);
        }
        this.readerBlocks.appendChild(fig);
      }
    });

    this.modal.classList.add('is-active');
    this.modal.setAttribute('aria-hidden', 'false');
  }

  closeReader() {
    this.modal.classList.remove('is-active');
    this.modal.setAttribute('aria-hidden', 'true');
    this.activeNote = null;
    this.readerBlocks.innerHTML = '';
  }
}

function bootCategoryPage() {
  window.spacCategory = new CategoryPageApp();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootCategoryPage);
} else {
  bootCategoryPage();
}
