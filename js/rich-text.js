/**
 * SPLICE ACADEMY (SPAC) — SAFE RICH-TEXT FORMATTER & DOM RENDERER
 *
 * Supports:
 * - **bold**, *italic*, __underline__, `inline code`, [label](https://url)
 * - Bullet lists (- item / * item)
 * - Numbered lists (1. item)
 * - Multiple paragraphs
 *
 * Security: builds strictly via DOM APIs (createElement / createTextNode),
 * never injecting raw HTML strings.
 */

function isSafeHref(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

/**
 * Parses inline formatting (**bold**, __underline__, *italic*, `code`, [text](url))
 * into a DocumentFragment of safe DOM nodes.
 */
function renderInlineTokens(text) {
  const frag = document.createDocumentFragment();
  const str = String(text || '');
  const tokenRe =
    /(\*\*[^*\n]+?\*\*|__[^_\n]+?__|`[^`\n]+?`|\*[^*\n]+?\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;

  let lastIdx = 0;
  let match;

  while ((match = tokenRe.exec(str)) !== null) {
    if (match.index > lastIdx) {
      frag.appendChild(document.createTextNode(str.slice(lastIdx, match.index)));
    }

    const tok = match[0];
    if (tok.startsWith('**') && tok.endsWith('**')) {
      const strong = document.createElement('strong');
      strong.textContent = tok.slice(2, -2);
      frag.appendChild(strong);
    } else if (tok.startsWith('__') && tok.endsWith('__')) {
      const u = document.createElement('u');
      u.textContent = tok.slice(2, -2);
      frag.appendChild(u);
    } else if (tok.startsWith('`') && tok.endsWith('`')) {
      const code = document.createElement('code');
      code.className = 'rt-inline-code';
      code.textContent = tok.slice(1, -1);
      frag.appendChild(code);
    } else if (tok.startsWith('*') && tok.endsWith('*')) {
      const em = document.createElement('em');
      em.textContent = tok.slice(1, -1);
      frag.appendChild(em);
    } else if (tok.startsWith('[')) {
      const m = tok.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (m && isSafeHref(m[2])) {
        const a = document.createElement('a');
        a.className = 'rt-link';
        a.href = m[2].trim();
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = m[1];
        frag.appendChild(a);
      } else {
        frag.appendChild(document.createTextNode(tok));
      }
    }

    lastIdx = tokenRe.lastIndex;
  }

  if (lastIdx < str.length) {
    frag.appendChild(document.createTextNode(str.slice(lastIdx)));
  }

  return frag;
}

/**
 * Renders multi-line rich text (paragraphs + bullet & numbered lists + inline formatting)
 * safely into a wrapper element.
 */
export function renderRichTextInto(container, rawText) {
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!text) return;

  const lines = text.split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Skip blank separator lines
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Bullet list (- item or • item)
    if (/^\s*[-•*]\s+/.test(line)) {
      const ul = document.createElement('ul');
      ul.className = 'rt-list rt-list--ul';
      while (i < lines.length && /^\s*[-•*]\s+/.test(lines[i])) {
        const li = document.createElement('li');
        li.appendChild(renderInlineTokens(lines[i].replace(/^\s*[-•*]\s+/, '')));
        ul.appendChild(li);
        i += 1;
      }
      container.appendChild(ul);
      continue;
    }

    // Numbered list (1. item)
    if (/^\s*\d+\.\s+/.test(line)) {
      const ol = document.createElement('ol');
      ol.className = 'rt-list rt-list--ol';
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const li = document.createElement('li');
        li.appendChild(renderInlineTokens(lines[i].replace(/^\s*\d+\.\s+/, '')));
        ol.appendChild(li);
        i += 1;
      }
      container.appendChild(ol);
      continue;
    }

    // Regular paragraph (combine consecutive non-empty, non-list lines with <br>)
    const p = document.createElement('p');
    p.className = 'rt-para';
    let first = true;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*[-•*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      if (!first) p.appendChild(document.createElement('br'));
      p.appendChild(renderInlineTokens(lines[i]));
      first = false;
      i += 1;
    }
    container.appendChild(p);
  }
}

/**
 * Applies a formatting command directly to a <textarea> and triggers its 'input' event.
 */
export function applyTextareaFormat(textarea, action) {
  if (!textarea) return;
  const val = textarea.value;
  const start = textarea.selectionStart ?? val.length;
  const end = textarea.selectionEnd ?? val.length;
  const selected = val.slice(start, end);

  const setResult = (nextVal, selStart, selEnd) => {
    textarea.value = nextVal;
    textarea.focus();
    textarea.setSelectionRange(selStart, selEnd);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  };

  if (action === 'bold' || action === 'italic' || action === 'underline' || action === 'code') {
    const tokens = {
      bold: ['**', '**', 'bold text'],
      italic: ['*', '*', 'italic text'],
      underline: ['__', '__', 'underlined text'],
      code: ['`', '`', 'code']
    };
    const [pre, post, fallback] = tokens[action];
    const inner = selected || fallback;
    // Toggle off if already wrapped
    if (selected && selected.startsWith(pre) && selected.endsWith(post) && selected.length > pre.length + post.length) {
      const unwrapped = selected.slice(pre.length, -post.length);
      setResult(val.slice(0, start) + unwrapped + val.slice(end), start, start + unwrapped.length);
      return;
    }
    const inserted = `${pre}${inner}${post}`;
    setResult(
      val.slice(0, start) + inserted + val.slice(end),
      start + pre.length,
      start + pre.length + inner.length
    );
    return;
  }

  if (action === 'bullet' || action === 'numbered') {
    // Expand selection to full lines
    const lineStart = val.lastIndexOf('\n', start - 1) + 1;
    const nextNl = val.indexOf('\n', end);
    const lineEnd = nextNl === -1 ? val.length : nextNl;
    const blockText = val.slice(lineStart, lineEnd);

    if (!blockText.trim()) {
      const prefix = action === 'bullet' ? '- ' : '1. ';
      const placeholder = 'List item';
      const inserted = prefix + placeholder;
      setResult(
        val.slice(0, lineStart) + inserted + val.slice(lineEnd),
        lineStart + prefix.length,
        lineStart + inserted.length
      );
      return;
    }

    const lines = blockText.split('\n');
    const allPrefixed =
      action === 'bullet'
        ? lines.every((l) => !l.trim() || /^\s*[-•*]\s+/.test(l))
        : lines.every((l) => !l.trim() || /^\s*\d+\.\s+/.test(l));

    let num = 1;
    const transformed = lines
      .map((l) => {
        if (!l.trim()) return l;
        const stripped = l.replace(/^\s*(?:[-•*]|\d+\.)\s+/, '');
        if (allPrefixed) return stripped;
        if (action === 'bullet') return `- ${stripped}`;
        return `${num++}. ${stripped}`;
      })
      .join('\n');

    setResult(
      val.slice(0, lineStart) + transformed + val.slice(lineEnd),
      lineStart,
      lineStart + transformed.length
    );
    return;
  }

  if (action === 'link') {
    const label = selected || 'link text';
    const urlPart = 'https://';
    const inserted = `[${label}](${urlPart})`;
    const urlStart = start + label.length + 3;
    setResult(
      val.slice(0, start) + inserted + val.slice(end),
      urlStart,
      urlStart + urlPart.length
    );
  }
}

/**
 * Builds a compact tactile formatting toolbar bound to a specific <textarea>.
 */
export function createRichTextToolbar(textarea) {
  const bar = document.createElement('div');
  bar.className = 'rt-toolbar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Text formatting');

  const buttons = [
    { action: 'bold', label: 'B', title: 'Bold (Cmd/Ctrl + B)', cls: 'rt-btn--bold' },
    { action: 'italic', label: 'I', title: 'Italic (Cmd/Ctrl + I)', cls: 'rt-btn--italic' },
    { action: 'underline', label: 'U', title: 'Underline', cls: 'rt-btn--underline' },
    { action: 'code', label: '</>', title: 'Inline code', cls: 'rt-btn--mono' },
    { action: 'bullet', label: '• List', title: 'Bullet list', cls: '' },
    { action: 'numbered', label: '1. List', title: 'Numbered list', cls: '' },
    { action: 'link', label: 'Link', title: 'Insert link', cls: '' }
  ];

  buttons.forEach(({ action, label, title, cls }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `rt-btn${cls ? ` ${cls}` : ''}`;
    btn.textContent = label;
    btn.title = title;
    btn.addEventListener('mousedown', (e) => {
      // Prevent textarea losing selection before click fires
      e.preventDefault();
    });
    btn.addEventListener('click', () => applyTextareaFormat(textarea, action));
    bar.appendChild(btn);
  });

  // Keyboard shortcuts inside the textarea (Cmd/Ctrl + B / I)
  textarea.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') {
        e.preventDefault();
        applyTextareaFormat(textarea, 'bold');
      } else if (k === 'i') {
        e.preventDefault();
        applyTextareaFormat(textarea, 'italic');
      }
    }
  });

  return bar;
}
