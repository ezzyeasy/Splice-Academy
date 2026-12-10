/**
 * SPLICE ACADEMY (SPAC) — ADMIN STUDIO & NOTES CMS CONTROLLER
 * - Verifies Supabase Auth session + `public.profiles.role`
 * - Regular users: displays Member Desk + display name editor
 * - Admin users: unlocks full Notes CMS (Create, Edit, Publish/Unpublish, Delete)
 */

import { supabase } from './supabase-config.js';
import { requireAuth, signOutAndRedirect } from './auth.js';

const PILLAR_LABELS = {
  video: 'Video & Motion',
  coding: 'Frontend',
  audio: 'Audio Sync',
  workflow: 'Workflows'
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

class StudioCMS {
  constructor(user, profile) {
    this.user = user;
    this.profile = profile;
    this.notes = [];
    this.selectedId = null;
    this.filterMode = 'all'; // 'all' | 'published' | 'drafts'
    this.searchTerm = '';
    this.slugManuallyEdited = false;
    this.confirmDeleteArmed = false;

    this.banner = document.getElementById('cms-banner');
    this.listEl = document.getElementById('cms-notes-list');
    this.searchInput = document.getElementById('cms-search');
    this.filterTabs = document.querySelectorAll('.cms-filter-tab');
    this.newNoteBtn = document.getElementById('btn-new-note');
    this.editorHeading = document.getElementById('cms-editor-heading');
    this.editorStatusBadge = document.getElementById('cms-editor-status-badge');

    // Form fields
    this.form = document.getElementById('cms-note-form');
    this.titleInput = document.getElementById('note-title');
    this.codeInput = document.getElementById('note-code');
    this.slugInput = document.getElementById('note-slug');
    this.pillarSelect = document.getElementById('note-pillar');
    this.readTimeInput = document.getElementById('note-read-time');
    this.cardStyleSelect = document.getElementById('note-card-style');
    this.summaryInput = document.getElementById('note-summary');
    this.stepsInput = document.getElementById('note-steps');
    this.codeLangInput = document.getElementById('note-code-lang');
    this.codeSnippetInput = document.getElementById('note-code-snippet');
    this.videoUrlInput = document.getElementById('note-video-url');
    this.publishedCheckbox = document.getElementById('note-is-published');

    this.saveBtn = document.getElementById('btn-save-note');
    this.deleteBtn = document.getElementById('btn-delete-note');

    this.statTotal = document.getElementById('stat-total');
    this.statPublished = document.getElementById('stat-published');
    this.statDrafts = document.getElementById('stat-drafts');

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

    this.slugInput.addEventListener('input', () => {
      this.slugManuallyEdited = this.slugInput.value.trim().length > 0;
    });

    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveNote();
    });

    this.deleteBtn.addEventListener('click', () => this.handleDelete());
  }

  async loadNotes() {
    this.listEl.innerHTML = '<div class="cms-empty-list">Loading notes from Supabase...</div>';

    const { data, error } = await supabase
      .from('notes')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error) {
      this.listEl.innerHTML = '<div class="cms-empty-list">Notes table not ready yet.</div>';
      this.showBanner(
        '',
        'The <code>public.notes</code> table was not found (or lacks permissions). Run <code>sql/supabase-notes-cms.sql</code> in your Supabase SQL Editor, then refresh this page.'
      );
      this.startNewNote();
      return;
    }

    this.notes = data || [];
    this.updateStats();
    this.renderList();

    if (this.selectedId) {
      const stillExists = this.notes.find((n) => n.id === this.selectedId);
      if (stillExists) {
        this.selectNote(stillExists);
        return;
      }
    }

    if (this.notes.length > 0) {
      this.selectNote(this.notes[0]);
    } else {
      this.startNewNote();
    }
  }

  updateStats() {
    const total = this.notes.length;
    const published = this.notes.filter((n) => n.is_published).length;
    const drafts = total - published;

    this.statTotal.textContent = String(total).padStart(2, '0');
    this.statPublished.textContent = String(published).padStart(2, '0');
    this.statDrafts.textContent = String(drafts).padStart(2, '0');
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
        ? 'No field notes yet. Click "+ New Note" to write your first one.'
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

      const pillarText = document.createElement('span');
      pillarText.textContent = `${PILLAR_LABELS[note.pillar] || note.pillar} · ${note.read_time_minutes} min`;

      meta.append(dot, pillarText);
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

    this.editorHeading.textContent = 'New Field Note';
    this.editorStatusBadge.className = 'status-badge status-badge--draft';
    this.editorStatusBadge.textContent = 'UNSAVED';

    this.titleInput.value = '';
    this.codeInput.value = nextNoteCode(this.notes);
    this.slugInput.value = '';
    this.pillarSelect.value = 'video';
    this.readTimeInput.value = '8';
    this.cardStyleSelect.value = 'dark';
    this.summaryInput.value = '';
    this.stepsInput.value = '';
    this.codeLangInput.value = '';
    this.codeSnippetInput.value = '';
    this.videoUrlInput.value = '';
    this.publishedCheckbox.checked = true;

    this.deleteBtn.hidden = true;
    this.saveBtn.textContent = 'Create & Save Note';
    this.renderList();
    this.titleInput.focus();
  }

  selectNote(note) {
    this.selectedId = note.id;
    this.slugManuallyEdited = true;
    this.resetDeleteButton();

    this.editorHeading.textContent = `Editing ${note.code}`;
    this.editorStatusBadge.className = `status-badge ${note.is_published ? 'status-badge--live' : 'status-badge--draft'}`;
    this.editorStatusBadge.textContent = note.is_published ? 'LIVE ON SITE' : 'DRAFT';

    this.titleInput.value = note.title || '';
    this.codeInput.value = note.code || '';
    this.slugInput.value = note.slug || '';
    this.pillarSelect.value = note.pillar || 'video';
    this.readTimeInput.value = String(note.read_time_minutes || 5);
    this.cardStyleSelect.value = note.card_style || 'dark';
    this.summaryInput.value = note.summary || '';
    this.stepsInput.value = Array.isArray(note.steps) ? note.steps.join('\n') : '';
    this.codeLangInput.value = note.code_lang || '';
    this.codeSnippetInput.value = note.code_snippet || '';
    this.videoUrlInput.value = note.video_url || '';
    this.publishedCheckbox.checked = Boolean(note.is_published);

    this.deleteBtn.hidden = false;
    this.saveBtn.textContent = 'Save Changes';
    this.renderList();
  }

  resetDeleteButton() {
    this.confirmDeleteArmed = false;
    this.deleteBtn.textContent = 'Delete Note';
  }

  async saveNote() {
    this.clearBanner();

    const title = this.titleInput.value.trim();
    const code = this.codeInput.value.trim().toUpperCase();
    const slug = slugify(this.slugInput.value || title);
    const summary = this.summaryInput.value.trim();
    const readTime = Math.max(1, parseInt(this.readTimeInput.value, 10) || 5);
    const videoUrl = this.videoUrlInput.value.trim();

    if (!title || !code || !slug || !summary) {
      this.showBanner('error', 'Title, Code, Slug, and Summary are all required.');
      return;
    }

    if (videoUrl && !/^https?:\/\//i.test(videoUrl)) {
      this.showBanner('error', 'Video URL must start with https:// or http://.');
      return;
    }

    const steps = this.stepsInput.value
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const payload = {
      title,
      code,
      slug,
      pillar: this.pillarSelect.value,
      read_time_minutes: readTime,
      card_style: this.cardStyleSelect.value,
      summary,
      steps,
      code_lang: this.codeLangInput.value.trim() || null,
      code_snippet: this.codeSnippetInput.value.trim() || null,
      video_url: videoUrl || null,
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
          ? `Saved & published <strong>${saved.code}</strong> — live on the homepage pinboard.`
          : `Saved <strong>${saved.code}</strong> as a private draft.`
      );
    } catch (err) {
      this.showBanner('error', err?.message || 'Could not save note. Check Supabase RLS permissions.');
    } finally {
      this.saveBtn.disabled = false;
      this.saveBtn.textContent = this.selectedId ? 'Save Changes' : 'Create & Save Note';
    }
  }

  async handleDelete() {
    if (!this.selectedId) return;

    if (!this.confirmDeleteArmed) {
      this.confirmDeleteArmed = true;
      this.deleteBtn.textContent = 'Click again to confirm delete';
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

  rolePill.textContent = isAdmin ? 'ADMIN · CMS ACCESS' : 'MEMBER · READ ACCESS';
  rolePill.classList.toggle('studio-role-pill--admin', isAdmin);

  if (isAdmin) {
    cmsWorkspace.hidden = false;
    memberPanel.hidden = true;
    window.spliceCms = new StudioCMS(user, profile);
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

    // Allow regular members to update their own display_name (role stays DB-locked)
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
