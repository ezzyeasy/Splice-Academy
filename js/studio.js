/**
 * SPLICE ACADEMY (SPAC) — BEHANCE-STYLE MODULAR BLOCK CMS
 * Build field notes section-by-section: Heading, Text, Code, Image, Video, Callout
 */

import { supabase } from './supabase-config.js';
import { requireAuth, signOutAndRedirect } from './auth.js';
import { fetchSavedNotes, toggleSaveNote } from './saved-notes.js';
import { normalizeCategorySlug } from './categories.js';
import { renderRichTextInto, createRichTextToolbar } from './rich-text.js';

const PILLAR_LABELS = {
  'craft-theory': 'Craft & Theory',
  'cinematography': 'Cinematography',
  'post-editing': 'Post & Editing',
  'motion-vfx': 'Motion & VFX',
  'brand-graphic': 'Brand Graphic',
  'creative-code': 'Creative Code',
  'marketing-strategic': 'Marketing & Strategic',
  'live-production': 'Live Production',
  'practice-legal': 'Practice & Legal',
  video: 'Post & Editing',
  coding: 'Creative Code',
  audio: 'Live Production',
  workflow: 'Practice & Legal'
};

const BLOCK_META = {
  heading: { label: 'Heading', cls: '' },
  text: { label: 'Text', cls: '' },
  code: { label: 'Code Block', cls: 'block-type-tag--code' },
  image: { label: 'Image', cls: 'block-type-tag--image' },
  video: { label: 'Video', cls: 'block-type-tag--video' },
  callout: { label: 'Tip / Callout', cls: 'block-type-tag--callout' },
  break: { label: 'Break / Divider', cls: 'block-type-tag--break' }
};

const BREAK_STYLES = [
  { id: 'space', label: 'Space' },
  { id: 'line', label: 'Solid Line' },
  { id: 'dashed', label: 'Dashed' },
  { id: 'dotted', label: 'Dotted' },
  { id: 'dots', label: 'Three Dots' },
  { id: 'splice', label: 'Splice ✂' }
];

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 72);
}

function nextNoteCode(notes) {
  let maxNum = 14;
  notes.forEach((n) => {
    const m = String(n.code || '').match(/(\d+)$/);
    if (m) {
      const val = parseInt(m[1], 10);
      if (val > maxNum) maxNum = val;
    }
  });
  return `SPAC-${String(maxNum + 1).padStart(3, '0')}`;
}

function isSafeMediaUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) || /^assets\/[a-zA-Z0-9._/-]+$/.test(trimmed);
}

/**
 * Parses YouTube, Vimeo, or direct MP4/WebM video URLs safely.
 */
function parseVideoEmbed(rawUrl) {
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl.trim())) return null;
  const url = rawUrl.trim();

  // YouTube watch / share / embed / shorts
  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  if (ytMatch) {
    return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${ytMatch[1]}` };
  }

  // Vimeo
  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeoMatch) {
    return { kind: 'iframe', src: `https://player.vimeo.com/video/${vimeoMatch[1]}` };
  }

  // Direct video files (MP4, WebM, MOV, Cloudflare R2)
  if (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url)) {
    return { kind: 'video', src: url };
  }

  return { kind: 'link', src: url };
}

/**
 * Converts legacy notes (steps + video_url + code_snippet) into modular blocks automatically.
 */
function normalizeBlocksFromRow(note) {
  if (Array.isArray(note.blocks) && note.blocks.length > 0) {
    return note.blocks.map((b) => ({ ...b }));
  }

  const converted = [];
  if (note.video_url) {
    converted.push({ type: 'video', url: note.video_url, caption: '' });
  }
  if (Array.isArray(note.steps) && note.steps.length > 0) {
    note.steps.forEach((step) => {
      const m = String(step).match(/^(\d{2}:\d{2})\s*[—-]\s*(.+)$/);
      if (m) {
        converted.push({ type: 'heading', timecode: m[1], text: m[2] });
      } else {
        converted.push({ type: 'callout', text: String(step) });
      }
    });
  }
  if (note.code_snippet) {
    converted.push({
      type: 'code',
      lang: note.code_lang || 'snippet',
      code: note.code_snippet
    });
  }
  return converted;
}

function createEmptyBlock(type) {
  switch (type) {
    case 'heading':
      return { type: 'heading', timecode: '', text: '' };
    case 'text':
      return { type: 'text', text: '' };
    case 'code':
      return { type: 'code', lang: '', code: '' };
    case 'image':
      return { type: 'image', url: '', caption: '' };
    case 'video':
      return { type: 'video', url: '', caption: '' };
    case 'callout':
      return { type: 'callout', text: '' };
    case 'break':
      return { type: 'break', style: 'line', size: 'md' };
    default:
      return { type: 'text', text: '' };
  }
}

class StudioBlockCMS {
  constructor(user, profile) {
    this.user = user;
    this.profile = profile;
    this.notes = [];
    this.selectedId = null;
    this.blocks = [];
    this.filterMode = 'all';
    this.pillarFilter = 'all';
    this.sortMode = 'updated';
    this.layoutMode = 'list'; // 'list' | 'grid'
    this.page = 1;
    this.pageSize = 15;
    this.searchTerm = '';
    this.viewMode = 'edit'; // 'edit' | 'preview'
    this.slugManuallyEdited = false;
    this.confirmDeleteArmed = false;
    this.isDirty = false;

    this.banner = document.getElementById('cms-banner');
    this.modalBanner = document.getElementById('cms-modal-banner');
    this.listEl = document.getElementById('cms-notes-list');
    this.sidebarCounts = document.getElementById('sidebar-counts');
    this.resultCountEl = document.getElementById('cms-result-count');
    this.searchInput = document.getElementById('cms-search');
    this.pillarFilterSelect = document.getElementById('cms-pillar-filter');
    this.sortSelect = document.getElementById('cms-sort-select');
    this.viewListBtn = document.getElementById('cms-view-list');
    this.viewGridBtn = document.getElementById('cms-view-grid');
    this.filterTabs = document.querySelectorAll('.cms-filter-tab');
    this.newNoteBtn = document.getElementById('btn-new-note');

    // Pagination
    this.paginationEl = document.getElementById('cms-pagination');
    this.pageInfoEl = document.getElementById('cms-page-info');
    this.pageNumEl = document.getElementById('cms-page-num');
    this.pagePrevBtn = document.getElementById('cms-page-prev');
    this.pageNextBtn = document.getElementById('cms-page-next');

    // Popup Editor Modal
    this.editorModal = document.getElementById('note-editor-modal');
    this.closeEditorBtn = document.getElementById('btn-close-editor');
    this.cancelEditorBtn = document.getElementById('btn-cancel-editor');

    this.codeLabel = document.getElementById('cms-editor-code-label');
    this.statusBadge = document.getElementById('cms-editor-status-badge');
    this.modeEditBtn = document.getElementById('btn-mode-edit');
    this.modePreviewBtn = document.getElementById('btn-mode-preview');
    this.builderCanvas = document.getElementById('builder-canvas');
    this.previewCanvas = document.getElementById('preview-canvas');

    // Minimal Header Fields
    this.titleInput = document.getElementById('note-title');
    this.summaryInput = document.getElementById('note-summary');
    this.pillarSelect = document.getElementById('note-pillar');
    this.cardStyleSelect = document.getElementById('note-card-style');
    this.readTimeInput = document.getElementById('note-read-time');
    this.publishedCheckbox = document.getElementById('note-is-published');
    this.featuredCheckbox = document.getElementById('note-is-featured');
    this.settingsToggle = document.getElementById('btn-toggle-settings');
    this.settingsDrawer = document.getElementById('editor-settings-drawer');
    this.codeInput = document.getElementById('note-code');
    this.slugInput = document.getElementById('note-slug');

    // Blocks & Actions
    this.blocksStack = document.getElementById('blocks-stack');
    this.addBlockButtons = document.querySelectorAll('[data-add-block]');
    this.blockCountLabel = document.getElementById('block-count-label');
    this.saveBtn = document.getElementById('btn-save-note');
    this.deleteBtn = document.getElementById('btn-delete-note');

    // Preview elements
    this.previewPillar = document.getElementById('preview-pillar');
    this.previewMeta = document.getElementById('preview-meta');
    this.previewTitle = document.getElementById('preview-title');
    this.previewSummary = document.getElementById('preview-summary');
    this.previewBlocks = document.getElementById('preview-blocks');

    this.bindEvents();
    this.loadNotes();
  }

  openEditorModal() {
    if (!this.editorModal) return;
    this.clearModalBanner();
    this.editorModal.classList.add('is-active');
    this.editorModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('has-modal-open');
    const bodyEl = this.editorModal.querySelector('.editor-modal-body');
    if (bodyEl) bodyEl.scrollTop = 0;
  }

  closeEditorModal({ force = false } = {}) {
    if (!this.editorModal) return;
    if (!force && this.isDirty) {
      const ok = window.confirm('You have unsaved changes in this note. Close without saving?');
      if (!ok) return;
    }
    this.isDirty = false;
    this.editorModal.classList.remove('is-active');
    this.editorModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('has-modal-open');
    this.resetDeleteButton();
  }

  showBanner(type, message) {
    this.banner.className = `cms-banner${type ? ` cms-banner--${type}` : ''}`;
    this.banner.innerHTML = message;
    this.banner.hidden = false;
  }

  clearBanner() {
    this.banner.hidden = true;
    this.banner.textContent = '';
  }

  showModalBanner(type, message) {
    if (!this.modalBanner) {
      this.showBanner(type, message);
      return;
    }
    this.modalBanner.className = `cms-banner editor-modal-banner${type ? ` cms-banner--${type}` : ''}`;
    this.modalBanner.innerHTML = message;
    this.modalBanner.hidden = false;
  }

  clearModalBanner() {
    if (!this.modalBanner) return;
    this.modalBanner.hidden = true;
    this.modalBanner.textContent = '';
  }

  bindEvents() {
    this.searchInput.addEventListener('input', (e) => {
      this.searchTerm = e.target.value.trim().toLowerCase();
      this.page = 1;
      this.renderList();
    });

    this.pillarFilterSelect?.addEventListener('change', (e) => {
      this.pillarFilter = e.target.value;
      this.page = 1;
      this.renderList();
    });

    this.sortSelect?.addEventListener('change', (e) => {
      this.sortMode = e.target.value;
      this.page = 1;
      this.renderList();
    });

    this.viewListBtn?.addEventListener('click', () => this.setLayoutMode('list'));
    this.viewGridBtn?.addEventListener('click', () => this.setLayoutMode('grid'));

    this.pagePrevBtn?.addEventListener('click', () => {
      if (this.page > 1) {
        this.page -= 1;
        this.renderList();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });

    this.pageNextBtn?.addEventListener('click', () => {
      this.page += 1;
      this.renderList();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    this.filterTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        this.filterMode = tab.dataset.filter;
        this.page = 1;
        this.filterTabs.forEach((t) => t.classList.toggle('is-active', t === tab));
        this.renderList();
      });
    });

    this.newNoteBtn.addEventListener('click', () => {
      this.clearBanner();
      this.startNewNote();
      this.openEditorModal();
    });

    this.closeEditorBtn?.addEventListener('click', () => this.closeEditorModal());
    this.cancelEditorBtn?.addEventListener('click', () => this.closeEditorModal());

    // Mark dirty on any edit inside the modal so accidental close never loses work
    this.builderCanvas?.addEventListener('input', () => { this.isDirty = true; });
    this.builderCanvas?.addEventListener('change', () => { this.isDirty = true; });

    this.titleInput.addEventListener('input', () => {
      if (!this.selectedId && !this.slugManuallyEdited) {
        this.slugInput.value = slugify(this.titleInput.value);
      }
    });

    this.codeInput.addEventListener('input', () => {
      this.codeLabel.textContent = this.codeInput.value.trim().toUpperCase() || 'NEW NOTE';
    });

    this.slugInput.addEventListener('input', () => {
      this.slugManuallyEdited = this.slugInput.value.trim().length > 0;
    });

    this.publishedCheckbox.addEventListener('change', () => {
      const live = this.publishedCheckbox.checked;
      this.statusBadge.className = `status-badge ${live ? 'status-badge--live' : 'status-badge--draft'}`;
      this.statusBadge.textContent = live ? 'WILL PUBLISH' : 'DRAFT';
    });

    this.settingsToggle.addEventListener('click', () => {
      const hidden = this.settingsDrawer.hidden;
      this.settingsDrawer.hidden = !hidden;
      this.settingsToggle.setAttribute('aria-expanded', String(hidden));
    });

    this.modeEditBtn.addEventListener('click', () => this.setViewMode('edit'));
    this.modePreviewBtn.addEventListener('click', () => this.setViewMode('preview'));

    this.addBlockButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.addBlock;
        this.blocks.push(createEmptyBlock(type));
        this.isDirty = true;
        this.renderBlocks();
        // Focus first input of newly added block
        const lastBlock = this.blocksStack.lastElementChild;
        const firstField = lastBlock?.querySelector('input, textarea');
        if (firstField) firstField.focus();
      });
    });

    this.saveBtn.addEventListener('click', () => this.saveNote());
    this.deleteBtn.addEventListener('click', () => this.handleDelete());
  }

  setLayoutMode(mode) {
    this.layoutMode = mode === 'grid' ? 'grid' : 'list';
    const isGrid = this.layoutMode === 'grid';
    this.viewListBtn?.classList.toggle('is-active', !isGrid);
    this.viewListBtn?.setAttribute('aria-pressed', String(!isGrid));
    this.viewGridBtn?.classList.toggle('is-active', isGrid);
    this.viewGridBtn?.setAttribute('aria-pressed', String(isGrid));
    this.listEl.classList.toggle('is-grid-view', isGrid);
  }

  setViewMode(mode) {
    this.viewMode = mode;
    const isPreview = mode === 'preview';
    this.modeEditBtn.classList.toggle('is-active', !isPreview);
    this.modeEditBtn.setAttribute('aria-selected', String(!isPreview));
    this.modePreviewBtn.classList.toggle('is-active', isPreview);
    this.modePreviewBtn.setAttribute('aria-selected', String(isPreview));

    this.builderCanvas.hidden = isPreview;
    this.previewCanvas.hidden = !isPreview;

    if (isPreview) this.renderPreview();
  }

  async loadNotes() {
    this.listEl.innerHTML = '<div class="cms-empty-list">Loading notes...</div>';

    const { data, error } = await supabase
      .from('notes')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error) {
      this.listEl.innerHTML = '<div class="cms-empty-list">Notes table not ready yet.</div>';
      this.showBanner(
        '',
        'The <code>public.notes</code> table could not be loaded. Make sure you ran the SQL setup in Supabase SQL Editor, then refresh.'
      );
      return;
    }

    this.notes = data || [];
    const liveCount = this.notes.filter((n) => n.is_published).length;
    const draftCount = this.notes.length - liveCount;
    const pinnedCount = this.notes.filter((n) => n.is_featured).length;
    this.sidebarCounts.textContent = `${this.notes.length} TOTAL · ${liveCount} LIVE · ${draftCount} DRAFTS · ${pinnedCount} PINNED`;
    this.renderList();
  }

  async toggleQuickPin(note, btnEl) {
    const nextVal = !note.is_featured;
    btnEl.disabled = true;
    try {
      const { error } = await supabase
        .from('notes')
        .update({ is_featured: nextVal })
        .eq('id', note.id);
      if (error) throw error;
      note.is_featured = nextVal;
      const liveCount = this.notes.filter((n) => n.is_published).length;
      const draftCount = this.notes.length - liveCount;
      const pinnedCount = this.notes.filter((n) => n.is_featured).length;
      this.sidebarCounts.textContent = `${this.notes.length} TOTAL · ${liveCount} LIVE · ${draftCount} DRAFTS · ${pinnedCount} PINNED`;
      this.renderList();
      this.showBanner(
        'success',
        nextVal
          ? `Pinned <strong>${note.code}</strong> to the homepage.`
          : `Unpinned <strong>${note.code}</strong> from the homepage.`
      );
    } catch (err) {
      this.showBanner('error', err?.message || 'Could not update pin state.');
    } finally {
      btnEl.disabled = false;
    }
  }

  renderList() {
    const filtered = this.notes.filter((note) => {
      if (this.filterMode === 'published' && !note.is_published) return false;
      if (this.filterMode === 'drafts' && note.is_published) return false;
      if (this.filterMode === 'pinned' && !note.is_featured) return false;
      if (this.pillarFilter !== 'all' && normalizeCategorySlug(note.pillar) !== this.pillarFilter) {
        return false;
      }
      if (this.searchTerm) {
        const pillarLabel = PILLAR_LABELS[normalizeCategorySlug(note.pillar)] || note.pillar || '';
        const hay = `${note.code} ${note.title} ${note.pillar} ${pillarLabel} ${note.summary}`.toLowerCase();
        if (!hay.includes(this.searchTerm)) return false;
      }
      return true;
    });

    // Sort
    filtered.sort((a, b) => {
      if (this.sortMode === 'title_asc') {
        return String(a.title || '').localeCompare(String(b.title || ''));
      }
      if (this.sortMode === 'code_desc') {
        return String(b.code || '').localeCompare(String(a.code || ''), undefined, { numeric: true });
      }
      if (this.sortMode === 'pinned') {
        if (Boolean(b.is_featured) !== Boolean(a.is_featured)) {
          return b.is_featured ? 1 : -1;
        }
      }
      return new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime();
    });

    if (this.resultCountEl) {
      this.resultCountEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'NOTE' : 'NOTES'}`;
    }

    const totalPages = Math.max(1, Math.ceil(filtered.length / this.pageSize));
    if (this.page > totalPages) this.page = totalPages;
    const startIdx = (this.page - 1) * this.pageSize;
    const pageItems = filtered.slice(startIdx, startIdx + this.pageSize);

    if (this.paginationEl) {
      this.paginationEl.hidden = filtered.length <= this.pageSize;
      if (!this.paginationEl.hidden) {
        const endIdx = Math.min(startIdx + this.pageSize, filtered.length);
        if (this.pageInfoEl) this.pageInfoEl.textContent = `Showing ${startIdx + 1}–${endIdx} of ${filtered.length}`;
        if (this.pageNumEl) this.pageNumEl.textContent = `${this.page} / ${totalPages}`;
        if (this.pagePrevBtn) this.pagePrevBtn.disabled = this.page <= 1;
        if (this.pageNextBtn) this.pageNextBtn.disabled = this.page >= totalPages;
      }
    }

    this.listEl.innerHTML = '';

    if (pageItems.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'cms-empty-list notes-empty-state';
      empty.textContent = this.notes.length === 0
        ? 'No field notes yet. Click "+ New Note" above to start building.'
        : 'No notes match your search or section filter.';
      this.listEl.appendChild(empty);
      return;
    }

    pageItems.forEach((note) => {
      const row = document.createElement('article');
      row.className = 'note-row-card';
      row.tabIndex = 0;
      row.setAttribute('role', 'button');
      row.setAttribute('aria-label', `Edit ${note.title || note.code}`);

      const main = document.createElement('div');
      main.className = 'note-row-card__main';

      const topMeta = document.createElement('div');
      topMeta.className = 'note-row-card__meta';

      const codeSpan = document.createElement('span');
      codeSpan.className = 'note-row-code';
      codeSpan.textContent = note.code || 'NOTE';

      const statusSpan = document.createElement('span');
      statusSpan.className = `status-badge ${note.is_published ? 'status-badge--live' : 'status-badge--draft'}`;
      statusSpan.textContent = note.is_published ? 'LIVE' : 'DRAFT';

      const pillarSlug = normalizeCategorySlug(note.pillar);
      const pillarTag = document.createElement('span');
      pillarTag.className = 'note-row-pillar';
      const dot = document.createElement('span');
      dot.className = `pillar-dot dot-${pillarSlug}`;
      const pTxt = document.createElement('span');
      pTxt.textContent = PILLAR_LABELS[pillarSlug] || note.pillar;
      pillarTag.append(dot, pTxt);

      const readSpan = document.createElement('span');
      readSpan.className = 'note-row-read';
      const blockCount = Array.isArray(note.blocks) ? note.blocks.length : 0;
      readSpan.textContent = `${note.read_time_minutes || 5} min${blockCount ? ` · ${blockCount} blk` : ''}`;

      topMeta.append(codeSpan, statusSpan, pillarTag, readSpan);

      const titleEl = document.createElement('h3');
      titleEl.className = 'note-row-card__title';
      titleEl.textContent = note.title || 'Untitled field note';

      const summaryEl = document.createElement('p');
      summaryEl.className = 'note-row-card__summary';
      summaryEl.textContent = note.summary || 'No short summary added yet.';

      main.append(topMeta, titleEl, summaryEl);

      const actions = document.createElement('div');
      actions.className = 'note-row-card__actions';

      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.className = `note-action-btn note-action-btn--pin${note.is_featured ? ' is-pinned' : ''}`;
      pinBtn.textContent = note.is_featured ? '★ Pinned' : '☆ Pin';
      pinBtn.title = note.is_featured ? 'Unpin from homepage' : 'Pin to homepage';
      pinBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleQuickPin(note, pinBtn);
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'note-action-btn note-action-btn--edit';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.clearBanner();
        this.selectNote(note);
        this.openEditorModal();
      });

      actions.append(pinBtn, editBtn);
      row.append(main, actions);

      const openThisNote = () => {
        this.clearBanner();
        this.selectNote(note);
        this.openEditorModal();
      };

      row.addEventListener('click', openThisNote);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openThisNote();
        }
      });

      this.listEl.appendChild(row);
    });
  }

  startNewNote() {
    this.selectedId = null;
    this.slugManuallyEdited = false;
    this.resetDeleteButton();
    this.setViewMode('edit');

    const code = nextNoteCode(this.notes);
    this.codeLabel.textContent = code;
    this.statusBadge.className = 'status-badge status-badge--draft';
    this.statusBadge.textContent = 'NEW';

    this.titleInput.value = '';
    this.summaryInput.value = '';
    this.codeInput.value = code;
    this.slugInput.value = '';
    this.pillarSelect.value = 'craft-theory';
    this.cardStyleSelect.value = 'dark';
    this.readTimeInput.value = '8';
    this.publishedCheckbox.checked = true;
    if (this.featuredCheckbox) this.featuredCheckbox.checked = false;

    // Start with one clean Text block so the canvas feels immediately inviting
    this.blocks = [createEmptyBlock('text')];
    this.deleteBtn.hidden = true;
    this.saveBtn.textContent = 'Publish Note';
    this.isDirty = false;

    this.renderBlocks();
    requestAnimationFrame(() => this.titleInput.focus());
  }

  selectNote(note) {
    this.selectedId = note.id;
    this.slugManuallyEdited = true;
    this.resetDeleteButton();
    this.setViewMode('edit');

    this.codeLabel.textContent = note.code || 'NOTE';
    this.statusBadge.className = `status-badge ${note.is_published ? 'status-badge--live' : 'status-badge--draft'}`;
    this.statusBadge.textContent = note.is_published ? 'LIVE' : 'DRAFT';

    this.titleInput.value = note.title || '';
    this.summaryInput.value = note.summary || '';
    this.codeInput.value = note.code || '';
    this.slugInput.value = note.slug || '';
    this.pillarSelect.value = normalizeCategorySlug(note.pillar);
    this.cardStyleSelect.value = note.card_style || 'dark';
    this.readTimeInput.value = String(note.read_time_minutes || 5);
    this.publishedCheckbox.checked = Boolean(note.is_published);
    if (this.featuredCheckbox) this.featuredCheckbox.checked = Boolean(note.is_featured);

    this.blocks = normalizeBlocksFromRow(note);
    this.deleteBtn.hidden = false;
    this.saveBtn.textContent = 'Save Changes';
    this.isDirty = false;

    this.renderBlocks();
  }

  /* ------------------------------------------------------------------------
     RENDER MODULAR BLOCK BUILDER CARDS
     ------------------------------------------------------------------------ */
  renderBlocks() {
    this.blocksStack.innerHTML = '';
    this.blockCountLabel.textContent = `${this.blocks.length} ${this.blocks.length === 1 ? 'SECTION' : 'SECTIONS'}`;

    if (this.blocks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'blocks-empty';
      empty.textContent = 'No sections yet. Pick Text, Heading, Code, Image, Video, or Tip below to start building.';
      this.blocksStack.appendChild(empty);
      return;
    }

    this.blocks.forEach((block, index) => {
      const meta = BLOCK_META[block.type] || BLOCK_META.text;
      const card = document.createElement('div');
      card.className = 'block-card';

      // Top bar with type tag & reorder/duplicate/remove buttons
      const bar = document.createElement('div');
      bar.className = 'block-card__bar';

      const tag = document.createElement('span');
      tag.className = `block-type-tag ${meta.cls}`;
      tag.textContent = `${String(index + 1).padStart(2, '0')} · ${meta.label}`;

      const ctrls = document.createElement('div');
      ctrls.className = 'block-controls';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'block-ctrl-btn';
      upBtn.textContent = '↑';
      upBtn.title = 'Move section up';
      upBtn.disabled = index === 0;
      upBtn.addEventListener('click', () => {
        [this.blocks[index - 1], this.blocks[index]] = [this.blocks[index], this.blocks[index - 1]];
        this.renderBlocks();
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'block-ctrl-btn';
      downBtn.textContent = '↓';
      downBtn.title = 'Move section down';
      downBtn.disabled = index === this.blocks.length - 1;
      downBtn.addEventListener('click', () => {
        [this.blocks[index + 1], this.blocks[index]] = [this.blocks[index], this.blocks[index + 1]];
        this.renderBlocks();
      });

      const dupBtn = document.createElement('button');
      dupBtn.type = 'button';
      dupBtn.className = 'block-ctrl-btn';
      dupBtn.textContent = 'Copy';
      dupBtn.title = 'Duplicate section';
      dupBtn.addEventListener('click', () => {
        this.blocks.splice(index + 1, 0, { ...block });
        this.renderBlocks();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'block-ctrl-btn block-ctrl-btn--del';
      delBtn.textContent = '×';
      delBtn.title = 'Remove section';
      delBtn.addEventListener('click', () => {
        this.blocks.splice(index, 1);
        this.renderBlocks();
      });

      ctrls.append(upBtn, downBtn, dupBtn, delBtn);
      bar.append(tag, ctrls);

      const body = document.createElement('div');
      body.className = 'block-card__body';

      if (block.type === 'heading') {
        const row = document.createElement('div');
        row.className = 'block-row-2';

        const timeInput = document.createElement('input');
        timeInput.type = 'text';
        timeInput.className = 'block-input font-mono';
        timeInput.placeholder = '00:00 (opt)';
        timeInput.value = block.timecode || '';
        timeInput.addEventListener('input', (e) => { block.timecode = e.target.value; });

        const textInput = document.createElement('input');
        textInput.type = 'text';
        textInput.className = 'block-input block-input--heading';
        textInput.placeholder = 'Section heading...';
        textInput.value = block.text || '';
        textInput.addEventListener('input', (e) => { block.text = e.target.value; });

        row.append(timeInput, textInput);
        body.appendChild(row);
      } else if (block.type === 'text' || block.type === 'callout') {
        const ta = document.createElement('textarea');
        ta.className = 'block-textarea';
        ta.placeholder = block.type === 'callout'
          ? 'Write a key studio tip, warning, or takeaway... (supports **bold**, *italic*, - bullets)'
          : 'Write your explanation or breakdown here... (select text & use B, I, • List above)';
        ta.value = block.text || '';
        ta.addEventListener('input', (e) => { block.text = e.target.value; });
        const toolbar = createRichTextToolbar(ta);
        body.append(toolbar, ta);
      } else if (block.type === 'code') {
        const langInput = document.createElement('input');
        langInput.type = 'text';
        langInput.className = 'block-input font-mono';
        langInput.placeholder = 'Language or filename (e.g. bash · ffmpeg)';
        langInput.value = block.lang || '';
        langInput.addEventListener('input', (e) => { block.lang = e.target.value; });

        const codeArea = document.createElement('textarea');
        codeArea.className = 'block-textarea block-textarea--code';
        codeArea.placeholder = '// Paste code snippet...';
        codeArea.value = block.code || '';
        codeArea.addEventListener('input', (e) => { block.code = e.target.value; });

        body.append(langInput, codeArea);
      } else if (block.type === 'image') {
        const urlInput = document.createElement('input');
        urlInput.type = 'url';
        urlInput.className = 'block-input';
        urlInput.placeholder = 'Image URL (https://... or assets/frame.jpg)';
        urlInput.value = block.url || '';

        const previewWrap = document.createElement('div');
        previewWrap.className = 'block-media-preview';
        previewWrap.hidden = true;

        const updateImagePreview = (val) => {
          previewWrap.innerHTML = '';
          if (isSafeMediaUrl(val)) {
            const img = document.createElement('img');
            img.src = val.trim();
            img.alt = block.caption || 'Preview';
            previewWrap.appendChild(img);
            previewWrap.hidden = false;
          } else {
            previewWrap.hidden = true;
          }
        };

        urlInput.addEventListener('input', (e) => {
          block.url = e.target.value;
          updateImagePreview(block.url);
        });
        updateImagePreview(block.url);

        const capInput = document.createElement('input');
        capInput.type = 'text';
        capInput.className = 'block-input';
        capInput.placeholder = 'Optional caption...';
        capInput.value = block.caption || '';
        capInput.addEventListener('input', (e) => { block.caption = e.target.value; });

        body.append(urlInput, previewWrap, capInput);
      } else if (block.type === 'video') {
        const urlInput = document.createElement('input');
        urlInput.type = 'url';
        urlInput.className = 'block-input';
        urlInput.placeholder = 'YouTube, Vimeo, or direct .mp4 / Cloudflare R2 URL';
        urlInput.value = block.url || '';

        const previewWrap = document.createElement('div');
        previewWrap.className = 'block-media-preview';
        previewWrap.hidden = true;

        const updateVideoPreview = (val) => {
          previewWrap.innerHTML = '';
          const parsed = parseVideoEmbed(val);
          if (!parsed || parsed.kind === 'link') {
            previewWrap.hidden = true;
            return;
          }
          if (parsed.kind === 'iframe') {
            const iframe = document.createElement('iframe');
            iframe.src = parsed.src;
            iframe.allowFullscreen = true;
            iframe.loading = 'lazy';
            previewWrap.appendChild(iframe);
          } else if (parsed.kind === 'video') {
            const vid = document.createElement('video');
            vid.src = parsed.src;
            vid.controls = true;
            vid.playsInline = true;
            vid.preload = 'metadata';
            previewWrap.appendChild(vid);
          }
          previewWrap.hidden = false;
        };

        urlInput.addEventListener('input', (e) => {
          block.url = e.target.value;
          updateVideoPreview(block.url);
        });
        updateVideoPreview(block.url);

        const capInput = document.createElement('input');
        capInput.type = 'text';
        capInput.className = 'block-input';
        capInput.placeholder = 'Optional video caption...';
        capInput.value = block.caption || '';
        capInput.addEventListener('input', (e) => { block.caption = e.target.value; });

        body.append(urlInput, previewWrap, capInput);
      } else if (block.type === 'break') {
        if (!block.style) block.style = 'line';
        if (!block.size) block.size = 'md';

        const pickerRow = document.createElement('div');
        pickerRow.className = 'break-picker-row';

        const stylesWrap = document.createElement('div');
        stylesWrap.className = 'break-style-pills';

        const livePreview = document.createElement('div');
        livePreview.className = 'break-live-preview';

        const updateBreakPreview = () => {
          livePreview.innerHTML = '';
          livePreview.appendChild(createBreakElement(block.style, block.size));
        };

        BREAK_STYLES.forEach(({ id, label }) => {
          const pill = document.createElement('button');
          pill.type = 'button';
          pill.className = `break-pill${block.style === id ? ' is-active' : ''}`;
          pill.textContent = label;
          pill.addEventListener('click', () => {
            block.style = id;
            this.isDirty = true;
            stylesWrap.querySelectorAll('.break-pill').forEach((p) => p.classList.toggle('is-active', p === pill));
            updateBreakPreview();
          });
          stylesWrap.appendChild(pill);
        });

        const sizeSelect = document.createElement('select');
        sizeSelect.className = 'meta-pill-select break-size-select';
        sizeSelect.setAttribute('aria-label', 'Break spacing size');
        [
          ['sm', 'Spacing: Small'],
          ['md', 'Spacing: Medium'],
          ['lg', 'Spacing: Large']
        ].forEach(([val, text]) => {
          const opt = document.createElement('option');
          opt.value = val;
          opt.textContent = text;
          if (block.size === val) opt.selected = true;
          sizeSelect.appendChild(opt);
        });
        sizeSelect.addEventListener('change', (e) => {
          block.size = e.target.value;
          this.isDirty = true;
          updateBreakPreview();
        });

        pickerRow.append(stylesWrap, sizeSelect);
        updateBreakPreview();
        body.append(pickerRow, livePreview);
      }

      card.append(bar, body);
      this.blocksStack.appendChild(card);
    });
  }

  /* ------------------------------------------------------------------------
     LIVE PAPER READER PREVIEW
     ------------------------------------------------------------------------ */
  renderPreview() {
    const pillar = this.pillarSelect.value;
    this.previewPillar.textContent = PILLAR_LABELS[pillar] || pillar;
    this.previewMeta.textContent = `${this.codeInput.value.trim().toUpperCase() || 'SPAC'} · ${this.readTimeInput.value || 5} min read`;
    this.previewTitle.textContent = this.titleInput.value.trim() || 'Untitled field note';
    this.previewSummary.textContent = this.summaryInput.value.trim() || '';
    renderBlocksIntoContainer(this.previewBlocks, this.blocks, { enableCopy: false });
  }

  /* ------------------------------------------------------------------------
     SAVE & DELETE IN SUPABASE
     ------------------------------------------------------------------------ */
  resetDeleteButton() {
    this.confirmDeleteArmed = false;
    this.deleteBtn.textContent = 'Delete Note';
  }

  async saveNote() {
    this.clearBanner();
    this.clearModalBanner();

    const title = this.titleInput.value.trim();
    const summary = this.summaryInput.value.trim();
    const code = (this.codeInput.value.trim() || nextNoteCode(this.notes)).toUpperCase();
    const slug = slugify(this.slugInput.value || title);
    const readTime = Math.max(1, parseInt(this.readTimeInput.value, 10) || 5);

    if (!title || !summary) {
      this.showModalBanner('error', 'Please add at least a Title and a short Summary before saving.');
      if (!title) this.titleInput.focus();
      else this.summaryInput.focus();
      return;
    }

    // Clean out completely blank blocks
    const cleanedBlocks = this.blocks.filter((b) => {
      if (b.type === 'break') return true;
      if (b.type === 'code') return Boolean(b.code?.trim());
      if (b.type === 'image' || b.type === 'video') return Boolean(b.url?.trim());
      return Boolean(b.text?.trim());
    });

    // Sync legacy columns cleanly for backward compatibility
    const firstCode = cleanedBlocks.find((b) => b.type === 'code');
    const firstVideo = cleanedBlocks.find((b) => b.type === 'video');
    const legacySteps = cleanedBlocks
      .filter((b) => b.type === 'heading' || b.type === 'callout')
      .map((b) => (b.timecode ? `${b.timecode} — ${b.text}` : b.text));

    const payload = {
      title,
      code,
      slug,
      pillar: this.pillarSelect.value,
      read_time_minutes: readTime,
      card_style: this.cardStyleSelect.value,
      summary,
      blocks: cleanedBlocks,
      steps: legacySteps,
      code_lang: firstCode?.lang?.trim() || null,
      code_snippet: firstCode?.code || null,
      video_url: firstVideo?.url?.trim() || null,
      is_published: this.publishedCheckbox.checked,
      is_featured: Boolean(this.featuredCheckbox?.checked),
      author_id: this.user.id
    };

    this.saveBtn.disabled = true;
    this.saveBtn.textContent = 'Saving...';

    try {
      let saved;
      if (this.selectedId) {
        const { data, error } = await supabase
          .from('notes')
          .update(payload)
          .eq('id', this.selectedId)
          .select()
          .single();
        if (error) throw error;
        saved = data;
      } else {
        const { data, error } = await supabase
          .from('notes')
          .insert(payload)
          .select()
          .single();
        if (error) throw error;
        saved = data;
      }

      this.selectedId = saved.id;
      await this.loadNotes();
      this.closeEditorModal({ force: true });
      this.showBanner(
        'success',
        saved.is_published
          ? `Saved & published <strong>${saved.code}</strong> (${cleanedBlocks.length} sections) — live on the site.`
          : `Saved <strong>${saved.code}</strong> as a private draft.`
      );
    } catch (err) {
      const msg = err?.message || 'Could not save note.';
      if (msg.toLowerCase().includes('blocks')) {
        this.showModalBanner(
          'error',
          'The <code>blocks</code> jsonb column is missing on <code>public.notes</code> in Supabase.'
        );
      } else {
        this.showModalBanner('error', msg);
      }
    } finally {
      this.saveBtn.disabled = false;
      this.saveBtn.textContent = this.selectedId ? 'Save Changes' : 'Publish Note';
    }
  }

  async handleDelete() {
    if (!this.selectedId) return;

    if (!this.confirmDeleteArmed) {
      this.confirmDeleteArmed = true;
      this.deleteBtn.textContent = 'Click again to confirm';
      setTimeout(() => {
        if (this.confirmDeleteArmed) this.resetDeleteButton();
      }, 4000);
      return;
    }

    this.deleteBtn.disabled = true;
    this.deleteBtn.textContent = 'Deleting...';

    try {
      const { error } = await supabase.from('notes').delete().eq('id', this.selectedId);
      if (error) throw error;
      this.selectedId = null;
      await this.loadNotes();
      this.closeEditorModal({ force: true });
      this.showBanner('success', 'Note deleted from Supabase.');
    } catch (err) {
      this.showModalBanner('error', err?.message || 'Failed to delete note.');
    } finally {
      this.deleteBtn.disabled = false;
      this.resetDeleteButton();
    }
  }
}

function createBreakElement(style = 'line', size = 'md') {
  const safeStyle = ['space', 'line', 'dashed', 'dotted', 'dots', 'splice'].includes(style) ? style : 'line';
  const safeSize = ['sm', 'md', 'lg'].includes(size) ? size : 'md';
  const wrap = document.createElement('div');
  wrap.className = `rt-break rt-break--${safeStyle} rt-break--${safeSize}`;
  wrap.setAttribute('role', safeStyle === 'space' ? 'presentation' : 'separator');
  if (safeStyle === 'dots') {
    const span = document.createElement('span');
    span.className = 'rt-break__ornament';
    span.textContent = '•  •  •';
    wrap.appendChild(span);
  } else if (safeStyle === 'splice') {
    const span = document.createElement('span');
    span.className = 'rt-break__ornament';
    span.textContent = '✂';
    wrap.appendChild(span);
  }
  return wrap;
}

/* ==========================================================================
   SHARED BLOCK RENDERER (Used by CMS Preview & Workspace Saved Note Reader)
   ========================================================================== */
function renderBlocksIntoContainer(container, blocks, { enableCopy = true } = {}) {
  container.innerHTML = '';

  blocks.forEach((block) => {
    if (block.type === 'break') {
      container.appendChild(createBreakElement(block.style, block.size));
    } else if (block.type === 'heading' && block.text?.trim()) {
      const wrap = document.createElement('div');
      wrap.className = 'nb-heading';
      if (block.timecode?.trim()) {
        const t = document.createElement('span');
        t.className = 'nb-heading__time';
        t.textContent = block.timecode.trim();
        wrap.appendChild(t);
      }
      const h = document.createElement('h3');
      h.className = 'nb-heading__text';
      h.textContent = block.text.trim();
      wrap.appendChild(h);
      container.appendChild(wrap);
    } else if (block.type === 'text' && block.text?.trim()) {
      const wrap = document.createElement('div');
      wrap.className = 'nb-text rt-content';
      renderRichTextInto(wrap, block.text);
      container.appendChild(wrap);
    } else if (block.type === 'callout' && block.text?.trim()) {
      const box = document.createElement('div');
      box.className = 'nb-callout rt-content';
      renderRichTextInto(box, block.text);
      container.appendChild(box);
    } else if (block.type === 'code' && block.code?.trim()) {
      const wrap = document.createElement('div');
      wrap.className = 'nb-code-wrap';
      const head = document.createElement('div');
      head.className = 'nb-code-head';
      const langSpan = document.createElement('span');
      langSpan.textContent = block.lang?.trim() || 'snippet';
      head.appendChild(langSpan);

      if (enableCopy) {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'nb-copy-btn';
        copyBtn.textContent = 'Copy snippet';
        copyBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(block.code);
            copyBtn.textContent = 'Copied ✓';
            setTimeout(() => { copyBtn.textContent = 'Copy snippet'; }, 1600);
          } catch {
            copyBtn.textContent = 'Select & Copy';
          }
        });
        head.appendChild(copyBtn);
      }

      const pre = document.createElement('pre');
      pre.className = 'nb-code-pre';
      const code = document.createElement('code');
      code.textContent = block.code;
      pre.appendChild(code);
      wrap.append(head, pre);
      container.appendChild(wrap);
    } else if (block.type === 'image' && isSafeMediaUrl(block.url)) {
      const fig = document.createElement('figure');
      fig.className = 'nb-figure';
      const img = document.createElement('img');
      img.src = block.url.trim();
      img.alt = block.caption?.trim() || 'Note visual';
      img.loading = 'lazy';
      fig.appendChild(img);
      if (block.caption?.trim()) {
        const cap = document.createElement('figcaption');
        cap.className = 'nb-caption';
        cap.textContent = block.caption.trim();
        fig.appendChild(cap);
      }
      container.appendChild(fig);
    } else if (block.type === 'video' && block.url?.trim()) {
      const parsed = parseVideoEmbed(block.url);
      if (!parsed) return;
      const fig = document.createElement('figure');
      fig.className = 'nb-figure';
      if (parsed.kind === 'iframe' || parsed.kind === 'video') {
        const frame = document.createElement('div');
        frame.className = 'nb-video-frame';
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
      if (block.caption?.trim()) {
        const cap = document.createElement('figcaption');
        cap.className = 'nb-caption';
        cap.textContent = block.caption.trim();
        fig.appendChild(cap);
      }
      container.appendChild(fig);
    }
  });
}

/* ==========================================================================
   SAVED NOTES WORKSPACE CONTROLLER (Members & Admins)
   ========================================================================== */
class SavedNotesWorkspace {
  constructor(user, { onCountChange = null } = {}) {
    this.user = user;
    this.onCountChange = onCountChange;
    this.items = [];
    this.searchTerm = '';
    this.activeNote = null;

    this.gridEl = document.getElementById('saved-notes-grid');
    this.emptyEl = document.getElementById('saved-empty-state');
    this.bannerEl = document.getElementById('saved-banner');
    this.countEl = document.getElementById('saved-count-label');
    this.searchInput = document.getElementById('saved-search');

    // Reader modal elements
    this.modal = document.getElementById('studio-reader-modal');
    this.srPillar = document.getElementById('sr-pillar');
    this.srMeta = document.getElementById('sr-meta');
    this.srTitle = document.getElementById('sr-title');
    this.srSummary = document.getElementById('sr-summary');
    this.srBlocks = document.getElementById('sr-blocks');
    this.srCloseBtn = document.getElementById('sr-close-btn');
    this.srRemoveBtn = document.getElementById('sr-remove-btn');

    this.bindEvents();
    this.load();
  }

  bindEvents() {
    this.searchInput?.addEventListener('input', (e) => {
      this.searchTerm = e.target.value.trim().toLowerCase();
      this.render();
    });

    this.srCloseBtn?.addEventListener('click', () => this.closeReader());
    this.modal?.addEventListener('click', (e) => {
      if (e.target === this.modal) this.closeReader();
    });

    this.srRemoveBtn?.addEventListener('click', async () => {
      if (!this.activeNote) return;
      const targetId = this.activeNote.id;
      this.closeReader();
      await this.removeNote(targetId);
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.modal?.classList.contains('is-active')) {
        this.closeReader();
      }
    });
  }

  async load() {
    if (!this.gridEl) return;
    this.bannerEl.hidden = true;

    const { items, tableReady, error } = await fetchSavedNotes(this.user.id);

    if (!tableReady) {
      this.items = [];
      this.gridEl.innerHTML = '';
      this.emptyEl.hidden = true;
      this.bannerEl.className = 'cms-banner';
      this.bannerEl.innerHTML =
        'The <code>public.saved_notes</code> table is not configured in Supabase yet.';
      this.bannerEl.hidden = false;
      this.updateCount(0);
      return;
    }

    if (error) {
      this.bannerEl.className = 'cms-banner cms-banner--error';
      this.bannerEl.textContent = error.message || 'Could not load saved notes.';
      this.bannerEl.hidden = false;
      return;
    }

    this.items = items;
    this.updateCount(items.length);
    this.render();
  }

  updateCount(count) {
    if (this.countEl) {
      this.countEl.textContent = `${String(count).padStart(2, '0')} SAVED`;
    }
    if (typeof this.onCountChange === 'function') {
      this.onCountChange(count);
    }
  }

  async removeNote(noteId) {
    const { error } = await toggleSaveNote(this.user.id, noteId, true);
    if (error) {
      this.bannerEl.className = 'cms-banner cms-banner--error';
      this.bannerEl.textContent = error.message || 'Could not remove saved note.';
      this.bannerEl.hidden = false;
      return;
    }
    this.items = this.items.filter((item) => item.id !== noteId);
    this.updateCount(this.items.length);
    this.render();
  }

  openReader(note) {
    if (!this.modal) return;
    this.activeNote = note;
    this.srPillar.textContent = PILLAR_LABELS[note.pillar] || note.pillar;
    this.srMeta.textContent = `${note.code || 'SPAC'} · ${note.read_time_minutes || 5} min read`;
    this.srTitle.textContent = note.title || 'Field Note';
    this.srSummary.textContent = note.summary || '';

    const blocks = normalizeBlocksFromRow(note);
    renderBlocksIntoContainer(this.srBlocks, blocks, { enableCopy: true });

    this.modal.classList.add('is-active');
    this.modal.setAttribute('aria-hidden', 'false');
  }

  closeReader() {
    if (!this.modal) return;
    this.modal.classList.remove('is-active');
    this.modal.setAttribute('aria-hidden', 'true');
    this.activeNote = null;
    if (this.srBlocks) this.srBlocks.innerHTML = '';
  }

  render() {
    this.gridEl.innerHTML = '';

    const filtered = this.items.filter((note) => {
      if (!this.searchTerm) return true;
      const hay = `${note.code} ${note.title} ${note.summary} ${note.pillar}`.toLowerCase();
      return hay.includes(this.searchTerm);
    });

    if (this.items.length === 0) {
      this.emptyEl.hidden = false;
      return;
    }

    this.emptyEl.hidden = true;

    if (filtered.length === 0) {
      const msg = document.createElement('div');
      msg.className = 'cms-empty-list';
      msg.textContent = 'No saved notes match your search.';
      this.gridEl.appendChild(msg);
      return;
    }

    filtered.forEach((note) => {
      const card = document.createElement('article');
      card.className = 'saved-card';

      const body = document.createElement('div');
      const head = document.createElement('div');
      head.className = 'saved-card__head';

      const pillarWrap = document.createElement('span');
      pillarWrap.className = 'saved-card__pillar';
      const dot = document.createElement('span');
      dot.className = `pillar-dot dot-${note.pillar}`;
      pillarWrap.append(dot, document.createTextNode(PILLAR_LABELS[note.pillar] || note.pillar));

      const codeSpan = document.createElement('span');
      codeSpan.textContent = note.code || 'SPAC';
      head.append(pillarWrap, codeSpan);

      const titleEl = document.createElement('h3');
      titleEl.className = 'saved-card__title';
      titleEl.textContent = note.title;

      const sumEl = document.createElement('p');
      sumEl.className = 'saved-card__summary';
      sumEl.textContent = note.summary;

      body.append(head, titleEl, sumEl);

      const footer = document.createElement('div');
      footer.className = 'saved-card__footer';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'saved-card__open';
      openBtn.textContent = 'Open note ↗';
      openBtn.addEventListener('click', () => this.openReader(note));

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'saved-card__remove';
      removeBtn.textContent = 'Remove';
      removeBtn.addEventListener('click', () => this.removeNote(note.id));

      footer.append(openBtn, removeBtn);
      card.append(body, footer);
      this.gridEl.appendChild(card);
    });
  }
}

/* ==========================================================================
   ADMIN DOWNLOADABLE ASSETS MANAGER (GOOGLE DRIVE VAULT)
   ========================================================================== */
class StudioAssetsManager {
  constructor(user, { onCountChange = null } = {}) {
    this.user = user;
    this.onCountChange = onCountChange;
    this.items = [];
    this.selectedId = null;
    this.confirmDeleteArmed = false;

    this.banner = document.getElementById('assets-banner');
    this.listEl = document.getElementById('cms-assets-list');
    this.countsEl = document.getElementById('assets-sidebar-counts');
    this.newBtn = document.getElementById('btn-new-asset');
    this.statusBadge = document.getElementById('asset-status-badge');
    this.saveBtn = document.getElementById('btn-save-asset');
    this.deleteBtn = document.getElementById('btn-delete-asset');

    this.form = document.getElementById('asset-editor-form');
    this.titleInput = document.getElementById('asset-title');
    this.catSelect = document.getElementById('asset-category');
    this.typeInput = document.getElementById('asset-file-type');
    this.sizeInput = document.getElementById('asset-file-size');
    this.urlInput = document.getElementById('asset-drive-url');
    this.descInput = document.getElementById('asset-description');
    this.pubCheckbox = document.getElementById('asset-is-published');
    this.featuredCheckbox = document.getElementById('asset-is-featured');

    this.bindEvents();
    this.load();
  }

  showBanner(type, html) {
    this.banner.className = `cms-banner${type ? ` cms-banner--${type}` : ''}`;
    this.banner.innerHTML = html;
    this.banner.hidden = false;
  }

  clearBanner() {
    this.banner.hidden = true;
    this.banner.textContent = '';
  }

  bindEvents() {
    this.newBtn?.addEventListener('click', () => {
      this.clearBanner();
      this.startNew();
    });

    this.saveBtn?.addEventListener('click', () => this.save());
    this.form?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.save();
    });

    this.deleteBtn?.addEventListener('click', () => this.handleDelete());
  }

  async load() {
    if (!this.listEl) return;
    this.listEl.innerHTML = '<div class="cms-empty-list">Loading assets...</div>';

    const { data, error } = await supabase
      .from('assets')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      this.listEl.innerHTML = '<div class="cms-empty-list">Assets table not ready yet.</div>';
      this.showBanner(
        '',
        'The <code>public.assets</code> table is not configured in Supabase yet.'
      );
      this.startNew();
      return;
    }

    this.items = data || [];
    if (this.countsEl) {
      this.countsEl.textContent = `Assets Vault (${this.items.length})`;
    }
    if (typeof this.onCountChange === 'function') {
      this.onCountChange(this.items.length);
    }

    this.renderList();

    if (this.selectedId) {
      const match = this.items.find((a) => a.id === this.selectedId);
      if (match) {
        this.select(match);
        return;
      }
    }

    if (this.items.length > 0) this.select(this.items[0]);
    else this.startNew();
  }

  renderList() {
    this.listEl.innerHTML = '';
    if (this.items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'cms-empty-list';
      empty.textContent = 'No assets yet. Click "+ New Asset" to add a Google Drive pack.';
      this.listEl.appendChild(empty);
      return;
    }

    this.items.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cms-note-item${item.id === this.selectedId ? ' is-selected' : ''}`;

      const top = document.createElement('div');
      top.className = 'cms-note-item__top';
      const cat = document.createElement('span');
      cat.textContent = item.category || 'Resource';
      const badge = document.createElement('span');
      badge.className = `status-badge ${item.is_published ? 'status-badge--live' : 'status-badge--draft'}`;
      badge.textContent = item.is_published ? (item.is_featured ? '★ FEATURED' : 'LIVE') : 'HIDDEN';
      top.append(cat, badge);

      const title = document.createElement('div');
      title.className = 'cms-note-item__title';
      title.textContent = item.title;

      const meta = document.createElement('div');
      meta.className = 'cms-note-item__meta';
      meta.textContent = [item.file_type, item.file_size].filter(Boolean).join(' · ') || 'Google Drive';

      btn.append(top, title, meta);
      btn.addEventListener('click', () => {
        this.clearBanner();
        this.select(item);
      });
      this.listEl.appendChild(btn);
    });
  }

  resetDelete() {
    this.confirmDeleteArmed = false;
    this.deleteBtn.textContent = 'Delete Asset';
  }

  startNew() {
    this.selectedId = null;
    this.resetDelete();
    this.statusBadge.className = 'status-badge status-badge--draft';
    this.statusBadge.textContent = 'NEW';
    this.titleInput.value = '';
    this.catSelect.value = 'LUTs';
    this.typeInput.value = 'ZIP';
    this.sizeInput.value = '';
    this.urlInput.value = '';
    this.descInput.value = '';
    this.pubCheckbox.checked = true;
    if (this.featuredCheckbox) this.featuredCheckbox.checked = true;
    this.deleteBtn.hidden = true;
    this.saveBtn.textContent = 'Add Asset';
    this.renderList();
    this.titleInput.focus();
  }

  select(item) {
    this.selectedId = item.id;
    this.resetDelete();
    this.statusBadge.className = `status-badge ${item.is_published ? 'status-badge--live' : 'status-badge--draft'}`;
    this.statusBadge.textContent = item.is_published ? 'LIVE' : 'HIDDEN';
    this.titleInput.value = item.title || '';
    this.catSelect.value = item.category || 'LUTs';
    this.typeInput.value = item.file_type || 'ZIP';
    this.sizeInput.value = item.file_size || '';
    this.urlInput.value = item.drive_url || '';
    this.descInput.value = item.description || '';
    this.pubCheckbox.checked = Boolean(item.is_published);
    if (this.featuredCheckbox) this.featuredCheckbox.checked = Boolean(item.is_featured);
    this.deleteBtn.hidden = false;
    this.saveBtn.textContent = 'Save Changes';
    this.renderList();
  }

  async save() {
    this.clearBanner();
    const title = this.titleInput.value.trim();
    const driveUrl = this.urlInput.value.trim();
    const description = this.descInput.value.trim();

    if (!title || !driveUrl || !description) {
      this.showBanner('error', 'Asset Name, Google Drive Link, and Description are required.');
      return;
    }

    if (!/^https?:\/\//i.test(driveUrl)) {
      this.showBanner('error', 'Google Drive link must start with https://');
      return;
    }

    const payload = {
      title,
      category: this.catSelect.value,
      file_type: this.typeInput.value.trim() || 'ZIP',
      file_size: this.sizeInput.value.trim() || null,
      drive_url: driveUrl,
      description,
      is_published: this.pubCheckbox.checked,
      is_featured: Boolean(this.featuredCheckbox?.checked),
      created_by: this.user.id
    };

    this.saveBtn.disabled = true;
    this.saveBtn.textContent = 'Saving...';

    try {
      let saved;
      if (this.selectedId) {
        const { data, error } = await supabase
          .from('assets')
          .update(payload)
          .eq('id', this.selectedId)
          .select()
          .single();
        if (error) throw error;
        saved = data;
      } else {
        const { data, error } = await supabase
          .from('assets')
          .insert(payload)
          .select()
          .single();
        if (error) throw error;
        saved = data;
      }
      this.selectedId = saved.id;
      await this.load();
      this.showBanner('success', `Saved <strong>${saved.title}</strong> to the Downloadable Assets vault.`);
    } catch (err) {
      this.showBanner('error', err?.message || 'Could not save asset.');
    } finally {
      this.saveBtn.disabled = false;
      this.saveBtn.textContent = this.selectedId ? 'Save Changes' : 'Add Asset';
    }
  }

  async handleDelete() {
    if (!this.selectedId) return;
    if (!this.confirmDeleteArmed) {
      this.confirmDeleteArmed = true;
      this.deleteBtn.textContent = 'Click again to confirm';
      setTimeout(() => { if (this.confirmDeleteArmed) this.resetDelete(); }, 4000);
      return;
    }

    this.deleteBtn.disabled = true;
    this.deleteBtn.textContent = 'Deleting...';
    try {
      const { error } = await supabase.from('assets').delete().eq('id', this.selectedId);
      if (error) throw error;
      this.selectedId = null;
      await this.load();
      this.showBanner('success', 'Asset removed from Supabase.');
    } catch (err) {
      this.showBanner('error', err?.message || 'Failed to delete asset.');
    } finally {
      this.deleteBtn.disabled = false;
      this.resetDelete();
    }
  }
}

/* ==========================================================================
   ADMIN FORUM & NEWS MANAGER (`public.community_posts`)
   ========================================================================== */
class StudioCommunityManager {
  constructor(user, { onCountChange = null } = {}) {
    this.user = user;
    this.onCountChange = onCountChange;
    this.posts = [];
    this.selectedId = null;
    this.filterMode = 'all';
    this.searchTerm = '';
    this.confirmDeleteArmed = false;
    this.isDirty = false;

    this.banner = document.getElementById('community-banner');
    this.modalBanner = document.getElementById('comm-modal-banner');
    this.countsEl = document.getElementById('community-counts');
    this.listEl = document.getElementById('cms-community-list');
    this.searchInput = document.getElementById('community-search');
    this.filterTabs = document.querySelectorAll('[data-comm-filter]');
    this.newBtn = document.getElementById('btn-new-community-post');

    this.modal = document.getElementById('community-editor-modal');
    this.closeBtn = document.getElementById('btn-close-comm-editor');
    this.cancelBtn = document.getElementById('btn-cancel-comm-editor');
    this.statusBadge = document.getElementById('comm-status-badge');
    this.modalLabel = document.getElementById('comm-modal-label');

    this.typeInput = document.getElementById('comm-type');
    this.tagInput = document.getElementById('comm-tag');
    this.authorInput = document.getElementById('comm-author');
    this.titleInput = document.getElementById('comm-title');
    this.summaryInput = document.getElementById('comm-summary');
    this.bodyInput = document.getElementById('comm-body');
    this.urlInput = document.getElementById('comm-url');
    this.publishedCheckbox = document.getElementById('comm-is-published');
    this.pinnedCheckbox = document.getElementById('comm-is-pinned');
    this.saveBtn = document.getElementById('btn-save-comm-post');
    this.deleteBtn = document.getElementById('btn-delete-comm-post');

    if (!this.listEl) return;
    if (this.bodyInput && !this.bodyInput.previousElementSibling?.classList?.contains('rt-toolbar')) {
      const commToolbar = createRichTextToolbar(this.bodyInput);
      this.bodyInput.parentNode.insertBefore(commToolbar, this.bodyInput);
    }
    this.bindEvents();
    this.load();
  }

  openModal() {
    if (!this.modal) return;
    this.clearModalBanner();
    this.modal.classList.add('is-active');
    this.modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('has-modal-open');
    const bodyEl = this.modal.querySelector('.editor-modal-body');
    if (bodyEl) bodyEl.scrollTop = 0;
  }

  closeModal({ force = false } = {}) {
    if (!this.modal) return;
    if (!force && this.isDirty) {
      const ok = window.confirm('You have unsaved changes in this post. Close without saving?');
      if (!ok) return;
    }
    this.isDirty = false;
    this.modal.classList.remove('is-active');
    this.modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('has-modal-open');
    this.resetDelete();
  }

  showBanner(type, html) {
    if (!this.banner) return;
    this.banner.className = `cms-banner${type ? ` cms-banner--${type}` : ''}`;
    this.banner.innerHTML = html;
    this.banner.hidden = false;
  }

  clearBanner() {
    if (!this.banner) return;
    this.banner.hidden = true;
    this.banner.textContent = '';
  }

  showModalBanner(type, html) {
    if (!this.modalBanner) return;
    this.modalBanner.className = `cms-banner editor-modal-banner${type ? ` cms-banner--${type}` : ''}`;
    this.modalBanner.innerHTML = html;
    this.modalBanner.hidden = false;
  }

  clearModalBanner() {
    if (!this.modalBanner) return;
    this.modalBanner.hidden = true;
    this.modalBanner.textContent = '';
  }

  bindEvents() {
    this.searchInput?.addEventListener('input', (e) => {
      this.searchTerm = e.target.value.trim().toLowerCase();
      this.renderList();
    });

    this.filterTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        this.filterMode = tab.dataset.commFilter || 'all';
        this.filterTabs.forEach((t) => t.classList.toggle('is-active', t === tab));
        this.renderList();
      });
    });

    this.newBtn?.addEventListener('click', () => {
      this.clearBanner();
      this.startNew();
      this.openModal();
    });

    this.closeBtn?.addEventListener('click', () => this.closeModal());
    this.cancelBtn?.addEventListener('click', () => this.closeModal());

    const commForm = document.getElementById('comm-editor-form');
    commForm?.addEventListener('input', () => { this.isDirty = true; });
    commForm?.addEventListener('change', () => { this.isDirty = true; });

    this.saveBtn?.addEventListener('click', () => this.save());
    this.deleteBtn?.addEventListener('click', () => this.handleDelete());
  }

  async load() {
    this.listEl.innerHTML = '<div class="cms-empty-list notes-empty-state">Loading forum &amp; news...</div>';
    const { data, error } = await supabase
      .from('community_posts')
      .select('*')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      this.listEl.innerHTML = '<div class="cms-empty-list notes-empty-state">Run <code>sql/supabase-community-posts.sql</code> in Supabase SQL Editor first to activate Forum &amp; News management.</div>';
      this.showBanner(
        '',
        'Run <code>sql/supabase-community-posts.sql</code> in your Supabase SQL Editor to create <code>public.community_posts</code>.'
      );
      if (this.countsEl) this.countsEl.textContent = 'SETUP REQUIRED';
      return;
    }

    this.posts = data || [];
    this.updateCounts();
    if (typeof this.onCountChange === 'function') this.onCountChange(this.posts.length);
    this.renderList();
  }

  updateCounts() {
    const newsCount = this.posts.filter((p) => p.post_type === 'news').length;
    const forumCount = this.posts.filter((p) => p.post_type === 'forum').length;
    const pinnedCount = this.posts.filter((p) => p.is_pinned).length;
    if (this.countsEl) {
      this.countsEl.textContent = `${this.posts.length} TOTAL · ${newsCount} NEWS · ${forumCount} FORUM · ${pinnedCount} PINNED`;
    }
  }

  async toggleQuickPin(post, btnEl) {
    const nextVal = !post.is_pinned;
    btnEl.disabled = true;
    try {
      const { error } = await supabase
        .from('community_posts')
        .update({ is_pinned: nextVal })
        .eq('id', post.id);
      if (error) throw error;
      post.is_pinned = nextVal;
      this.updateCounts();
      this.renderList();
      this.showBanner(
        'success',
        nextVal
          ? `Pinned <strong>${post.title}</strong> as the lead dispatch.`
          : `Unpinned <strong>${post.title}</strong>.`
      );
    } catch (err) {
      this.showBanner('error', err?.message || 'Could not update pin state.');
    } finally {
      btnEl.disabled = false;
    }
  }

  renderList() {
    const filtered = this.posts.filter((p) => {
      if (this.filterMode === 'news' && p.post_type !== 'news') return false;
      if (this.filterMode === 'forum' && p.post_type !== 'forum') return false;
      if (this.filterMode === 'drafts' && p.is_published) return false;
      if (this.filterMode === 'pinned' && !p.is_pinned) return false;
      if (this.searchTerm) {
        const hay = `${p.title} ${p.tag} ${p.post_type} ${p.summary} ${p.author_name}`.toLowerCase();
        if (!hay.includes(this.searchTerm)) return false;
      }
      return true;
    });

    this.listEl.innerHTML = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'cms-empty-list notes-empty-state';
      empty.textContent = this.posts.length === 0
        ? 'No news or forum posts yet. Click "+ New Post" above to add one.'
        : 'No posts match this filter.';
      this.listEl.appendChild(empty);
      return;
    }

    filtered.forEach((post) => {
      const row = document.createElement('article');
      row.className = 'note-row-card';
      row.tabIndex = 0;
      row.setAttribute('role', 'button');

      const main = document.createElement('div');
      main.className = 'note-row-card__main';

      const meta = document.createElement('div');
      meta.className = 'note-row-card__meta';

      const typeTag = document.createElement('span');
      typeTag.className = `comm-type-badge ${post.post_type === 'forum' ? 'comm-type-badge--forum' : 'comm-type-badge--news'}`;
      typeTag.textContent = post.post_type === 'forum' ? 'FORUM' : 'NEWS';

      const status = document.createElement('span');
      status.className = `status-badge ${post.is_published ? 'status-badge--live' : 'status-badge--draft'}`;
      status.textContent = post.is_published ? 'LIVE' : 'DRAFT';

      const tagTxt = document.createElement('span');
      tagTxt.className = 'note-row-pillar';
      tagTxt.textContent = `${post.tag || 'Update'} · ${post.author_name || 'Splice Desk'}`;

      meta.append(typeTag, status, tagTxt);

      const title = document.createElement('h3');
      title.className = 'note-row-card__title';
      title.textContent = post.title;

      const summary = document.createElement('p');
      summary.className = 'note-row-card__summary';
      summary.textContent = post.summary || '';

      main.append(meta, title, summary);

      const actions = document.createElement('div');
      actions.className = 'note-row-card__actions';

      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.className = `note-action-btn note-action-btn--pin${post.is_pinned ? ' is-pinned' : ''}`;
      pinBtn.textContent = post.is_pinned ? '★ Pinned' : '☆ Pin';
      pinBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleQuickPin(post, pinBtn);
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'note-action-btn note-action-btn--edit';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.clearBanner();
        this.select(post);
        this.openModal();
      });

      actions.append(pinBtn, editBtn);
      row.append(main, actions);

      const openThis = () => {
        this.clearBanner();
        this.select(post);
        this.openModal();
      };
      row.addEventListener('click', openThis);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openThis();
        }
      });

      this.listEl.appendChild(row);
    });
  }

  startNew() {
    this.selectedId = null;
    this.resetDelete();
    this.modalLabel.textContent = 'NEW BULLETIN POST';
    this.statusBadge.className = 'status-badge status-badge--draft';
    this.statusBadge.textContent = 'NEW';
    this.typeInput.value = 'news';
    this.tagInput.value = 'Update';
    this.authorInput.value = 'Splice Desk';
    this.titleInput.value = '';
    this.summaryInput.value = '';
    this.bodyInput.value = '';
    this.urlInput.value = '';
    this.publishedCheckbox.checked = true;
    this.pinnedCheckbox.checked = false;
    this.deleteBtn.hidden = true;
    this.saveBtn.textContent = 'Publish Post';
    this.isDirty = false;
    requestAnimationFrame(() => this.titleInput.focus());
  }

  select(post) {
    this.selectedId = post.id;
    this.resetDelete();
    this.modalLabel.textContent = post.post_type === 'forum' ? 'EDIT FORUM THREAD' : 'EDIT NEWS POST';
    this.statusBadge.className = `status-badge ${post.is_published ? 'status-badge--live' : 'status-badge--draft'}`;
    this.statusBadge.textContent = post.is_published ? 'LIVE' : 'DRAFT';
    this.typeInput.value = post.post_type === 'forum' ? 'forum' : 'news';
    this.tagInput.value = post.tag || 'Update';
    this.authorInput.value = post.author_name || 'Splice Desk';
    this.titleInput.value = post.title || '';
    this.summaryInput.value = post.summary || '';
    this.bodyInput.value = post.body || '';
    this.urlInput.value = post.external_url || '';
    this.publishedCheckbox.checked = Boolean(post.is_published);
    this.pinnedCheckbox.checked = Boolean(post.is_pinned);
    this.deleteBtn.hidden = false;
    this.saveBtn.textContent = 'Save Changes';
    this.isDirty = false;
  }

  resetDelete() {
    this.confirmDeleteArmed = false;
    if (this.deleteBtn) this.deleteBtn.textContent = 'Delete Post';
  }

  async save() {
    this.clearBanner();
    this.clearModalBanner();

    const title = this.titleInput.value.trim();
    const summary = this.summaryInput.value.trim();
    const externalUrl = this.urlInput.value.trim();

    if (!title || !summary) {
      this.showModalBanner('error', 'Please fill in both a Headline Title and Short Summary.');
      if (!title) this.titleInput.focus();
      else this.summaryInput.focus();
      return;
    }

    if (externalUrl && !/^https?:\/\//i.test(externalUrl)) {
      this.showModalBanner('error', 'Optional link URL must start with https:// or http://');
      this.urlInput.focus();
      return;
    }

    const payload = {
      post_type: this.typeInput.value === 'forum' ? 'forum' : 'news',
      tag: this.tagInput.value.trim() || 'Update',
      author_name: this.authorInput.value.trim() || 'Splice Desk',
      title,
      summary,
      body: this.bodyInput.value.trim(),
      external_url: externalUrl || null,
      is_published: this.publishedCheckbox.checked,
      is_pinned: this.pinnedCheckbox.checked,
      author_id: this.user.id
    };

    this.saveBtn.disabled = true;
    this.saveBtn.textContent = 'Saving...';

    try {
      let saved;
      if (this.selectedId) {
        const { data, error } = await supabase
          .from('community_posts')
          .update(payload)
          .eq('id', this.selectedId)
          .select()
          .single();
        if (error) throw error;
        saved = data;
      } else {
        const { data, error } = await supabase
          .from('community_posts')
          .insert(payload)
          .select()
          .single();
        if (error) throw error;
        saved = data;
      }

      this.selectedId = saved.id;
      await this.load();
      this.closeModal({ force: true });
      this.showBanner(
        'success',
        `Saved <strong>${saved.title}</strong> (${saved.post_type.toUpperCase()}) — ${saved.is_published ? 'live on homepage.' : 'saved as draft.'}`
      );
    } catch (err) {
      this.showModalBanner('error', err?.message || 'Could not save post.');
    } finally {
      this.saveBtn.disabled = false;
      this.saveBtn.textContent = this.selectedId ? 'Save Changes' : 'Publish Post';
    }
  }

  async handleDelete() {
    if (!this.selectedId) return;
    if (!this.confirmDeleteArmed) {
      this.confirmDeleteArmed = true;
      this.deleteBtn.textContent = 'Click again to confirm';
      setTimeout(() => { if (this.confirmDeleteArmed) this.resetDelete(); }, 4000);
      return;
    }

    this.deleteBtn.disabled = true;
    this.deleteBtn.textContent = 'Deleting...';
    try {
      const { error } = await supabase.from('community_posts').delete().eq('id', this.selectedId);
      if (error) throw error;
      this.selectedId = null;
      await this.load();
      this.closeModal({ force: true });
      this.showBanner('success', 'Post deleted from Supabase.');
    } catch (err) {
      this.showModalBanner('error', err?.message || 'Failed to delete post.');
    } finally {
      this.deleteBtn.disabled = false;
      this.resetDelete();
    }
  }
}

/* ==========================================================================
   BOOT STUDIO PAGE
   ========================================================================== */
async function initStudio() {
  const signOutBtn = document.getElementById('studio-signout-btn');
  const loginLink = document.getElementById('studio-login-link');
  const rolePill = document.getElementById('studio-role-pill');
  const memberPanel = document.getElementById('member-panel');
  const cmsWorkspace = document.getElementById('cms-workspace');
  const assetsWorkspace = document.getElementById('assets-workspace');
  const communityWorkspace = document.getElementById('community-workspace');
  const savedWorkspace = document.getElementById('saved-workspace');
  const adminTabs = document.getElementById('admin-workspace-tabs');
  const tabAdminCms = document.getElementById('tab-admin-cms');
  const tabAdminAssets = document.getElementById('tab-admin-assets');
  const tabAdminCommunity = document.getElementById('tab-admin-community');
  const tabAdminSaved = document.getElementById('tab-admin-saved');

  const result = await requireAuth({ loginPath: 'login.html' });

  if (!result.configured) {
    document.body.dataset.authState = 'unconfigured';
    memberPanel.hidden = false;
    document.getElementById('member-status-tag').textContent = 'SETUP REQUIRED';
    document.getElementById('member-heading').textContent = 'Connect Supabase to protect this route.';
    document.getElementById('member-description').textContent =
      'Add your SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in js/supabase-config.js.';
    document.getElementById('session-meta').hidden = true;
    document.getElementById('profile-edit-form').hidden = true;
    loginLink.hidden = false;
    return;
  }

  if (!result.authenticated || !result.user) return;

  const { user, profile, isAdmin } = result;
  signOutBtn.hidden = false;
  signOutBtn.addEventListener('click', () => signOutAndRedirect('index.html'));

  rolePill.textContent = isAdmin ? 'ADMIN · BLOCK CMS' : 'MEMBER · WORKSPACE';
  rolePill.classList.toggle('studio-role-pill--admin', isAdmin);

  const savedController = new SavedNotesWorkspace(user, {
    onCountChange: (count) => {
      if (tabAdminSaved) {
        tabAdminSaved.textContent = count > 0 ? `Saved (${count})` : 'Saved Notes';
      }
    }
  });

  if (isAdmin) {
    cmsWorkspace.hidden = false;
    assetsWorkspace.hidden = true;
    if (communityWorkspace) communityWorkspace.hidden = true;
    memberPanel.hidden = true;
    savedWorkspace.hidden = true;
    savedWorkspace.classList.add('saved-workspace--solo');
    adminTabs.hidden = false;

    const assetsManager = new StudioAssetsManager(user, {
      onCountChange: (count) => {
        if (tabAdminAssets) tabAdminAssets.textContent = count > 0 ? `Assets (${count})` : 'Assets';
      }
    });

    const communityManager = new StudioCommunityManager(user, {
      onCountChange: (count) => {
        if (tabAdminCommunity) {
          tabAdminCommunity.textContent = count > 0 ? `Forum & News (${count})` : 'Forum & News';
        }
      }
    });

    const setAdminTab = (tab) => {
      const isCms = tab === 'cms';
      const isAssets = tab === 'assets';
      const isCommunity = tab === 'community';
      const isSaved = tab === 'saved';

      tabAdminCms.classList.toggle('is-active', isCms);
      tabAdminCms.setAttribute('aria-selected', String(isCms));
      tabAdminAssets.classList.toggle('is-active', isAssets);
      tabAdminAssets.setAttribute('aria-selected', String(isAssets));
      if (tabAdminCommunity) {
        tabAdminCommunity.classList.toggle('is-active', isCommunity);
        tabAdminCommunity.setAttribute('aria-selected', String(isCommunity));
      }
      tabAdminSaved.classList.toggle('is-active', isSaved);
      tabAdminSaved.setAttribute('aria-selected', String(isSaved));

      cmsWorkspace.hidden = !isCms;
      assetsWorkspace.hidden = !isAssets;
      if (communityWorkspace) communityWorkspace.hidden = !isCommunity;
      savedWorkspace.hidden = !isSaved;

      if (isAssets) assetsManager.load();
      if (isCommunity) communityManager.load();
      if (isSaved) savedController.load();
    };

    tabAdminCms.addEventListener('click', () => setAdminTab('cms'));
    tabAdminAssets.addEventListener('click', () => setAdminTab('assets'));
    tabAdminCommunity?.addEventListener('click', () => setAdminTab('community'));
    tabAdminSaved.addEventListener('click', () => setAdminTab('saved'));

    window.spliceCms = new StudioBlockCMS(user, profile);
  } else {
    cmsWorkspace.hidden = true;
    assetsWorkspace.hidden = true;
    if (communityWorkspace) communityWorkspace.hidden = true;
    adminTabs.hidden = true;
    memberPanel.hidden = false;
    savedWorkspace.hidden = false;

    const displayName = profile?.display_name || user.user_metadata?.display_name || '';
    const emailEl = document.getElementById('meta-email');
    const uidEl = document.getElementById('meta-uid');
    emailEl.textContent = user.email || '—';
    emailEl.title = user.email || '';
    uidEl.textContent = user.id;
    uidEl.title = user.id;
    document.getElementById('meta-role').textContent = (profile?.role || 'user').toUpperCase();
    document.getElementById('meta-provider').textContent = user.app_metadata?.provider || 'email';

    if (displayName) {
      document.getElementById('member-heading').textContent = `Welcome back, ${displayName}.`;
    }

    const nameForm = document.getElementById('profile-edit-form');
    const nameInput = document.getElementById('member-display-name');
    const nameStatus = document.getElementById('member-save-status');
    if (nameInput) nameInput.value = displayName;

    nameForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nextName = nameInput.value.trim();
      nameStatus.textContent = 'Saving...';
      const { error } = await supabase
        .from('profiles')
        .update({ display_name: nextName || null, updated_at: new Date().toISOString() })
        .eq('id', user.id);

      if (error) {
        nameStatus.textContent = error.message;
      } else {
        nameStatus.textContent = 'Saved ✓';
        document.getElementById('member-heading').textContent = nextName
          ? `Welcome back, ${nextName}.`
          : 'Welcome to your studio desk.';
      }
    });
  }

  document.body.dataset.authState = 'ready';
}

initStudio();
