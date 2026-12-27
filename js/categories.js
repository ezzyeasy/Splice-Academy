/**
 * SPLICE ACADEMY (SPAC) — 9 DISCIPLINE CATEGORIES REGISTRY
 * Central source of truth for category pages, navigation, Studio CMS, and fallback notes.
 */

export const CATEGORIES = [
  {
    slug: 'craft-theory',
    num: '01',
    name: 'Craft & Theory',
    short: 'Craft & Theory',
    accent: '#EE5B5E',
    tapeClass: 'tape-strip--salmon',
    description: 'Visual storytelling, pacing theory, eye-trace continuity, and the fundamentals behind memorable frames.'
  },
  {
    slug: 'cinematography',
    num: '02',
    name: 'Cinematography',
    short: 'Cinematography',
    accent: '#E07A5F',
    tapeClass: 'tape-strip--salmon',
    description: 'Camera log exposure, lighting ratios, lens choices, movement blocking, and on-set monitoring.'
  },
  {
    slug: 'post-editing',
    num: '03',
    name: 'Post & Editing',
    short: 'Post & Editing',
    accent: '#EE5B5E',
    tapeClass: 'tape-strip--salmon',
    description: 'Timeline assembly, match cutting, DaVinci Resolve ACES color management, and web-ready video delivery.'
  },
  {
    slug: 'motion-vfx',
    num: '04',
    name: 'Motion & VFX',
    short: 'Motion & VFX',
    accent: '#AE347B',
    tapeClass: 'tape-strip--berry',
    description: 'Keyframe easing curves, kinetic typography, compositing tricks, and tactile 2D/3D motion craft.'
  },
  {
    slug: 'brand-graphic',
    num: '05',
    name: 'Brand Graphic',
    short: 'Brand Graphic',
    accent: '#C45BA0',
    tapeClass: 'tape-strip--berry',
    description: 'Visual identities, editorial grids, typography hierarchies, sticker-book systems, and print/digital art direction.'
  },
  {
    slug: 'creative-code',
    num: '06',
    name: 'Creative Code',
    short: 'Creative Code',
    accent: '#AE347B',
    tapeClass: 'tape-strip--berry',
    description: 'Interactive web architecture, scroll choreography, Web Audio sync, Shiki snippets, and tactile UI physics.'
  },
  {
    slug: 'marketing-strategic',
    num: '07',
    name: 'Marketing & Strategic',
    short: 'Marketing',
    accent: '#8B57C8',
    tapeClass: 'tape-strip--violet',
    description: 'Creative positioning, launch hooks, audience storytelling, content distribution, and studio growth systems.'
  },
  {
    slug: 'live-production',
    num: '08',
    name: 'Live Production',
    short: 'Live Production',
    accent: '#B4BEC8',
    tapeClass: 'tape-strip--gray',
    description: 'Multi-mic audio sync, phase alignment, live switching, wireless RF setups, and field recording protocols.'
  },
  {
    slug: 'practice-legal',
    num: '09',
    name: 'Practice & Legal',
    short: 'Practice & Legal',
    accent: '#7D54B5',
    tapeClass: 'tape-strip--violet',
    description: 'Studio workflows, zero-egress cloud pipelines, client scoping, MIT code licensing, and media rights.'
  }
];

export const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.slug, c]));

/**
 * Maps legacy 4-pillar slugs gracefully onto the new 9-category taxonomy.
 */
export function normalizeCategorySlug(raw) {
  if (!raw) return 'post-editing';
  if (CATEGORY_MAP[raw]) return raw;
  const legacyMap = {
    video: 'post-editing',
    coding: 'creative-code',
    audio: 'live-production',
    workflow: 'practice-legal'
  };
  return legacyMap[raw] || 'craft-theory';
}

export function getCategoryMeta(slug) {
  return CATEGORY_MAP[normalizeCategorySlug(slug)] || CATEGORIES[0];
}

/**
 * Built-in starter notes so every category page has authentic content even before SQL seeding.
 */
export const FALLBACK_NOTES = [
  {
    id: 'local-craft-01',
    code: 'SPAC-015',
    slug: 'rhythm-contrast-visual-storytelling',
    title: 'Rhythm, Contrast & Eye-Trace in Screen Storytelling',
    pillar: 'craft-theory',
    summary: 'How tension, negative space, and visual rhythm hold attention before a single effect is added.',
    read_time_minutes: 9,
    card_style: 'paper',
    is_featured: true,
    published_at: '2026-09-10T00:00:00Z',
    blocks: [
      { type: 'heading', timecode: '01', text: 'Eye-Trace Continuity' },
      { type: 'text', text: 'Before cutting from shot A to shot B, track where the viewer\'s eyes rest in the last six frames. Place your next focal anchor in that exact region so the cut feels effortless.' },
      { type: 'callout', text: 'Stillness creates momentum—hold one beat longer before a kinetic move so the shift actually lands.' }
    ]
  },
  {
    id: 'local-cine-01',
    code: 'SPAC-016',
    slug: 'exposure-slog3-false-color-guide',
    title: 'Exposing 10-Bit Log Footage with False Color & Waveforms',
    pillar: 'cinematography',
    summary: 'Practical exposure targets for skin tones, highlight roll-off, and clean shadows on mirrorless cinema bodies.',
    read_time_minutes: 11,
    card_style: 'dark',
    is_featured: true,
    published_at: '2026-09-08T00:00:00Z',
    blocks: [
      { type: 'heading', timecode: '00:00', text: 'Protect Highlights, Feed Shadows' },
      { type: 'text', text: 'In S-Log3, middle grey sits around 41 IRE. Exposing skin tones roughly +1 stop over nominal keeps the shadow floor clean when pulled down in DaVinci Resolve.' },
      { type: 'code', lang: 'spec · exposure targets', code: 'Middle Grey (18%) : 41 IRE\nSkin Tones        : 52 - 58 IRE\nHighlight Clip    : 94 IRE' }
    ]
  },
  {
    id: 'local-post-01',
    code: 'SPAC-014',
    slug: 'camera-log-to-web-ready-video',
    title: 'From Camera Log to Web-Ready Video Component',
    pillar: 'post-editing',
    summary: 'DaVinci Resolve ACES color transforms, clean AV1 & H.264 ladders, and zero-shift HTML5 playback.',
    read_time_minutes: 12,
    card_style: 'paper',
    is_featured: true,
    published_at: '2026-09-05T00:00:00Z',
    blocks: [
      { type: 'heading', timecode: '00:00', text: 'Project Color Management in ACEScct' },
      { type: 'text', text: 'Set Color Science to ACEScct on ingest and tag every camera original cleanly before touching primaries.' },
      { type: 'code', lang: 'bash · ffmpeg web ladder', code: 'ffmpeg -i master_prores.mov \\\n  -c:v libsvtav1 -crf 30 -preset 6 -pix_fmt yuv420p10le \\\n  -movflags +faststart -an \\\n  splice_hero_av1.mp4' }
    ]
  },
  {
    id: 'local-post-02',
    code: 'SPAC-009',
    slug: 'visual-cadence-match-cutting',
    title: 'Visual Cadence, Eye-Trace, and Match Cutting Mechanics',
    pillar: 'post-editing',
    summary: 'Why a great jump cut and a great UI spring feel identical—and how to design motion people feel.',
    read_time_minutes: 14,
    card_style: 'dark',
    is_featured: false,
    published_at: '2026-08-15T00:00:00Z',
    blocks: [
      { type: 'heading', timecode: '00:00', text: 'Cut 2 Frames Early on Motion' },
      { type: 'text', text: 'Your eye finishes a physical trajectory faster than your brain registers a splice. Trimming two frames off the tail of a movement keeps editorial pacing electric.' }
    ]
  },
  {
    id: 'local-motion-01',
    code: 'SPAC-017',
    slug: 'spring-curves-after-effects-graph-editor',
    title: 'Natural Spring Overshoot in After Effects Graph Editor',
    pillar: 'motion-vfx',
    summary: 'Ditch linear keyframes: sculpt physical inertia and clean follow-through in the Speed Graph.',
    read_time_minutes: 8,
    card_style: 'berry',
    is_featured: true,
    published_at: '2026-09-04T00:00:00Z',
    blocks: [
      { type: 'heading', timecode: '01', text: 'Asymmetric Velocity Curves' },
      { type: 'text', text: 'Launch fast out of the first keyframe and spend 70% of the duration gently settling into place.' },
      { type: 'code', lang: 'js · ae overshoot expression', code: 'amp = 0.04; freq = 2.4; decay = 5.5;\nn = nearestKey(time).index;\nif (key(n).time > time) n--;\nt = time - key(n).time;\nvalue + velocityAtTime(key(n).time - 0.001) * amp * Math.sin(freq * t * 2 * Math.PI) / Math.exp(decay * t);' }
    ]
  },
  {
    id: 'local-brand-01',
    code: 'SPAC-018',
    slug: 'swiss-grid-systems-editorial-identity',
    title: 'Building Tactile Brand Systems from a 4-Color Hierarchy',
    pillar: 'brand-graphic',
    summary: 'How disciplined color ratios, tight display tracking, and hairline grids give studio brands unmistakable character.',
    read_time_minutes: 7,
    card_style: 'paper',
    is_featured: true,
    published_at: '2026-09-03T00:00:00Z',
    blocks: [
      { type: 'heading', timecode: '01', text: 'The 40 / 30 / 20 / 10 Ratio' },
      { type: 'text', text: 'Let one neutral surface hold the room while brand accents take distinct functional jobs instead of competing everywhere.' },
      { type: 'callout', text: 'Always check your logo in flat monochrome first—if the silhouette works without color, the full-color lockup will shine.' }
    ]
  },
  {
    id: 'local-code-01',
    code: 'SPAC-013',
    slug: 'matching-audio-cuts-scroll-timelines',
    title: 'Matching Audio Cuts with Interactive Scroll Timelines',
    pillar: 'creative-code',
    summary: 'Borrow edit-bay timing: sync beat markers from your NLE straight to GSAP ScrollTrigger pins at 60fps.',
    read_time_minutes: 8,
    card_style: 'dark',
    is_featured: true,
    published_at: '2026-09-01T00:00:00Z',
    blocks: [
      { type: 'heading', timecode: '00:00', text: 'Normalize Beat Markers to 0..1' },
      { type: 'code', lang: 'js · frame-locked cue map', code: 'const cues = [0.0, 0.24, 0.52, 0.78];\nfunction activeCue(progress) {\n  return cues.reduce((idx, stop, i) => (progress >= stop ? i : idx), 0);\n}' }
    ]
  },
  {
    id: 'local-code-02',
    code: 'SPAC-010',
    slug: 'zero-js-syntax-highlighting-shiki',
    title: 'Zero-JS Syntax Highlighting with Shiki & Portable Text',
    pillar: 'creative-code',
    summary: 'Render crisp TextMate-accurate code snippets on the server with tactile one-click copy controls.',
    read_time_minutes: 9,
    card_style: 'berry',
    is_featured: false,
    published_at: '2026-08-19T00:00:00Z',
    blocks: [
      { type: 'text', text: 'Pre-render syntax tokens on the server so code panels arrive crisp with zero client hydration overhead.' },
      { type: 'code', lang: 'ts · shiki helper', code: 'import { codeToHtml } from \'shiki\';\nexport const highlight = (code: string, lang = \'ts\') => codeToHtml(code, { lang, theme: \'vesper\' });' }
    ]
  },
  {
    id: 'local-mkt-01',
    code: 'SPAC-019',
    slug: 'creative-brief-positioning-hooks',
    title: 'Structuring Creative Hooks for Short-Form & Launch Reels',
    pillar: 'marketing-strategic',
    summary: 'A repeatable 3-beat framing structure for the first 4 seconds of any product launch film or creator breakdown.',
    read_time_minutes: 6,
    card_style: 'dark',
    is_featured: true,
    published_at: '2026-08-30T00:00:00Z',
    blocks: [
      { type: 'heading', timecode: '00:00', text: 'Lead with the Finished Frame' },
      { type: 'text', text: 'Open on the real payoff—the graded shot, live UI motion, or sonic hit—then pull back to show the craft that made it happen.' }
    ]
  },
  {
    id: 'local-live-01',
    code: 'SPAC-012',
    slug: 'dialogue-normalization-phase-alignment',
    title: 'Dialogue Normalization & Multi-Mic Phase Alignment',
    pillar: 'live-production',
    summary: 'Stop hollow boom-plus-lav recordings in 3 minutes flat and hit clean -14 LUFS web loudness.',
    read_time_minutes: 15,
    card_style: 'dark',
    is_featured: true,
    published_at: '2026-08-28T00:00:00Z',
    blocks: [
      { type: 'heading', timecode: '00:00', text: 'Align Before You EQ' },
      { type: 'text', text: 'Zoom into a crisp plosive consonant and nudge the lavalier track by 1–4ms until the positive waveform peaks stack cleanly.' },
      { type: 'code', lang: 'spec · loudness targets', code: 'Target Integrated : -14.0 LUFS\nTrue Peak Ceiling :  -1.0 dBTP\nHigh-Pass Roll-off:  80 Hz @ 12 dB/oct' }
    ]
  },
  {
    id: 'local-legal-01',
    code: 'SPAC-020',
    slug: 'freelance-licensing-mit-editorial-rights',
    title: 'Dual Licensing: MIT Code Snippets vs. Proprietary Media',
    pillar: 'practice-legal',
    summary: 'How creative studios share open-source frontend code while protecting original film captures, LUTs, and brand art.',
    read_time_minutes: 8,
    card_style: 'paper',
    is_featured: true,
    published_at: '2026-08-25T00:00:00Z',
    blocks: [
      { type: 'heading', timecode: '01', text: 'Separate Code from Editorial Media' },
      { type: 'text', text: 'Release reusable scripts and UI components under MIT so learners can ship freely, while reserving copyright on written essays, original footage, and studio diagrams.' },
      { type: 'callout', text: 'Keep signed talent releases, music cue sheets, and raw project archives organized alongside every client deliverable.' }
    ]
  },
  {
    id: 'local-legal-02',
    code: 'SPAC-011',
    slug: 'zero-egress-media-pipelines-r2',
    title: 'Zero-Egress Media Pipelines with Sanity & Cloudflare R2',
    pillar: 'practice-legal',
    summary: 'Serve heavy studio video clips for pennies with R2 buckets, automated schema checks, and edge caching.',
    read_time_minutes: 6,
    card_style: 'dark',
    is_featured: false,
    published_at: '2026-08-22T00:00:00Z',
    blocks: [
      { type: 'text', text: 'Pair Cloudflare R2 zero-egress storage with edge-cached static pages to keep high-bitrate creator showcases fast and sustainable.' }
    ]
  }
];
