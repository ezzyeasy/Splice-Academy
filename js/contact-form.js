/**
 * SPLICE ACADEMY (SPAC) — AUTH-GATED CONTACT FORM WITH CLIENT VALIDATION
 *
 * - Unlocks only when the visitor is signed in via Supabase Auth.
 * - Performs live + on-submit client-side validation with accessible feedback.
 * - Local preview mode: does NOT send emails or connect to any email service.
 */

import { supabase, isSupabaseConfigured } from './supabase-config.js';
import { getVerifiedAuth, getUserProfile } from './auth.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function initContactDesk() {
  const gateEl = document.getElementById('contact-auth-gate');
  const formWrapEl = document.getElementById('contact-form-wrap');
  const successEl = document.getElementById('contact-success');
  const form = document.getElementById('contact-dispatch-form');

  if (!gateEl || !formWrapEl || !form) return;

  const userEmailBadge = document.getElementById('contact-user-email');
  const nameInput = document.getElementById('contact-name');
  const emailInput = document.getElementById('contact-email');
  const topicInput = document.getElementById('contact-topic');
  const subjectInput = document.getElementById('contact-subject');
  const messageInput = document.getElementById('contact-message');
  const charCountEl = document.getElementById('contact-char-count');
  const submitBtn = document.getElementById('contact-submit-btn');
  const successSubjectEl = document.getElementById('contact-success-subject');
  const successEmailEl = document.getElementById('contact-success-email');
  const resetBtn = document.getElementById('contact-reset-btn');

  const fields = [
    {
      el: nameInput,
      errEl: document.getElementById('contact-name-error'),
      validate: (val) => {
        const v = val.trim();
        if (!v) return 'Please enter your name.';
        if (v.length < 2) return 'Name should be at least 2 characters.';
        return '';
      }
    },
    {
      el: emailInput,
      errEl: document.getElementById('contact-email-error'),
      validate: (val) => {
        const v = val.trim();
        if (!v) return 'Please enter your email address.';
        if (!EMAIL_RE.test(v)) return 'Please enter a valid email address (e.g. you@domain.com).';
        return '';
      }
    },
    {
      el: topicInput,
      errEl: document.getElementById('contact-topic-error'),
      validate: (val) => (!val.trim() ? 'Please pick a topic for your message.' : '')
    },
    {
      el: subjectInput,
      errEl: document.getElementById('contact-subject-error'),
      validate: (val) => {
        const v = val.trim();
        if (!v) return 'Please add a short subject line.';
        if (v.length < 4) return 'Subject should be at least 4 characters.';
        return '';
      }
    },
    {
      el: messageInput,
      errEl: document.getElementById('contact-message-error'),
      validate: (val) => {
        const v = val.trim();
        if (!v) return 'Please write a message before sending.';
        if (v.length < 15) return `Message is a bit short (${v.length}/15 characters minimum).`;
        if (v.length > 1000) return 'Message cannot exceed 1000 characters.';
        return '';
      }
    }
  ];

  let activeUser = null;
  let activeDisplayName = '';

  const setFieldState = (field, errorMsg) => {
    if (!field.el || !field.errEl) return;
    const hasError = Boolean(errorMsg);
    field.errEl.textContent = errorMsg;
    field.el.setAttribute('aria-invalid', String(hasError));
    field.el.classList.toggle('is-invalid', hasError);
    field.el.classList.toggle('is-valid', !hasError && Boolean(field.el.value.trim()));
  };

  const clearValidationState = () => {
    fields.forEach((field) => {
      if (!field.el || !field.errEl) return;
      field.errEl.textContent = '';
      field.el.removeAttribute('aria-invalid');
      field.el.classList.remove('is-invalid', 'is-valid');
    });
  };

  const updateCharCount = () => {
    if (!messageInput || !charCountEl) return;
    const len = messageInput.value.length;
    charCountEl.textContent = `${len} / 1000`;
    charCountEl.classList.toggle('is-near-limit', len >= 900);
  };

  const renderAuthState = (user, displayName = '') => {
    activeUser = user || null;
    activeDisplayName = displayName || '';

    if (activeUser) {
      gateEl.hidden = true;
      if (successEl) successEl.hidden = true;
      formWrapEl.hidden = false;

      if (userEmailBadge) {
        userEmailBadge.textContent = activeUser.email || 'Signed-in member';
      }
      if (emailInput && !emailInput.value.trim() && activeUser.email) {
        emailInput.value = activeUser.email;
      }
      const fallbackName =
        activeDisplayName ||
        activeUser.user_metadata?.display_name ||
        activeUser.user_metadata?.full_name ||
        '';
      if (nameInput && !nameInput.value.trim() && fallbackName) {
        nameInput.value = fallbackName;
      }
      updateCharCount();
    } else {
      formWrapEl.hidden = true;
      if (successEl) successEl.hidden = true;
      gateEl.hidden = false;
    }
  };

  // Live validation after blur or while fixing an invalid field
  fields.forEach((field) => {
    if (!field.el) return;
    const ev = field.el.tagName === 'SELECT' ? 'change' : 'input';

    field.el.addEventListener('blur', () => {
      const msg = field.validate(field.el.value);
      setFieldState(field, msg);
    });

    field.el.addEventListener(ev, () => {
      if (field.el === messageInput) updateCharCount();
      if (field.el.classList.contains('is-invalid') || field.el.classList.contains('is-valid')) {
        const msg = field.validate(field.el.value);
        setFieldState(field, msg);
      }
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!activeUser) {
      renderAuthState(null);
      return;
    }

    let firstInvalid = null;
    fields.forEach((field) => {
      const msg = field.validate(field.el.value);
      setFieldState(field, msg);
      if (msg && !firstInvalid) firstInvalid = field.el;
    });

    if (firstInvalid) {
      form.classList.remove('is-shaking');
      void form.offsetWidth;
      form.classList.add('is-shaking');
      firstInvalid.focus();
      return;
    }

    // Validated! Local preview confirmation only — no email service connected
    const subjectVal = subjectInput.value.trim();
    const emailVal = emailInput.value.trim();

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Checking…';
    }

    window.setTimeout(() => {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Send Email →';
      }
      if (successSubjectEl) successSubjectEl.textContent = subjectVal;
      if (successEmailEl) successEmailEl.textContent = emailVal;

      formWrapEl.hidden = true;
      if (successEl) successEl.hidden = false;
    }, 320);
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      form.reset();
      clearValidationState();
      if (activeUser?.email && emailInput) emailInput.value = activeUser.email;
      const fallbackName =
        activeDisplayName ||
        activeUser?.user_metadata?.display_name ||
        activeUser?.user_metadata?.full_name ||
        '';
      if (fallbackName && nameInput) nameInput.value = fallbackName;
      updateCharCount();

      if (successEl) successEl.hidden = true;
      formWrapEl.hidden = false;
      if (topicInput) topicInput.focus();
    });
  }

  // Sync with live Supabase Auth state
  async function syncAuth() {
    if (!supabase || !isSupabaseConfigured()) {
      renderAuthState(null);
      return;
    }

    const { user } = await getVerifiedAuth();
    if (user) {
      const { profile } = await getUserProfile(user.id);
      renderAuthState(user, profile?.display_name || '');
    } else {
      renderAuthState(null);
    }

    supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user || null;
      if (!nextUser) {
        renderAuthState(null);
        return;
      }
      renderAuthState(nextUser, nextUser.user_metadata?.display_name || '');
    });
  }

  syncAuth();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initContactDesk);
} else {
  initContactDesk();
}
