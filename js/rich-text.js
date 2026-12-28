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

function getIndentLevel(line) {
  const m = line.match(/^([ \t]*)/);
  if (!m) return 0;
  // Treat each tab as 2 spaces, every 2 spaces = 1 level
  const spaces = m[1].replace(/\t/g, '  ').length;
  return Math.floor(spaces / 2);
}

/**
 * Builds a properly nested <ul> / <ol> DOM tree from consecutive indented list lines.
 */
function buildNestedList(lines, startIndex) {
  const listStack = []; // [{ el, level, kind }]
  let rootList = null;
  let i = startIndex;

  while (i < lines.length) {
    const line = lines[i];
    const isUl = /^\s*[-•*◦▪]\s+/.test(line);
    const isOl = /^\s*\d+\.\s+/.test(line);
    if (!isUl && !isOl) break;

    const kind = isUl ? 'ul' : 'ol';
    const rawLevel = getIndentLevel(line);
    const content = isUl
      ? line.replace(/^\s*[-•*◦▪]\s+/, '')
      : line.replace(/^\s*\d+\.\s+/, '');

    // Pop levels deeper than current line (or mismatched list type at same level)
    while (
      listStack.length > 1 &&
      (listStack[listStack.length - 1].level > rawLevel ||
        (listStack[listStack.length - 1].level === rawLevel &&
          listStack[listStack.length - 1].kind !== kind))
    ) {
      listStack.pop();
    }

    if (listStack.length === 0) {
      const listEl = document.createElement(kind);
      listEl.className = `rt-list rt-list--${kind}`;
      rootList = listEl;
      listStack.push({ el: listEl, level: rawLevel, kind });
    } else {
      const top = listStack[listStack.length - 1];
      if (rawLevel > top.level) {
        // Nest inside the last <li> of the parent list
        const lastLi = top.el.lastElementChild;
        const nestedEl = document.createElement(kind);
        nestedEl.className = `rt-list rt-list--${kind} rt-list--nested`;
        if (lastLi) {
          lastLi.appendChild(nestedEl);
        } else {
          top.el.appendChild(nestedEl);
        }
        listStack.push({ el: nestedEl, level: rawLevel, kind });
      } else if (rawLevel === top.level && top.kind !== kind) {
        // Switching between ul/ol at root level ends this list block
        break;
      }
    }

    const li = document.createElement('li');
    li.appendChild(renderInlineTokens(content));
    listStack[listStack.length - 1].el.appendChild(li);
    i += 1;
  }

  return { el: rootList, nextIndex: i };
}

function isTableSeparator(line) {
  if (!line || !line.includes('|')) return false;
  const cells = line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|');
  return cells.length >= 2 && cells.every((c) => /^\s*:?-{2,}:?\s*$/.test(c));
}

function splitTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function buildTableElement(lines, startIndex) {
  const headers = splitTableRow(lines[startIndex]);
  const sepCells = splitTableRow(lines[startIndex + 1]);
  const aligns = sepCells.map((c) => {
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
  const headTr = document.createElement('tr');
  headers.forEach((cell, idx) => {
    const th = document.createElement('th');
    if (aligns[idx] && aligns[idx] !== 'left') th.className = `rt-align-${aligns[idx]}`;
    th.appendChild(renderInlineTokens(cell));
    headTr.appendChild(th);
  });
  thead.appendChild(headTr);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  let i = startIndex + 2;
  while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
    const rowCells = splitTableRow(lines[i]);
    const tr = document.createElement('tr');
    const colCount = Math.max(headers.length, rowCells.length);
    for (let c = 0; c < colCount; c += 1) {
      const td = document.createElement('td');
      if (aligns[c] && aligns[c] !== 'left') td.className = `rt-align-${aligns[c]}`;
      td.appendChild(renderInlineTokens(rowCells[c] || ''));
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
    i += 1;
  }

  table.appendChild(tbody);
  wrap.appendChild(table);
  return { el: wrap, nextIndex: i };
}

/**
 * Renders multi-line rich text (paragraphs + nested lists + pipe tables + inline formatting)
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

    // Markdown pipe table (header row + separator row)
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const { el, nextIndex } = buildTableElement(lines, i);
      container.appendChild(el);
      i = nextIndex;
      continue;
    }

    // Bullet or numbered list (supports Tab-indented sub-bullets & nested sub-lists)
    if (/^\s*[-•*◦▪]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const { el, nextIndex } = buildNestedList(lines, i);
      if (el) container.appendChild(el);
      i = nextIndex;
      continue;
    }

    // Regular paragraph (combine consecutive non-empty, non-list/non-table lines with <br>)
    const p = document.createElement('p');
    p.className = 'rt-para';
    let first = true;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*[-•*◦▪]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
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
        ? lines.every((l) => !l.trim() || /^\s*[-•*◦▪]\s+/.test(l))
        : lines.every((l) => !l.trim() || /^\s*\d+\.\s+/.test(l));

    let num = 1;
    const transformed = lines
      .map((l) => {
        if (!l.trim()) return l;
        const stripped = l.replace(/^\s*(?:[-•*◦▪]|\d+\.)\s+/, '');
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

  if (action === 'indent' || action === 'outdent') {
    const lineStart = val.lastIndexOf('\n', start - 1) + 1;
    const nextNl = val.indexOf('\n', end);
    const lineEnd = nextNl === -1 ? val.length : nextNl;
    const blockText = val.slice(lineStart, lineEnd);
    const lines = blockText.split('\n');

    let firstDelta = 0;
    let totalDelta = 0;
    const bulletForLevel = (lvl) => (lvl <= 0 ? '-' : lvl === 1 ? '◦' : '▪');

    const transformed = lines
      .map((line, idx) => {
        let out = line;
        if (action === 'indent') {
          out = `  ${out}`;
        } else if (out.startsWith('  ')) {
          out = out.slice(2);
        } else if (out.startsWith('\t') || out.startsWith(' ')) {
          out = out.slice(1);
        }

        // Update bullet symbol to visually match the new nesting depth (- -> ◦ -> ▪)
        const bm = out.match(/^([ \t]*)([-•*◦▪])(\s+.*)$/);
        if (bm) {
          const lvl = Math.floor(bm[1].replace(/\t/g, '  ').length / 2);
          out = `${bm[1]}${bulletForLevel(lvl)}${bm[3]}`;
        }

        const delta = out.length - line.length;
        if (idx === 0) firstDelta = delta;
        totalDelta += delta;
        return out;
      })
      .join('\n');

    const newStart = Math.max(lineStart, start + firstDelta);
    const newEnd = Math.max(newStart, end + totalDelta);
    setResult(val.slice(0, lineStart) + transformed + val.slice(lineEnd), newStart, newEnd);
    return;
  }

  if (action === 'table') {
    const needsLeadingNl = start > 0 && val[start - 1] !== '\n';
    const prefix = needsLeadingNl ? '\n\n' : '';
    const template =
      '| Column 1 | Column 2 | Column 3 |\n' +
      '| --- | --- | --- |\n' +
      '| Value 1 | Value 2 | Value 3 |\n' +
      '| Value 4 | Value 5 | Value 6 |';
    const suffix = end < val.length && val[end] !== '\n' ? '\n\n' : '\n';
    const inserted = `${prefix}${template}${suffix}`;
    const colStart = start + prefix.length + 2;
    const colEnd = colStart + 'Column 1'.length;
    setResult(val.slice(0, start) + inserted + val.slice(end), colStart, colEnd);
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
    { action: 'indent', label: '⇥', title: 'Indent sub-bullet (Tab)', cls: 'rt-btn--mono' },
    { action: 'outdent', label: '⇤', title: 'Outdent bullet (Shift + Tab)', cls: 'rt-btn--mono' },
    { action: 'table', label: 'Table', title: 'Insert table', cls: '' },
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

  // Keyboard shortcuts inside the textarea:
  // - Cmd/Ctrl + B / I for bold & italic
  // - Tab / Shift + Tab to indent/outdent nested bullet points
  // - Enter to auto-continue bullets & sub-bullets at the same indent level
  textarea.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') {
        e.preventDefault();
        applyTextareaFormat(textarea, 'bold');
        return;
      }
      if (k === 'i') {
        e.preventDefault();
        applyTextareaFormat(textarea, 'italic');
        return;
      }
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      applyTextareaFormat(textarea, e.shiftKey ? 'outdent' : 'indent');
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const val = textarea.value;
      const start = textarea.selectionStart ?? val.length;
      const end = textarea.selectionEnd ?? val.length;
      if (start !== end) return;

      const lineStart = val.lastIndexOf('\n', start - 1) + 1;
      const currentLine = val.slice(lineStart, start);

      // Match bullet or numbered line
      const ulMatch = currentLine.match(/^([ \t]*)([-•*◦▪])\s+(.*)$/);
      const olMatch = currentLine.match(/^([ \t]*)(\d+)\.\s+(.*)$/);

      if (ulMatch || olMatch) {
        e.preventDefault();
        const indent = (ulMatch || olMatch)[1];
        const bodyText = (ulMatch || olMatch)[3];

        // Pressing Enter on an empty bullet exits/outdents cleanly
        if (!bodyText.trim()) {
          if (indent.length >= 2) {
            applyTextareaFormat(textarea, 'outdent');
          } else {
            const nextVal = val.slice(0, lineStart) + val.slice(start);
            textarea.value = nextVal;
            textarea.setSelectionRange(lineStart, lineStart);
            textarea.dispatchEvent(new Event('input', { bubbles: true }));
          }
          return;
        }

        const nextPrefix = ulMatch
          ? `\n${indent}${ulMatch[2]} `
          : `\n${indent}${parseInt(olMatch[2], 10) + 1}. `;
        const nextVal = val.slice(0, start) + nextPrefix + val.slice(end);
        const caret = start + nextPrefix.length;
        textarea.value = nextVal;
        textarea.setSelectionRange(caret, caret);
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  });

  return bar;
}
