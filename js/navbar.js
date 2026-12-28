/**
 * SPLICE ACADEMY (SPAC) — STUDIO INTERACTION ENGINE
 * - Collapsing glass navbar + scroll-driven SMPTE timecode
 * - Draggable physical studio stickers on the hero cutting mat
 * - Interactive scrubbable edit-bench timeline & "Splice Cut" toy
 * - Peelable "Pull Me" studio tip corner tab
 * - Discipline filtering, live ⌘K search, and interactive Note Reader modal
 */

const STUDIO_TIPS = [
  {
    tag: 'EDITING · MATCH CUT',
    text: 'Cut 2 frames early on motion—your eye finishes the trajectory before your brain notices the splice.'
  },
  {
    tag: 'AUDIO · DIALOGUE',
    text: 'High-pass lav mics gently around 80Hz and nudge boom phase by samples before reaching for EQ.'
  },
  {
    tag: 'FRONTEND · SPRING MOTION',
    text: 'Use cubic-bezier(0.22, 1.25, 0.36, 1) for playful pickups, and plain ease-out when setting things down.'
  },
  {
    tag: 'WORKFLOW · MEDIA',
    text: 'Export AV1 with an H.264 fallback and set explicit aspect-ratio on your video wrapper for zero shift.'
  }
];

const TIMELINE_STAGES = [
  {
    id: 'raw',
    range: [0, 25],
    badge: 'STAGE 01 · RAW LOG',
    timecode: '00:00:08:12',
    title: 'Sony S-Log3 · Flat Camera Original',
    caption: 'Low contrast, wide dynamic range, ungraded 10-bit footage straight off the card.',
    code: 'input: A004_C019_SLOG3.mov · 4K 24fps · 10-bit 4:2:2',
    modeClass: 'monitor--raw'
  },
  {
    id: 'grade',
    range: [25, 50],
    badge: 'STAGE 02 · COLOR GRADE',
    timecode: '00:00:24:04',
    title: 'DaVinci Resolve · ACEScct → Rec.709',
    caption: 'Rich shadows, balanced skin tones, and subtle halation locked to the brand palette.',
    code: 'node_04: CST(S-Gamut3 -> ACEScct) -> SplitTone(Berry/Salmon)',
    modeClass: 'monitor--grade'
  },
  {
    id: 'audio',
    range: [50, 75],
    badge: 'STAGE 03 · AUDIO SYNC',
    timecode: '00:00:41:19',
    title: 'Phase-Aligned Dialogue · -14 LUFS',
    caption: 'Transient beats lined up to frame edges so every cut lands right on the snare.',
    code: 'mix_bus: Loudness(-14 LUFS) · TruePeak(-1.0 dBTP) · Phase(0ms)',
    modeClass: 'monitor--audio'
  },
  {
    id: 'ship',
    range: [75, 101],
    badge: 'STAGE 04 · WEB SHIP',
    timecode: '00:01:02:00',
    title: 'Interactive Web Component · 60fps',
    caption: 'Zero-egress Cloudflare R2 stream wrapped in responsive HTML5 + ScrollTrigger.',
    code: '<video playsinline muted preload="metadata" poster="frame.avif" />',
    modeClass: 'monitor--ship'
  }
];

const NOTES_CONTENT = {
  'entry-camera-log': {
    id: 'SPAC-014',
    pillar: 'Video & Motion',
    swatch: 'swatch-video',
    readTime: '12 min read',
    date: '05 Sep 2026',
    title: 'From Camera Log to Web-Ready Video Component',
    intro: 'A complete walkthrough for taking flat 10-bit camera log footage, grading cleanly in DaVinci Resolve ACES, and shipping a crisp, fast-loading HTML5 video component with zero layout shift.',
    steps: [
      '00:00 — Project color management: set Color Science to ACEScct and tag clips accurately on ingest.',
      '03:40 — Export mezzanine ProRes 422 HQ, then transcode AV1 + H.264 fallback ladders via FFmpeg.',
      '08:15 — Wrap the player in an explicit aspect-ratio container with an AVIF first-frame poster.'
    ],
    codeLang: 'bash · ffmpeg web ladder',
    code: `ffmpeg -i master_prores.mov \\
  -c:v libsvtav1 -crf 30 -preset 6 -pix_fmt yuv420p10le \\
  -movflags +faststart -an \\
  splice_hero_av1.mp4`
  },
  'entry-audio-cuts': {
    id: 'SPAC-013',
    pillar: 'Frontend',
    swatch: 'swatch-coding',
    readTime: '8 min read',
    date: '01 Sep 2026',
    title: 'Matching Audio Cuts with Interactive Scroll Timelines',
    intro: 'Borrow pacing rules from your NLE timeline and bring them into the browser—mapping beat markers onto smooth scroll-linked animations without jank.',
    steps: [
      '00:00 — Export timeline marker timestamps from DaVinci Resolve or Premiere as a lightweight JSON array.',
      '02:50 — Normalize timestamps into 0..1 scroll progress stops for GSAP ScrollTrigger or native rAF.',
      '05:30 — Pair springy micro-overshoot curves on enter with crisp eased settles on rest.'
    ],
    codeLang: 'js · frame-locked cue map',
    code: `const cues = [0.0, 0.24, 0.52, 0.78]; // normalized beat markers
function activeCue(progress) {
  return cues.reduce((idx, stop, i) => (progress >= stop ? i : idx), 0);
}`
  },
  'entry-dialogue-norm': {
    id: 'SPAC-012',
    pillar: 'Audio Sync',
    swatch: 'swatch-audio',
    readTime: '15 min read',
    date: '28 Aug 2026',
    title: 'Dialogue Normalization & Multi-Mic Phase Alignment',
    intro: 'Why two mics on one speaker can suddenly sound hollow—and the fast sample-nudge workflow to make boom + lavalier tracks lock together like velvet.',
    steps: [
      '00:00 — Zoom into a sharp plosive consonant ("P" or "T") to inspect waveform polarity and arrival delay.',
      '04:20 — Slip the lavalier track by 1–4 milliseconds until the first positive peaks stack identically.',
      '10:05 — Run a gentle 80Hz high-pass filter and target -14 LUFS integrated loudness for web playback.'
    ],
    codeLang: 'spec · loudness targets',
    code: `Target Integrated : -14.0 LUFS
True Peak Ceiling :  -1.0 dBTP
Dialogue Floor    : -24.0 to -18.0 LUFS
High-Pass Roll-off:  80 Hz @ 12 dB/oct`
  },
  'entry-sanity-r2': {
    id: 'SPAC-011',
    pillar: 'Workflows',
    swatch: 'swatch-workflow',
    readTime: '6 min read',
    date: '22 Aug 2026',
    title: 'Zero-Egress Media Pipelines with Sanity & Cloudflare R2',
    intro: 'Keep video hosting costs at zero while editing notes in real time: connect Sanity Studio documents to Cloudflare R2 buckets and webhook-driven static revalidation.',
    steps: [
      '00:00 — Register the modular "note" schema in Sanity with slug, category enum, readTime, and videoUrl.',
      '02:15 — Upload encoded MP4/AV1 clips directly to an R2 public bucket fronted by a custom cache domain.',
      '04:30 — Trigger a Sanity webhook on publish to revalidate only the changed /notes/[slug] route.'
    ],
    codeLang: 'groq · latest archive notes',
    code: `*[_type == "note"] | order(publishedAt desc) {
  title,
  "slug": slug.current,
  category,
  readTime,
  summary,
  videoUrl
}`
  },
  'entry-shiki-code': {
    id: 'SPAC-010',
    pillar: 'Frontend',
    swatch: 'swatch-coding',
    readTime: '9 min read',
    date: '19 Aug 2026',
    title: 'Zero-JS Syntax Highlighting with Shiki & Portable Text',
    intro: 'Ship razor-sharp code recipes with zero client-side highlighting JS by pre-rendering TextMate tokens at build time inside Portable Text blocks.',
    steps: [
      '00:00 — Configure Shiki once in a server helper using a high-contrast darkroom theme.',
      '03:10 — Map custom Sanity code blocks inside PortableText components with optional filename headers.',
      '06:45 — Attach a tiny 12-line copy-to-clipboard button with tactile confirmation feedback.'
    ],
    codeLang: 'ts · server highlighter',
    code: `import { codeToHtml } from 'shiki';

export async function renderSnippet(code: string, lang = 'ts') {
  return codeToHtml(code, { lang, theme: 'vesper' });
}`
  },
  'entry-match-cutting': {
    id: 'SPAC-009',
    pillar: 'Video & Motion',
    swatch: 'swatch-video',
    readTime: '14 min read',
    date: '15 Aug 2026',
    title: 'Visual Cadence, Eye-Trace, and Match Cutting Mechanics',
    intro: 'Screen storytelling lives in the invisible space between frames. Learn how eye-trace continuity guides attention across cuts—and across page transitions.',
    steps: [
      '00:00 — Track where the viewer looks in the last 6 frames before a cut, then place the next focal anchor there.',
      '05:15 — Use deliberate stillness right before a kinetic move so motion feels intentional instead of noisy.',
      '10:30 — Translate cut rhythm into UI choreography: fast departures, unhurried arrivals.'
    ],
    codeLang: 'css · editorial motion curves',
    code: `:root {
  --ease-pickup: cubic-bezier(0.22, 1.25, 0.36, 1);
  --ease-settle: cubic-bezier(0.22, 1, 0.36, 1);
}`
  }
};

class SpliceStudioApp {
  constructor() {
    this.nav = document.querySelector('#liquid-glass-nav');
    this.progressBar = document.querySelector('#nav-scroll-progress-bar');
    this.isCollapsed = false;
    this.ticking = false;
    this.tipIndex = 0;
    this.spliceCount = 0;
    this.topZ = 20;

    this.init();
  }

  init() {
    this.setupScrollSystem();
    this.setupDraggableStickers();
    this.setupSectionsDropdown();
    this.setupPullTab();
    this.setupPillarFiltering();
    this.setupSearchPalette();
    this.setupNoteReader();
    this.setupMobileMenu();
  }

  setupSectionsDropdown() {
    const wrap = document.getElementById('nav-sections-wrap');
    const btn = document.getElementById('nav-sections-btn');
    const menu = document.getElementById('nav-sections-menu');
    if (!wrap || !btn || !menu) return;

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = menu.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(open));
    });

    document.addEventListener('click', (e) => {
      if (!wrap.contains(e.target) && menu.classList.contains('is-open')) {
        menu.classList.remove('is-open');
        btn.setAttribute('aria-expanded', 'false');
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menu.classList.contains('is-open')) {
        menu.classList.remove('is-open');
        btn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* ------------------------------------------------------------------------
     1. COLLAPSING GLASS NAVBAR + SCROLL-DRIVEN SMPTE TIMECODE
     ------------------------------------------------------------------------ */
  setupScrollSystem() {
    const update = () => {
      const scrollY = Math.max(0, window.pageYOffset || document.documentElement.scrollTop);
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, scrollY / maxScroll));

      // Progress bar
      if (this.progressBar) {
        this.progressBar.style.width = `${(ratio * 100).toFixed(2)}%`;
      }

      // Collapse hysteresis
      if (this.nav) {
        if (!this.isCollapsed && scrollY > 88) {
          this.isCollapsed = true;
          this.nav.classList.add('is-collapsed');
        } else if (this.isCollapsed && scrollY < 56) {
          this.isCollapsed = false;
          this.nav.classList.remove('is-collapsed');
        }
      }

      this.ticking = false;
    };

    const requestTick = () => {
      if (!this.ticking) {
        window.requestAnimationFrame(update);
        this.ticking = true;
      }
    };

    window.addEventListener('scroll', requestTick, { passive: true });
    window.addEventListener('resize', requestTick, { passive: true });
    update();
  }

  /* ------------------------------------------------------------------------
     2. DRAGGABLE PHYSICAL STUDIO STICKERS (Sweet Tape Tactile Spirit)
     ------------------------------------------------------------------------ */
  setupDraggableStickers() {
    const stickers = document.querySelectorAll('.studio-sticker');
    if (!stickers.length) return;

    stickers.forEach((sticker) => {
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let offsetX = 0;
      let offsetY = 0;

      const onPointerDown = (e) => {
        dragging = true;
        this.topZ += 1;
        sticker.style.zIndex = String(this.topZ);
        sticker.classList.add('is-dragging');
        sticker.setPointerCapture(e.pointerId);

        startX = e.clientX - offsetX;
        startY = e.clientY - offsetY;
      };

      const onPointerMove = (e) => {
        if (!dragging) return;
        offsetX = e.clientX - startX;
        offsetY = e.clientY - startY;
        sticker.style.setProperty('--drag-x', `${offsetX}px`);
        sticker.style.setProperty('--drag-y', `${offsetY}px`);
      };

      const onPointerUp = (e) => {
        if (!dragging) return;
        dragging = false;
        sticker.classList.remove('is-dragging');
        if (sticker.hasPointerCapture(e.pointerId)) {
          sticker.releasePointerCapture(e.pointerId);
        }
      };

      sticker.addEventListener('pointerdown', onPointerDown);
      sticker.addEventListener('pointermove', onPointerMove);
      sticker.addEventListener('pointerup', onPointerUp);
      sticker.addEventListener('pointercancel', onPointerUp);
    });
  }

  /* ------------------------------------------------------------------------
     3. INTERACTIVE SCRUBBABLE EDIT-BENCH TIMELINE IN HERO
     ------------------------------------------------------------------------ */
  setupInteractiveTimeline() {
    const rangeInput = document.getElementById('timeline-scrubber');
    const playhead = document.getElementById('bench-playhead');
    const monitor = document.getElementById('bench-monitor');
    const stageBadge = document.getElementById('bench-stage-badge');
    const stageTime = document.getElementById('bench-timecode');
    const stageTitle = document.getElementById('bench-stage-title');
    const stageCaption = document.getElementById('bench-stage-caption');
    const stageCode = document.getElementById('bench-stage-code');
    const spliceBtn = document.getElementById('btn-splice-cut');
    const spliceStatus = document.getElementById('splice-cut-status');
    const spliceMarksLayer = document.getElementById('splice-marks-layer');
    const stagePills = document.querySelectorAll('.stage-jump-btn');

    if (!rangeInput || !playhead || !monitor) return;

    const renderAtPercent = (pct) => {
      const clamped = Math.min(100, Math.max(0, Number(pct)));
      playhead.style.left = `${clamped}%`;

      const stage = TIMELINE_STAGES.find(
        (s) => clamped >= s.range[0] && clamped < s.range[1]
      ) || TIMELINE_STAGES[TIMELINE_STAGES.length - 1];

      monitor.classList.remove('monitor--raw', 'monitor--grade', 'monitor--audio', 'monitor--ship');
      monitor.classList.add(stage.modeClass);

      if (stageBadge) stageBadge.textContent = stage.badge;
      if (stageTime) stageTime.textContent = stage.timecode;
      if (stageTitle) stageTitle.textContent = stage.title;
      if (stageCaption) stageCaption.textContent = stage.caption;
      if (stageCode) stageCode.textContent = stage.code;

      stagePills.forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.stage === stage.id);
      });
    };

    rangeInput.addEventListener('input', (e) => {
      renderAtPercent(e.target.value);
    });

    stagePills.forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetPct = btn.dataset.pct;
        rangeInput.value = targetPct;
        renderAtPercent(targetPct);
      });
    });

    if (spliceBtn && spliceMarksLayer) {
      spliceBtn.addEventListener('click', () => {
        const pos = Number(rangeInput.value);
        this.spliceCount += 1;

        // Drop a crisp physical splice cut line onto the timeline
        const mark = document.createElement('span');
        mark.className = 'splice-cut-mark';
        mark.style.left = `${pos}%`;
        spliceMarksLayer.appendChild(mark);

        // Keep at most 6 splice marks so it stays tidy
        while (spliceMarksLayer.children.length > 6) {
          spliceMarksLayer.removeChild(spliceMarksLayer.firstChild);
        }

        // Flash monitor like an NLE razor cut
        monitor.classList.remove('is-cutting');
        void monitor.offsetWidth;
        monitor.classList.add('is-cutting');

        if (spliceStatus) {
          spliceStatus.textContent = `Cut #${String(this.spliceCount).padStart(2, '0')} dropped @ ${Math.round(pos)}%`;
        }
      });
    }

    renderAtPercent(rangeInput.value);
  }

  /* ------------------------------------------------------------------------
     4. "PULL ME" TAPE CORNER TAB (Cycles Real Studio Craft Tips)
     ------------------------------------------------------------------------ */
  setupPullTab() {
    const pullBtn = document.getElementById('pull-tab-btn');
    const tipDrawer = document.getElementById('pull-tip-drawer');
    const tipTag = document.getElementById('pull-tip-tag');
    const tipText = document.getElementById('pull-tip-text');
    const nextTipBtn = document.getElementById('pull-tip-next');
    const closeTipBtn = document.getElementById('pull-tip-close');

    if (!pullBtn || !tipDrawer) return;

    const showTip = (idx) => {
      const tip = STUDIO_TIPS[idx % STUDIO_TIPS.length];
      if (tipTag) tipTag.textContent = tip.tag;
      if (tipText) tipText.textContent = tip.text;
    };

    pullBtn.addEventListener('click', () => {
      const isOpen = tipDrawer.classList.toggle('is-open');
      pullBtn.setAttribute('aria-expanded', String(isOpen));
      if (isOpen) {
        showTip(this.tipIndex);
      }
    });

    if (nextTipBtn) {
      nextTipBtn.addEventListener('click', () => {
        this.tipIndex = (this.tipIndex + 1) % STUDIO_TIPS.length;
        showTip(this.tipIndex);
      });
    }

    if (closeTipBtn) {
      closeTipBtn.addEventListener('click', () => {
        tipDrawer.classList.remove('is-open');
        pullBtn.setAttribute('aria-expanded', 'false');
      });
    }
  }

  /* ------------------------------------------------------------------------
     5. DISCIPLINE FILTERING (Supports dynamic Supabase note hydration)
     ------------------------------------------------------------------------ */
  setupPillarFiltering() {
    const navLinks = document.querySelectorAll('.nav-link-item[data-pillar], .mobile-glass-link[data-pillar]');
    const filterButtons = document.querySelectorAll('.filter-keycap[data-pillar]');
    const countLabel = document.getElementById('archive-count');
    const sheet = document.getElementById('mobile-glass-sheet');
    this.activePillar = 'all';

    const applyFilter = (pillar, shouldScroll = false) => {
      this.activePillar = pillar;
      const cards = document.querySelectorAll('.pinned-card[data-pillar]');

      navLinks.forEach((link) => {
        link.classList.toggle('is-active', link.dataset.pillar === pillar);
      });

      filterButtons.forEach((btn) => {
        const active = btn.dataset.pillar === pillar;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });

      const legacyToNew = {
        video: 'post-editing',
        coding: 'creative-code',
        audio: 'live-production',
        workflow: 'practice-legal'
      };

      let visible = 0;
      cards.forEach((card) => {
        const cardPillar = legacyToNew[card.dataset.pillar] || card.dataset.pillar;
        const match = pillar === 'all' || cardPillar === pillar;
        card.hidden = !match;
        if (match) visible += 1;
      });

      if (countLabel) {
        countLabel.textContent = `${String(visible).padStart(2, '0')} ${visible === 1 ? 'NOTE' : 'NOTES'}`;
      }

      if (shouldScroll) {
        const archive = document.getElementById('archive');
        if (archive) {
          const top = archive.getBoundingClientRect().top + window.scrollY - 84;
          window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        }
      }

      if (sheet && sheet.classList.contains('is-open')) {
        sheet.classList.remove('is-open');
      }
    };

    this.applyFilter = applyFilter;

    navLinks.forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        applyFilter(link.dataset.pillar, true);
      });
    });

    filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        applyFilter(btn.dataset.pillar, false);
      });
    });
  }

  /* ------------------------------------------------------------------------
     6. INTERACTIVE NOTE READER MODAL (Renders Modular Sections & Legacy Notes)
     ------------------------------------------------------------------------ */
  setupNoteReader() {
    const modal = document.getElementById('note-reader-modal');
    const closeBtn = document.getElementById('reader-close-btn');
    const saveBtn = document.getElementById('reader-save-btn');
    const copyBtn = document.getElementById('reader-copy-btn');
    const pinboardGrid = document.querySelector('.pinboard-grid');

    if (!modal) return;

    this.savedIds = new Set();
    this.activeReaderNoteUuid = null;

    const idEl = document.getElementById('reader-note-id');
    const pillarEl = document.getElementById('reader-pillar');
    const swatchEl = document.getElementById('reader-swatch');
    const metaEl = document.getElementById('reader-meta');
    const titleEl = document.getElementById('reader-title');
    const introEl = document.getElementById('reader-intro');
    const blocksContainer = document.getElementById('reader-blocks-container');
    const stepsEl = document.getElementById('reader-steps');
    const videoWrap = document.getElementById('reader-video-wrap');
    const videoLink = document.getElementById('reader-video-link');
    const codeWrap = document.getElementById('reader-code-wrap');
    const langEl = document.getElementById('reader-code-lang');
    const codeEl = document.getElementById('reader-code-block');

    let currentCode = '';

    const parseVideoEmbed = (rawUrl) => {
      if (!rawUrl || !/^https?:\/\//i.test(rawUrl.trim())) return null;
      const url = rawUrl.trim();
      const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
      if (yt) return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${yt[1]}` };
      const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
      if (vm) return { kind: 'iframe', src: `https://player.vimeo.com/video/${vm[1]}` };
      if (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url)) return { kind: 'video', src: url };
      return { kind: 'link', src: url };
    };

    const isSafeMediaUrl = (url) => {
      if (!url || typeof url !== 'string') return false;
      const t = url.trim();
      return /^https?:\/\//i.test(t) || /^assets\/[a-zA-Z0-9._/-]+$/.test(t);
    };

    const renderInlineRich = (str) => {
      const frag = document.createDocumentFragment();
      const re = /(\*\*[^*\n]+?\*\*|__[^_\n]+?__|`[^`\n]+?`|\*[^*\n]+?\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
      let last = 0;
      let m;
      while ((m = re.exec(str)) !== null) {
        if (m.index > last) frag.appendChild(document.createTextNode(str.slice(last, m.index)));
        const tok = m[0];
        if (tok.startsWith('**') && tok.endsWith('**')) {
          const el = document.createElement('strong');
          el.textContent = tok.slice(2, -2);
          frag.appendChild(el);
        } else if (tok.startsWith('__') && tok.endsWith('__')) {
          const el = document.createElement('u');
          el.textContent = tok.slice(2, -2);
          frag.appendChild(el);
        } else if (tok.startsWith('`') && tok.endsWith('`')) {
          const el = document.createElement('code');
          el.className = 'rt-inline-code';
          el.textContent = tok.slice(1, -1);
          frag.appendChild(el);
        } else if (tok.startsWith('*') && tok.endsWith('*')) {
          const el = document.createElement('em');
          el.textContent = tok.slice(1, -1);
          frag.appendChild(el);
        } else if (tok.startsWith('[')) {
          const lm = tok.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
          if (lm) {
            const a = document.createElement('a');
            a.className = 'rt-link';
            a.href = lm[2].trim();
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.textContent = lm[1];
            frag.appendChild(a);
          } else {
            frag.appendChild(document.createTextNode(tok));
          }
        }
        last = re.lastIndex;
      }
      if (last < str.length) frag.appendChild(document.createTextNode(str.slice(last)));
      return frag;
    };

    const isTableSep = (ln) => {
      if (!ln || !ln.includes('|')) return false;
      const cells = ln.trim().replace(/^\|/, '').replace(/\|$/, '').split('|');
      return cells.length >= 2 && cells.every((c) => /^\s*:?-{2,}:?\s*$/.test(c));
    };

    const splitRow = (ln) => ln.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

    const renderRichBlock = (container, rawText) => {
      const lines = String(rawText || '').replace(/\r\n/g, '\n').trim().split('\n');
      let i = 0;
      const getLevel = (ln) => {
        const m = ln.match(/^([ \t]*)/);
        return m ? Math.floor(m[1].replace(/\t/g, '  ').length / 2) : 0;
      };
      while (i < lines.length) {
        const line = lines[i];
        if (!line.trim()) { i += 1; continue; }
        if (line.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
          const headers = splitRow(line);
          const aligns = splitRow(lines[i + 1]).map((c) => {
            const t = c.trim();
            if (t.startsWith(':') && t.endsWith(':')) return 'center';
            if (t.endsWith(':')) return 'right';
            return 'left';
          });
          const wrap = document.createElement('div');
          wrap.className = 'rt-table-wrap';
          const table = document.createElement('table');
          table.className = 'rt-table';
          const thead = document.createElement('thead');
          const htr = document.createElement('tr');
          headers.forEach((h, idx) => {
            const th = document.createElement('th');
            if (aligns[idx] && aligns[idx] !== 'left') th.className = `rt-align-${aligns[idx]}`;
            th.appendChild(renderInlineRich(h));
            htr.appendChild(th);
          });
          thead.appendChild(htr);
          table.appendChild(thead);
          const tbody = document.createElement('tbody');
          i += 2;
          while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
            const cells = splitRow(lines[i]);
            const tr = document.createElement('tr');
            const n = Math.max(headers.length, cells.length);
            for (let c = 0; c < n; c += 1) {
              const td = document.createElement('td');
              if (aligns[c] && aligns[c] !== 'left') td.className = `rt-align-${aligns[c]}`;
              td.appendChild(renderInlineRich(cells[c] || ''));
              tr.appendChild(td);
            }
            tbody.appendChild(tr);
            i += 1;
          }
          table.appendChild(tbody);
          wrap.appendChild(table);
          container.appendChild(wrap);
          continue;
        }
        if (/^\s*[-•*◦▪]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
          const stack = [];
          let root = null;
          while (i < lines.length) {
            const cur = lines[i];
            const isUl = /^\s*[-•*◦▪]\s+/.test(cur);
            const isOl = /^\s*\d+\.\s+/.test(cur);
            if (!isUl && !isOl) break;
            const kind = isUl ? 'ul' : 'ol';
            const lvl = getLevel(cur);
            const txt = isUl ? cur.replace(/^\s*[-•*◦▪]\s+/, '') : cur.replace(/^\s*\d+\.\s+/, '');
            while (stack.length > 1 && (stack[stack.length - 1].lvl > lvl || (stack[stack.length - 1].lvl === lvl && stack[stack.length - 1].kind !== kind))) {
              stack.pop();
            }
            if (stack.length === 0) {
              const el = document.createElement(kind);
              el.className = `rt-list rt-list--${kind}`;
              root = el;
              stack.push({ el, lvl, kind });
            } else {
              const top = stack[stack.length - 1];
              if (lvl > top.lvl) {
                const sub = document.createElement(kind);
                sub.className = `rt-list rt-list--${kind} rt-list--nested`;
                (top.el.lastElementChild || top.el).appendChild(sub);
                stack.push({ el: sub, lvl, kind });
              } else if (lvl === top.lvl && top.kind !== kind) {
                break;
              }
            }
            const li = document.createElement('li');
            li.appendChild(renderInlineRich(txt));
            stack[stack.length - 1].el.appendChild(li);
            i += 1;
          }
          if (root) container.appendChild(root);
          continue;
        }
        const p = document.createElement('p');
        p.className = 'rt-para';
        let first = true;
        while (
          i < lines.length &&
          lines[i].trim() &&
          !/^\s*[-•*◦▪]\s+/.test(lines[i]) &&
          !/^\s*\d+\.\s+/.test(lines[i]) &&
          !(lines[i].includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1]))
        ) {
          if (!first) p.appendChild(document.createElement('br'));
          p.appendChild(renderInlineRich(lines[i]));
          first = false;
          i += 1;
        }
        container.appendChild(p);
      }
    };

    const renderModularBlocks = (blocks) => {
      blocksContainer.innerHTML = '';
      blocks.forEach((block) => {
        if (block.type === 'break') {
          const safeStyle = ['space', 'line', 'dashed', 'dotted', 'dots', 'splice'].includes(block.style) ? block.style : 'line';
          const safeSize = ['sm', 'md', 'lg'].includes(block.size) ? block.size : 'md';
          const brk = document.createElement('div');
          brk.className = `rt-break rt-break--${safeStyle} rt-break--${safeSize}`;
          brk.setAttribute('role', safeStyle === 'space' ? 'presentation' : 'separator');
          if (safeStyle === 'dots' || safeStyle === 'splice') {
            const orn = document.createElement('span');
            orn.className = 'rt-break__ornament';
            orn.textContent = safeStyle === 'dots' ? '•  •  •' : '✂';
            brk.appendChild(orn);
          }
          blocksContainer.appendChild(brk);
        } else if (block.type === 'heading' && block.text?.trim()) {
          const wrap = document.createElement('div');
          wrap.className = 'reader-block-heading';
          if (block.timecode?.trim()) {
            const badge = document.createElement('span');
            badge.className = 'reader-block-time';
            badge.textContent = block.timecode.trim();
            wrap.appendChild(badge);
          }
          const h3 = document.createElement('h3');
          h3.className = 'reader-block-h3';
          h3.textContent = block.text.trim();
          wrap.appendChild(h3);
          blocksContainer.appendChild(wrap);
        } else if (block.type === 'text' && block.text?.trim()) {
          const wrap = document.createElement('div');
          wrap.className = 'reader-block-text rt-content';
          renderRichBlock(wrap, block.text);
          blocksContainer.appendChild(wrap);
        } else if (block.type === 'callout' && block.text?.trim()) {
          const box = document.createElement('div');
          box.className = 'reader-block-callout rt-content';
          renderRichBlock(box, block.text);
          blocksContainer.appendChild(box);
        } else if (block.type === 'code' && block.code?.trim()) {
          const wrap = document.createElement('div');
          wrap.className = 'reader-code-wrap';
          const head = document.createElement('div');
          head.className = 'reader-code-head';
          const langSpan = document.createElement('span');
          langSpan.textContent = block.lang?.trim() || 'snippet';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'reader-copy-btn';
          btn.textContent = 'Copy snippet';
          btn.addEventListener('click', async () => {
            try {
              await navigator.clipboard.writeText(block.code);
              btn.textContent = 'Copied ✓';
              setTimeout(() => { btn.textContent = 'Copy snippet'; }, 1600);
            } catch {
              btn.textContent = 'Select & Copy';
            }
          });
          head.append(langSpan, btn);
          const pre = document.createElement('pre');
          pre.className = 'reader-code-pre';
          const codeNode = document.createElement('code');
          codeNode.textContent = block.code;
          pre.appendChild(codeNode);
          wrap.append(head, pre);
          blocksContainer.appendChild(wrap);
        } else if (block.type === 'image' && isSafeMediaUrl(block.url)) {
          const fig = document.createElement('figure');
          fig.className = 'reader-block-figure';
          const img = document.createElement('img');
          img.src = block.url.trim();
          img.alt = block.caption?.trim() || 'Note media';
          img.loading = 'lazy';
          fig.appendChild(img);
          if (block.caption?.trim()) {
            const cap = document.createElement('figcaption');
            cap.className = 'reader-block-caption';
            cap.textContent = block.caption.trim();
            fig.appendChild(cap);
          }
          blocksContainer.appendChild(fig);
        } else if (block.type === 'video' && block.url?.trim()) {
          const parsed = parseVideoEmbed(block.url);
          if (!parsed) return;
          const fig = document.createElement('figure');
          fig.className = 'reader-block-figure';
          if (parsed.kind === 'iframe' || parsed.kind === 'video') {
            const frame = document.createElement('div');
            frame.className = 'reader-block-video';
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
          } else {
            const a = document.createElement('a');
            a.href = parsed.src;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.className = 'reader-video-pill';
            a.textContent = '▶ Watch Breakdown Video ↗';
            fig.appendChild(a);
          }
          if (block.caption?.trim()) {
            const cap = document.createElement('figcaption');
            cap.className = 'reader-block-caption';
            cap.textContent = block.caption.trim();
            fig.appendChild(cap);
          }
          blocksContainer.appendChild(fig);
        }
      });
    };

    const updateReaderSaveBtn = () => {
      if (!saveBtn) return;
      if (!this.activeReaderNoteUuid) {
        saveBtn.hidden = true;
        return;
      }
      saveBtn.hidden = false;
      const isSaved = this.savedIds.has(this.activeReaderNoteUuid);
      saveBtn.classList.toggle('is-saved', isSaved);
      saveBtn.setAttribute('aria-pressed', String(isSaved));
      saveBtn.textContent = isSaved ? '★ Saved' : '☆ Save';
    };

    this.updateReaderSaveBtn = updateReaderSaveBtn;

    const openNote = (noteId) => {
      const data = NOTES_CONTENT[noteId];
      if (!data) return;

      this.activeReaderNoteUuid = data.dbId || null;
      updateReaderSaveBtn();

      idEl.textContent = data.id;
      pillarEl.textContent = data.pillar;
      swatchEl.className = `pillar-swatch ${data.swatch}`;
      metaEl.textContent = `${data.date} · ${data.readTime}`;
      titleEl.textContent = data.title;
      introEl.textContent = data.intro;

      const hasBlocks = Array.isArray(data.blocks) && data.blocks.length > 0;

      if (hasBlocks && blocksContainer) {
        renderModularBlocks(data.blocks);
        blocksContainer.hidden = false;
        if (stepsEl) stepsEl.hidden = true;
        if (videoWrap) videoWrap.hidden = true;
        if (codeWrap) codeWrap.hidden = true;
      } else {
        if (blocksContainer) {
          blocksContainer.innerHTML = '';
          blocksContainer.hidden = true;
        }

        stepsEl.innerHTML = '';
        const steps = Array.isArray(data.steps) ? data.steps : [];
        stepsEl.hidden = steps.length === 0;
        steps.forEach((step) => {
          const li = document.createElement('li');
          li.textContent = step;
          stepsEl.appendChild(li);
        });

        if (videoWrap && videoLink) {
          if (data.videoUrl && /^https?:\/\//i.test(data.videoUrl)) {
            videoLink.href = data.videoUrl;
            videoWrap.hidden = false;
          } else {
            videoWrap.hidden = true;
          }
        }

        if (data.code) {
          langEl.textContent = data.codeLang || 'snippet';
          codeEl.textContent = data.code;
          currentCode = data.code;
          if (codeWrap) codeWrap.hidden = false;
        } else {
          currentCode = '';
          if (codeWrap) codeWrap.hidden = true;
        }
      }

      if (copyBtn) copyBtn.textContent = 'Copy snippet';
      modal.classList.add('is-active');
      modal.setAttribute('aria-hidden', 'false');
    };

    const closeNote = () => {
      modal.classList.remove('is-active');
      modal.setAttribute('aria-hidden', 'true');
      this.activeReaderNoteUuid = null;
      if (blocksContainer) blocksContainer.innerHTML = '';
    };

    this.openNoteById = openNote;

    if (saveBtn) {
      saveBtn.addEventListener('click', async () => {
        if (!this.activeReaderNoteUuid || typeof this.onToggleSave !== 'function') return;
        saveBtn.disabled = true;
        await this.onToggleSave(this.activeReaderNoteUuid);
        saveBtn.disabled = false;
      });
    }

    if (pinboardGrid) {
      pinboardGrid.addEventListener('click', async (e) => {
        const cardSaveBtn = e.target.closest('.card-save-btn');
        if (cardSaveBtn) {
          e.preventDefault();
          e.stopPropagation();
          const uuid = cardSaveBtn.dataset.noteUuid;
          if (uuid && typeof this.onToggleSave === 'function') {
            cardSaveBtn.disabled = true;
            await this.onToggleSave(uuid);
            cardSaveBtn.disabled = false;
          }
          return;
        }

        const card = e.target.closest('.pinned-card[data-note-id], .pinned-ticket[data-note-id]');
        if (!card) return;
        e.preventDefault();
        openNote(card.dataset.noteId);
      });
    }

    if (closeBtn) closeBtn.addEventListener('click', closeNote);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeNote();
    });

    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(currentCode);
          copyBtn.textContent = 'Copied ✓';
          setTimeout(() => { copyBtn.textContent = 'Copy snippet'; }, 1600);
        } catch {
          copyBtn.textContent = 'Select & Copy';
        }
      });
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('is-active')) {
        closeNote();
      }
    });
  }

  /* ------------------------------------------------------------------------
     7. COMMAND SEARCH PALETTE (⌘K, Event-Delegated for Live Notes)
     ------------------------------------------------------------------------ */
  setupSearchPalette() {
    const modal = document.getElementById('search-palette-modal');
    const input = document.getElementById('search-palette-input');
    const closeBtn = document.getElementById('close-modal-btn');
    const triggers = document.querySelectorAll('#nav-search-btn, #hero-search-trigger');
    const listEl = modal ? modal.querySelector('.search-palette__list') : null;
    const empty = document.getElementById('search-empty-state');

    if (!modal || !input) return;

    const filterItems = (q) => {
      const term = q.trim().toLowerCase();
      const items = modal.querySelectorAll('.search-palette__item');
      let count = 0;
      items.forEach((item) => {
        const ok = !term || item.textContent.toLowerCase().includes(term);
        item.hidden = !ok;
        if (ok) count += 1;
      });
      if (empty) empty.hidden = count > 0;
    };

    const open = () => {
      modal.classList.add('is-active');
      modal.setAttribute('aria-hidden', 'false');
      input.value = '';
      filterItems('');
      setTimeout(() => input.focus(), 40);
    };

    const close = () => {
      modal.classList.remove('is-active');
      modal.setAttribute('aria-hidden', 'true');
    };

    triggers.forEach((t) => t.addEventListener('click', open));
    input.addEventListener('input', (e) => filterItems(e.target.value));
    if (closeBtn) closeBtn.addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

    if (listEl) {
      listEl.addEventListener('click', (e) => {
        const item = e.target.closest('.search-palette__item');
        if (!item) return;
        const noteId = item.dataset.target;
        close();
        if (noteId && typeof this.openNoteById === 'function') {
          this.openNoteById(noteId);
        }
      });
    }

    window.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (modal.classList.contains('is-active')) close();
        else open();
      } else if (e.key === 'Escape' && modal.classList.contains('is-active')) {
        close();
      }
    });
  }

  /* ------------------------------------------------------------------------
     LIVE SUPABASE NOTES HYDRATION (Replaces Pinboard + ⌘K + Reader Safely)
     ------------------------------------------------------------------------ */
  setNotes(rows) {
    if (!Array.isArray(rows) || rows.length === 0) return;

    const pillarMeta = {
      'craft-theory': { label: 'Craft & Theory', short: 'Craft', swatch: 'swatch-video', tape: 'tape-strip--salmon' },
      'cinematography': { label: 'Cinematography', short: 'Cinema', swatch: 'swatch-video', tape: 'tape-strip--salmon' },
      'post-editing': { label: 'Post & Editing', short: 'Editing', swatch: 'swatch-video', tape: 'tape-strip--salmon' },
      'motion-vfx': { label: 'Motion & VFX', short: 'Motion', swatch: 'swatch-coding', tape: 'tape-strip--berry' },
      'brand-graphic': { label: 'Brand Graphic', short: 'Brand', swatch: 'swatch-coding', tape: 'tape-strip--berry' },
      'creative-code': { label: 'Creative Code', short: 'Code', swatch: 'swatch-coding', tape: 'tape-strip--berry' },
      'marketing-strategic': { label: 'Marketing & Strategic', short: 'Marketing', swatch: 'swatch-workflow', tape: 'tape-strip--violet' },
      'live-production': { label: 'Live Production', short: 'Live', swatch: 'swatch-audio', tape: 'tape-strip--gray' },
      'practice-legal': { label: 'Practice & Legal', short: 'Legal', swatch: 'swatch-workflow', tape: 'tape-strip--violet' },
      video: { label: 'Post & Editing', short: 'Editing', swatch: 'swatch-video', tape: 'tape-strip--salmon' },
      coding: { label: 'Creative Code', short: 'Code', swatch: 'swatch-coding', tape: 'tape-strip--berry' },
      audio: { label: 'Live Production', short: 'Live', swatch: 'swatch-audio', tape: 'tape-strip--gray' },
      workflow: { label: 'Practice & Legal', short: 'Legal', swatch: 'swatch-workflow', tape: 'tape-strip--violet' }
    };

    const tapeTilts = ['-3deg', '2deg', '-2deg', '3deg', '-2.5deg', '1.5deg'];
    const pinboardGrid = document.querySelector('.pinboard-grid');
    const searchList = document.querySelector('.search-palette__list');

    // Rebuild NOTES_CONTENT lookup cleanly
    Object.keys(NOTES_CONTENT).forEach((k) => delete NOTES_CONTENT[k]);
    if (pinboardGrid) pinboardGrid.innerHTML = '';
    if (searchList) searchList.innerHTML = '';

    // Show admin-pinned featured notes on the homepage spotlight (up to 3, falling back to latest 3)
    const featuredRows = rows.filter((r) => Boolean(r.is_featured));
    const spotlightRows = (featuredRows.length > 0 ? featuredRows : rows).slice(0, 3);
    const spotlightKeys = new Set(spotlightRows.map((r) => r.slug || r.id));

    rows.forEach((row, idx) => {
      const key = row.slug || row.id;
      const meta = pillarMeta[row.pillar] || pillarMeta['post-editing'];
      const dateObj = new Date(row.published_at || row.created_at || Date.now());
      const dateStr = Number.isNaN(dateObj.getTime())
        ? 'Live'
        : dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      const readTimeStr = `${row.read_time_minutes || 5} min read`;

      NOTES_CONTENT[key] = {
        dbId: row.id || null,
        id: row.code || `SPAC-${String(idx + 1).padStart(3, '0')}`,
        pillar: meta.label,
        swatch: meta.swatch,
        readTime: readTimeStr,
        date: dateStr,
        title: row.title,
        intro: row.summary,
        blocks: Array.isArray(row.blocks) ? row.blocks : [],
        steps: Array.isArray(row.steps) ? row.steps : [],
        codeLang: row.code_lang || 'snippet',
        code: row.code_snippet || '',
        videoUrl: row.video_url || ''
      };

      // Render compact title-only pinned ticket on homepage (up to 3 admin-pinned / latest notes)
      if (pinboardGrid && spotlightKeys.has(key)) {
        const ticket = document.createElement('a');
        ticket.href = `#${key}`;
        let styleClass = '';
        if (row.card_style === 'paper') styleClass = ' pinned-ticket--paper';
        else if (row.card_style === 'berry') styleClass = ' pinned-ticket--berry';
        ticket.className = `pinned-ticket${styleClass}`;
        ticket.dataset.pillar = row.pillar;
        ticket.dataset.noteId = key;

        const pinIcon = document.createElement('span');
        pinIcon.className = 'pinned-ticket__pin';
        pinIcon.setAttribute('aria-hidden', 'true');
        pinIcon.textContent = '📌';

        const titleSpan = document.createElement('span');
        titleSpan.className = 'pinned-ticket__title';
        titleSpan.textContent = row.title;

        const arrowSpan = document.createElement('span');
        arrowSpan.className = 'pinned-ticket__arrow';
        arrowSpan.setAttribute('aria-hidden', 'true');
        arrowSpan.textContent = '↗';

        ticket.append(pinIcon, titleSpan, arrowSpan);
        pinboardGrid.appendChild(ticket);
      }

      // Render ⌘K search palette item
      if (searchList) {
        const li = document.createElement('li');
        li.className = 'search-palette__item';
        li.dataset.target = key;

        const titleSpan = document.createElement('span');
        titleSpan.textContent = row.title;

        const catSpan = document.createElement('span');
        catSpan.className = 'mono-label';
        catSpan.textContent = meta.short;

        li.append(titleSpan, catSpan);
        searchList.appendChild(li);
      }
    });

    const archiveCount = document.getElementById('archive-count');
    if (archiveCount) {
      const n = spotlightRows.length;
      archiveCount.textContent = `${String(n).padStart(2, '0')} PINNED`;
    }
  }

  setSavedIds(nextSet) {
    this.savedIds = nextSet instanceof Set ? nextSet : new Set();

    document.querySelectorAll('.card-save-btn[data-note-uuid]').forEach((btn) => {
      const saved = this.savedIds.has(btn.dataset.noteUuid);
      btn.classList.toggle('is-saved', saved);
      btn.setAttribute('aria-pressed', String(saved));
      btn.setAttribute('aria-label', saved ? 'Remove from saved notes' : 'Save note to workspace');
      btn.textContent = saved ? '★' : '☆';
    });

    if (typeof this.updateReaderSaveBtn === 'function') {
      this.updateReaderSaveBtn();
    }
  }

  /* ------------------------------------------------------------------------
     8. MOBILE DRAWER
     ------------------------------------------------------------------------ */
  setupMobileMenu() {
    const btn = this.nav ? this.nav.querySelector('.nav-hamburger-btn') : null;
    const sheet = document.getElementById('mobile-glass-sheet');
    if (!btn || !sheet) return;

    btn.addEventListener('click', () => {
      const open = sheet.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(open));
    });

    document.addEventListener('click', (e) => {
      if (!sheet.contains(e.target) && !btn.contains(e.target) && sheet.classList.contains('is-open')) {
        sheet.classList.remove('is-open');
        btn.setAttribute('aria-expanded', 'false');
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.spacApp = new SpliceStudioApp();
});
