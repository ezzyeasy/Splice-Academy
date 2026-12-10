/**
 * SPLICE ACADEMY (SPAC) — BEHANCE-STYLE MODULAR BLOCK CMS
 * Build field notes section-by-section: Heading, Text, Code, Image, Video, Callout
 */

import { supabase } from './supabase-config.js';
import { requireAuth, signOutAndRedirect } from './auth.js';

const PILLAR_LABELS = {
  video: 'Video & Motion',
  coding: 'Frontend',
  audio: 'Audio Sync',
  workflow: 'Workflows'
};

const BLOCK_META = {
  heading: { label: 'Heading', cls: '' },
  text: { label: 'Text', cls: '' },
  code: { label: 'Code Block', cls: 'block-type-tag--code' },
  image: { label: 'Image', cls: 'block-type-tag--image' },
  video: { label: 'Video', cls: 'block-type-tag--video' },
  callout: { label: 'Tip / Callout', cls: 'block-type-tag--callout' }
};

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
    this.searchTerm = '';
    this.viewMode = 'edit'; // 'edit' | 'preview'
    this.slugManuallyEdited = false;
    this.confirmDeleteArmed = false;

    this.banner = document.getElementById('cms-banner');
    this.listEl = document.getElementById('cms-notes-list');
    this.sidebarCounts = document.getElementById('sidebar-counts');
    this.searchInput = document.getElementById('cms-search');
    this.filterTabs = document.querySelectorAll('.cms-filter-tab');
    this.newNoteBtn = document.getElementById('btn-new-note');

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

  showBanner(type, message) {
    this.banner.className = `cms-banner${type ? ` cms-banner--${type}` : ''}`;
    this.banner.innerHTML = message;
    this.banner.hidden = false;
  }

  clearBanner() {
    this.banner.hidden = true;
    this.banner.textContent = '';
  }

  bindEvents() {
    this.searchInput.addEventListener('input', (e) => {
      this.searchTerm = e.target.value.trim().toLowerCase();
      this.renderList();
    });

    this.filterTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        this.filterMode = tab.dataset.filter;
        this.filterTabs.forEach((t) => t.classList.toggle('is-active', t === tab));
        this.renderList();
      });
    });

    this.newNoteBtn.addEventListener('click', () => {
      this.clearBanner();
      this.startNewNote();
    });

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
      this.startNewNote();
      return;
    }

    this.notes = data || [];
    const liveCount = this.notes.filter((n) => n.is_published).length;
    this.sidebarCounts.textContent = `Field Notes (${liveCount}/${this.notes.length} live)`;
    this.renderList();

    if (this.selectedId) {
      const match = this.notes.find((n) => n.id === this.selectedId);
      if (match) {
        this.selectNote(match);
        return;
      }
    }

    if (this.notes.length > 0) {
      this.selectNote(this.notes[0]);
    } else {
      this.startNewNote();
    }
  }

  renderList() {
    const filtered = this.notes.filter((note) => {
      if (this.filterMode === 'published' && !note.is_published) return false;
      if (this.filterMode === 'drafts' && note.is_published) return false;
      if (this.searchTerm) {
        const hay = `${note.code} ${note.title} ${note.pillar} ${note.summary}`.toLowerCase();
        if (!hay.includes(this.searchTerm)) return false;
      }
      return true;
    });

    this.listEl.innerHTML = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'cms-empty-list';
      empty.textContent = this.notes.length === 0
        ? 'No field notes yet. Click "+ New Note" to start.'
        : 'No notes match this filter.';
      this.listEl.appendChild(empty);
      return;
    }

    filtered.forEach((note) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cms-note-item${note.id === this.selectedId ? ' is-selected' : ''}`;

      const top = document.createElement('div');
      top.className = 'cms-note-item__top';
      const codeSpan = document.createElement('span');
      codeSpan.textContent = note.code;
      const statusSpan = document.createElement('span');
      statusSpan.className = `status-badge ${note.is_published ? 'status-badge--live' : 'status-badge--draft'}`;
      statusSpan.textContent = note.is_published ? 'LIVE' : 'DRAFT';
      top.append(codeSpan, statusSpan);

      const titleEl = document.createElement('div');
      titleEl.className = 'cms-note-item__title';
      titleEl.textContent = note.title;

      const meta = document.createElement('div');
      meta.className = 'cms-note-item__meta';
      const dot = document.createElement('span');
      dot.className = `pillar-dot dot-${note.pillar}`;
      const info = document.createElement('span');
      info.textContent = `${PILLAR_LABELS[note.pillar] || note.pillar} · ${note.read_time_minutes} min`;
      meta.append(dot, info);

      btn.append(top, titleEl, meta);
      btn.addEventListener('click', () => {
        this.clearBanner();
        this.selectNote(note);
      });

      this.listEl.appendChild(btn);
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
    this.pillarSelect.value = 'video';
    this.cardStyleSelect.value = 'dark';
    this.readTimeInput.value = '8';
    this.publishedCheckbox.checked = true;

    // Start with one clean Text block so the canvas feels immediately inviting
    this.blocks = [createEmptyBlock('text')];
    this.deleteBtn.hidden = true;
    this.saveBtn.textContent = 'Publish Note';

    this.renderBlocks();
    this.renderList();
    this.titleInput.focus();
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
    this.pillarSelect.value = note.pillar || 'video';
    this.cardStyleSelect.value = note.card_style || 'dark';
    this.readTimeInput.value = String(note.read_time_minutes || 5);
    this.publishedCheckbox.checked = Boolean(note.is_published);

    this.blocks = normalizeBlocksFromRow(note);
    this.deleteBtn.hidden = false;
    this.saveBtn.textContent = 'Save Changes';

    this.renderBlocks();
    this.renderList();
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
          ? 'Write a key studio tip, warning, or takeaway...'
          : 'Write your explanation or breakdown here...';
        ta.value = block.text || '';
        ta.addEventListener('input', (e) => { block.text = e.target.value; });
        body.appendChild(ta);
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
    this.previewBlocks.innerHTML = '';

    this.blocks.forEach((block) => {
      if (block.type === 'heading' && block.text?.trim()) {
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
        this.previewBlocks.appendChild(wrap);
      } else if (block.type === 'text' && block.text?.trim()) {
        const p = document.createElement('p');
        p.className = 'nb-text';
        p.textContent = block.text.trim();
        this.previewBlocks.appendChild(p);
      } else if (block.type === 'callout' && block.text?.trim()) {
        const box = document.createElement('div');
        box.className = 'nb-callout';
        box.textContent = block.text.trim();
        this.previewBlocks.appendChild(box);
      } else if (block.type === 'code' && block.code?.trim()) {
        const wrap = document.createElement('div');
        wrap.className = 'nb-code-wrap';
        const head = document.createElement('div');
        head.className = 'nb-code-head';
        head.textContent = block.lang?.trim() || 'snippet';
        const pre = document.createElement('pre');
        pre.className = 'nb-code-pre';
        const code = document.createElement('code');
        code.textContent = block.code;
        pre.appendChild(code);
        wrap.append(head, pre);
        this.previewBlocks.appendChild(wrap);
      } else if (block.type === 'image' && isSafeMediaUrl(block.url)) {
        const fig = document.createElement('figure');
        fig.className = 'nb-figure';
        const img = document.createElement('img');
        img.src = block.url.trim();
        img.alt = block.caption?.trim() || 'Note visual';
        fig.appendChild(img);
        if (block.caption?.trim()) {
          const cap = document.createElement('figcaption');
          cap.className = 'nb-caption';
          cap.textContent = block.caption.trim();
          fig.appendChild(cap);
        }
        this.previewBlocks.appendChild(fig);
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
            frame.appendChild(iframe);
          } else {
            const vid = document.createElement('video');
            vid.src = parsed.src;
            vid.controls = true;
            vid.playsInline = true;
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
        this.previewBlocks.appendChild(fig);
      }
    });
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

    const title = this.titleInput.value.trim();
    const summary = this.summaryInput.value.trim();
    const code = (this.codeInput.value.trim() || nextNoteCode(this.notes)).toUpperCase();
    const slug = slugify(this.slugInput.value || title);
    const readTime = Math.max(1, parseInt(this.readTimeInput.value, 10) || 5);

    if (!title || !summary) {
      this.showBanner('error', 'Please add at least a Title and a short Summary before saving.');
      if (!title) this.titleInput.focus();
      else this.summaryInput.focus();
      return;
    }

    // Clean out completely blank blocks
    const cleanedBlocks = this.blocks.filter((b) => {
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
      this.showBanner(
        'success',
        saved.is_published
          ? `Saved & published <strong>${saved.code}</strong> (${cleanedBlocks.length} sections) — live on the homepage.`
          : `Saved <strong>${saved.code}</strong> as a private draft.`
      );
    } catch (err) {
      const msg = err?.message || 'Could not save note.';
      if (msg.toLowerCase().includes('blocks')) {
        this.showBanner(
          'error',
          'Add the <code>blocks</code> column first by running <code>sql/supabase-add-blocks.sql</code> in Supabase SQL Editor: <code>alter table public.notes add column if not exists blocks jsonb not null default \'[]\'::jsonb;</code>'
        );
      } else {
        this.showBanner('error', msg);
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
      this.showBanner('success', 'Note deleted from Supabase.');
    } catch (err) {
      this.showBanner('error', err?.message || 'Failed to delete note.');
    } finally {
      this.deleteBtn.disabled = false;
      this.resetDeleteButton();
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

  rolePill.textContent = isAdmin ? 'ADMIN · BLOCK CMS' : 'MEMBER · READ ACCESS';
  rolePill.classList.toggle('studio-role-pill--admin', isAdmin);

  if (isAdmin) {
    cmsWorkspace.hidden = false;
    memberPanel.hidden = true;
    window.spliceCms = new StudioBlockCMS(user, profile);
  } else {
    cmsWorkspace.hidden = true;
    memberPanel.hidden = false;

    const displayName = profile?.display_name || user.user_metadata?.display_name || '';
    document.getElementById('meta-email').textContent = user.email || '—';
    document.getElementById('meta-uid').textContent = user.id;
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
