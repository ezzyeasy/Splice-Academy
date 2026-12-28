/**
 * SPLICE ACADEMY (SPAC) — TACTILE SCROLL & HOVER MOTION CHOREOGRAPHY
 *
 * - Progressive enhancement: adds `html.has-motion` only when JS runs and
 *   the user has not enabled `prefers-reduced-motion`.
 * - Expressive fade-in-from-bottom scroll reveals with staggered cascades
 *   that preserve each card's organic tilted resting angle.
 * - Subtle scroll-linked parallax on the ribbon & About stack.
 * - Soft studio-lamp hover sheen on tactile cards (desktop pointer devices).
 */

function initMotion() {
  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) return;

  document.documentElement.classList.add('has-motion');

  // 1. Trigger hero load cascade on next paint
  const heroDesk = document.querySelector('.hero-desk');
  if (heroDesk) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        heroDesk.classList.add('is-hero-ready');
      });
    });
  }

  // 2. Auto-tag sections & child card groups for staggered fade-in-from-bottom
  const autoGroups = [
    { selector: '.about-copy > *', effect: 'fade-up', step: 80, mod: 6 },
    { selector: '.about-stamps .about-stamp', effect: 'scale-pop', step: 90, mod: 3 },
    { selector: '.about-collage .dossier-card', effect: 'tilt-in', step: 130, mod: 3 },
    { selector: '.pinned-strip-wrap', effect: 'fade-up', step: 0, mod: 1 },
    { selector: '.pinned-tickets-row .pinned-ticket', effect: 'fade-up', step: 85, mod: 3 },
    { selector: '.directory-grid .dir-card', effect: 'tilt-in', step: 90, mod: 3 },
    { selector: '.assets-grid .asset-card', effect: 'tilt-in', step: 110, mod: 3 },
    { selector: '.lab-top > *', effect: 'fade-up', step: 110, mod: 2 },
    { selector: '.lab-stage', effect: 'fade-up', step: 0, mod: 1 },
    { selector: '.lab-rack .lab-rack-row', effect: 'fade-up', step: 95, mod: 3 },
    { selector: '.section-seam', effect: 'fade-up', step: 0, mod: 1 },
    { selector: '.contact-info > *', effect: 'fade-up', step: 85, mod: 5 },
    { selector: '.zine-header > *', effect: 'fade-up', step: 110, mod: 2 },
    { selector: '.zine-values .zine-value', effect: 'fade-up', step: 95, mod: 4 },
    { selector: '.footer-grid > *', effect: 'fade-up', step: 80, mod: 4 }
  ];

  autoGroups.forEach(({ selector, effect, step, mod }) => {
    const nodes = document.querySelectorAll(selector);
    nodes.forEach((node, idx) => {
      if (!node.hasAttribute('data-reveal')) {
        node.setAttribute('data-reveal', effect);
      }
      if (!node.hasAttribute('data-delay') && step > 0) {
        const slot = mod > 0 ? idx % mod : idx;
        node.setAttribute('data-delay', String(slot * step));
      }
    });
  });

  const revealTargets = Array.from(document.querySelectorAll('[data-reveal]'));
  revealTargets.forEach((el) => {
    const delay = Number(el.getAttribute('data-delay') || 0);
    if (delay > 0) {
      el.style.setProperty('--reveal-delay', `${delay}ms`);
    }
  });

  const revealEl = (el) => {
    el.classList.add('is-revealed');
  };

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            revealEl(entry.target);
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.12,
        rootMargin: '0px 0px -70px 0px'
      }
    );

    revealTargets.forEach((el) => {
      const rect = el.getBoundingClientRect();
      // Reveal immediately only if already comfortably above the fold on initial load
      if (rect.top < window.innerHeight * 0.85) {
        revealEl(el);
      } else {
        observer.observe(el);
      }
    });
  } else {
    revealTargets.forEach(revealEl);
  }

  // 3. Observe dynamically re-rendered cards (e.g. Supabase-hydrated assets & bulletin)
  const assetsGrid = document.getElementById('assets-grid');
  if (assetsGrid && 'MutationObserver' in window) {
    const mo = new MutationObserver(() => {
      assetsGrid.querySelectorAll('.asset-card').forEach((card, idx) => {
        card.setAttribute('data-reveal', 'tilt-in');
        card.style.setProperty('--reveal-delay', `${(idx % 3) * 110}ms`);
        requestAnimationFrame(() => card.classList.add('is-revealed'));
      });
    });
    mo.observe(assetsGrid, { childList: true });
  }

  const communityBoard = document.getElementById('community-board');
  if (communityBoard && 'MutationObserver' in window) {
    const cmo = new MutationObserver(() => {
      communityBoard.querySelectorAll('.bulletin-lead-card, .bulletin-row').forEach((item, idx) => {
        item.setAttribute('data-reveal', 'fade-up');
        item.style.setProperty('--reveal-delay', `${(idx % 4) * 85}ms`);
        requestAnimationFrame(() => item.classList.add('is-revealed'));
      });
    });
    cmo.observe(communityBoard, { childList: true });
  }

  // 4. Subtle scroll-linked kinetic parallax (ribbon & About stack)
  const ribbonBand = document.querySelector('.tape-marquee-band');
  const aboutCollage = document.querySelector('.about-collage');
  let rafPending = false;

  const updateScrollMotion = () => {
    rafPending = false;
    const vh = window.innerHeight || 800;

    if (ribbonBand) {
      const rect = ribbonBand.getBoundingClientRect();
      if (rect.bottom >= -120 && rect.top <= vh + 120) {
        const progress = (vh - rect.top) / (vh + rect.height);
        const shift = (progress - 0.5) * -48;
        ribbonBand.style.setProperty('--ribbon-scroll-x', `${shift.toFixed(1)}px`);
      }
    }

    if (aboutCollage && window.innerWidth > 960) {
      const rect = aboutCollage.getBoundingClientRect();
      if (rect.bottom >= 0 && rect.top <= vh) {
        const progress = (vh - rect.top) / (vh + rect.height);
        const offset = Math.max(-16, Math.min(16, (progress - 0.5) * -26));
        aboutCollage.style.setProperty('--collage-parallax', `${offset.toFixed(1)}px`);
      }
    }

    // Bottom-of-page safety net so footer / bottom elements never stay hidden
    const nearBottom = window.scrollY + vh >= document.documentElement.scrollHeight - 40;
    if (nearBottom) {
      revealTargets.forEach((el) => {
        if (!el.classList.contains('is-revealed')) {
          const rect = el.getBoundingClientRect();
          if (rect.top < vh) revealEl(el);
        }
      });
    }
  };

  window.addEventListener(
    'scroll',
    () => {
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(updateScrollMotion);
      }
    },
    { passive: true }
  );

  // 5. Tactile soft studio-lamp hover sheen on desktop pointers
  const hasFinePointer =
    window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  if (hasFinePointer) {
    const sheenCards = document.querySelectorAll(
      '.dir-card, .testimonial-card, .lab-wip-card'
    );
    sheenCards.forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        card.style.setProperty('--mx', `${x.toFixed(1)}%`);
        card.style.setProperty('--my', `${y.toFixed(1)}%`);
      });
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMotion);
} else {
  initMotion();
}
