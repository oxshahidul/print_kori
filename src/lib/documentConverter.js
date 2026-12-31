import { describePdfError, getPdfPageCount, validateImageBlob } from './pdf';
import { MAX_FILE_SIZE, makeId } from './print';

/**
 * Universal document intake.
 *
 * Any file dropped in the library is inspected and turned into something the
 * rest of the app can preview, print and edit:
 *   - PDFs and images stay native (extra image formats are normalised to PNG)
 *   - Word, Excel, PowerPoint, OpenDocument, RTF, HTML, Markdown, CSV and plain
 *     text/code files are converted into a real multi-page A4 PDF using the
 *     browser's own text rendering (so Bangla and other scripts print properly)
 *   - text-based formats also keep their editable HTML for the document editor
 *
 * Originals are never overwritten. Conversions run entirely in this browser.
 */

export const DOCUMENT_ACCEPT =
  '.pdf,.doc,.docx,.xls,.xlsx,.xlsm,.xlsb,.ods,.ppt,.pptx,.odp,.odt,.rtf,.txt,.md,.markdown,.csv,.tsv,.html,.htm,.json,.xml,.yaml,.yml,.log,.ini,.cfg,.conf,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.cs,.php,.sql,.sh,.bat,.ps1,.svg,.webp,.gif,.bmp,.avif,.ico,image/*,application/pdf,text/*,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/rtf';

export const DOCUMENT_FORMAT_SHORT = 'PDF, Word, Excel, PPT, images, text & more';
export const DOCUMENT_FORMAT_DETAILS =
  'PDF, Word, Excel, PowerPoint, OpenDocument, RTF, HTML, Markdown, CSV, text, code and images · up to 50 MB each';

const IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'jfif',
  'png',
  'webp',
  'gif',
  'bmp',
  'svg',
  'avif',
  'ico',
]);

const SPREADSHEET_EXTENSIONS = new Set(['xlsx', 'xls', 'xlsm', 'xlsb', 'ods', 'csv', 'tsv']);
const MARKDOWN_EXTENSIONS = new Set(['md', 'markdown', 'mdown', 'mkd']);
const HTML_EXTENSIONS = new Set(['html', 'htm', 'xhtml']);
const CODE_EXTENSIONS = new Set([
  'json',
  'xml',
  'yaml',
  'yml',
  'toml',
  'ini',
  'cfg',
  'conf',
  'log',
  'css',
  'scss',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'py',
  'java',
  'c',
  'h',
  'cpp',
  'hpp',
  'cs',
  'php',
  'rb',
  'go',
  'rs',
  'sql',
  'sh',
  'bash',
  'bat',
  'cmd',
  'ps1',
  'srt',
  'vtt',
]);

const TEXT_EXTENSIONS = new Set(['txt', 'text']);

const MIME_EXTENSION_MAP = {
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.oasis.opendocument.text': 'odt',
  'application/vnd.oasis.opendocument.spreadsheet': 'ods',
  'application/vnd.oasis.opendocument.presentation': 'odp',
  'application/rtf': 'rtf',
  'text/rtf': 'rtf',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/html': 'html',
  'text/csv': 'csv',
  'text/tab-separated-values': 'tsv',
  'application/json': 'json',
  'application/xml': 'xml',
};

function extensionOf(name) {
  const match = /\.([a-z0-9]+)$/i.exec(String(name || '').trim());
  return match ? match[1].toLowerCase() : '';
}

function stripExtension(name) {
  return String(name || 'Document').replace(/\.[^.]+$/, '') || 'Document';
}

function mimeExtension(file) {
  const mime = String(file?.type || '').toLowerCase().split(';')[0].trim();
  return MIME_EXTENSION_MAP[mime] || '';
}

function detectExtension(file) {
  const fromName = extensionOf(file?.name);
  if (fromName) return fromName;
  return mimeExtension(file);
}

function isImageFile(file, ext) {
  const mime = String(file?.type || '').toLowerCase();
  return IMAGE_EXTENSIONS.has(ext) || mime.startsWith('image/');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripTags(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote|pre)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .trim();
}

function hasRenderableHtml(html) {
  const value = String(html || '');
  if (/<img\b/i.test(value) || /<table\b/i.test(value) || /<hr\b/i.test(value)) return true;
  return Boolean(stripTags(value));
}

// ---------------------------------------------------------------------------
// HTML sanitising + document block extraction
// ---------------------------------------------------------------------------

export function sanitizeHtml(html) {
  if (typeof DOMParser === 'undefined') return String(html || '');
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  const body = doc.body;
  if (!body) return '';
  body
    .querySelectorAll(
      'script,style,noscript,iframe,object,embed,link,meta,base,form,input,button,textarea,select,svg,canvas,audio,video,source,track',
    )
    .forEach((node) => node.remove());
  body.querySelectorAll('*').forEach((element) => {
    Array.from(element.attributes).forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      const value = String(attribute.value || '');
      if (name.startsWith('on')) {
        element.removeAttribute(attribute.name);
        return;
      }
      if (name === 'srcdoc') {
        element.removeAttribute(attribute.name);
        return;
      }
      if (name === 'href') {
        if (/^\s*(javascript|data|vbscript):/i.test(value)) element.removeAttribute(attribute.name);
        return;
      }
      if (name === 'src') {
        if (!/^\s*(data:image\/|blob:)/i.test(value)) element.removeAttribute(attribute.name);
        return;
      }
      if (name === 'style') {
        const safe = value
          .replace(/url\s*\([^)]*\)/gi, 'none')
          .replace(/expression\s*\([^)]*\)/gi, '');
        element.setAttribute('style', safe);
      }
    });
    if (element.tagName?.toLowerCase() === 'a') {
      element.removeAttribute('target');
      element.removeAttribute('rel');
    }
  });
  return body.innerHTML;
}

function sanitizedBody(html) {
  if (typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(sanitizeHtml(html), 'text/html');
  return doc.body;
}

const INLINE_TAGS = new Set([
  'span',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'strike',
  'del',
  'ins',
  'code',
  'a',
  'br',
  'small',
  'sup',
  'sub',
  'mark',
  'font',
  'abbr',
  'cite',
  'time',
]);

function cloneRow(row) {
  return row.cloneNode(true);
}

function makeImageBlock(img, doc) {
  const src = img.getAttribute('src') || '';
  const wrap = doc.createElement('div');
  wrap.className = 'msp-doc-image';
  if (/^data:image\//i.test(src)) {
    const clone = img.cloneNode(false);
    wrap.appendChild(clone);
  } else if (img.getAttribute('alt')) {
    const p = doc.createElement('p');
    p.textContent = img.getAttribute('alt');
    return p;
  } else {
    return null;
  }
  return wrap;
}

function splitLongTextElement(element, out, doc) {
  const text = element.textContent || '';
  const tag = element.tagName.toLowerCase();
  const chunkSize = 1150;
  if (text.length <= chunkSize) {
    out.push(element.cloneNode(true));
    return;
  }
  let remaining = text;
  while (remaining.length > 0) {
    let cut = Math.min(chunkSize, remaining.length);
    if (cut < remaining.length) {
      const slice = remaining.slice(0, cut);
      const lastSpace = Math.max(slice.lastIndexOf(' '), slice.lastIndexOf('\n'));
      if (lastSpace > chunkSize * 0.55) cut = lastSpace + 1;
    }
    const piece = remaining.slice(0, cut).trim();
    remaining = remaining.slice(cut).trimStart();
    if (!piece) continue;
    const clone = doc.createElement(tag === 'p' || tag === 'blockquote' ? tag : 'p');
    clone.textContent = piece;
    out.push(clone);
  }
}

function makeTableChunks(table, orientation, doc) {
  const headerRow = table.tHead?.rows?.[0] || null;
  const bodyRows = [];
  Array.from(table.tBodies || []).forEach((tbody) => {
    Array.from(tbody.rows || []).forEach((row) => bodyRows.push(row));
  });
  const rows =
    bodyRows.length > 0
      ? bodyRows
      : Array.from(table.rows || []).filter((row) => row !== headerRow);
  if (!rows.length) return [];

  const firstRow = rows[0];
  const colCount = Math.max(
    1,
    Array.from(firstRow?.cells || []).length || headerRow?.cells?.length || 1,
  );
  const dense = /\bmsp-table-dense\b/.test(table.className || '') || colCount > 8;
  const chunkSize = (orientation === 'landscape' ? 14 : 18) - (dense ? 3 : 0);
  const chunks = [];

  const build = (slice) => {
    const chunk = doc.createElement('table');
    if (table.className) chunk.className = table.className;
    if (dense && !chunk.classList.contains('msp-table-dense')) {
      chunk.classList.add('msp-table-dense');
    }
    if (headerRow) {
      const thead = doc.createElement('thead');
      thead.appendChild(cloneRow(headerRow));
      chunk.appendChild(thead);
    }
    const tbody = doc.createElement('tbody');
    slice.forEach((row) => tbody.appendChild(cloneRow(row)));
    chunk.appendChild(tbody);
    chunks.push(chunk);
  };

  for (let index = 0; index < rows.length; index += chunkSize) {
    build(rows.slice(index, index + chunkSize));
  }
  return chunks;
}

function makeListChunks(list, orientation, doc) {
  const items = Array.from(list.children || []).filter(
    (child) => child.tagName?.toLowerCase() === 'li',
  );
  if (!items.length) return [list.cloneNode(true)];
  const chunkSize = orientation === 'landscape' ? 14 : 22;
  if (items.length <= chunkSize) return [list.cloneNode(true)];
  const chunks = [];
  for (let index = 0; index < items.length; index += chunkSize) {
    const clone = list.cloneNode(false);
    items.slice(index, index + chunkSize).forEach((item) => clone.appendChild(item.cloneNode(true)));
    chunks.push(clone);
  }
  return chunks;
}

function collectBlocks(node, out, doc, orientation) {
  if (node.nodeType === 3) {
    const text = node.textContent.replace(/\s+/g, ' ').trim();
    if (text) {
      const p = doc.createElement('p');
      p.textContent = text;
      out.push(p);
    }
    return;
  }
  if (node.nodeType !== 1) return;
  const tag = node.tagName.toLowerCase();

  if (
    [
      'script',
      'style',
      'noscript',
      'iframe',
      'object',
      'embed',
      'link',
      'meta',
      'head',
      'title',
      'form',
      'input',
      'button',
      'textarea',
      'select',
      'svg',
      'canvas',
    ].includes(tag)
  ) {
    return;
  }

  if (node.classList?.contains('msp-doc-page-break') || node.dataset?.pageBreak === 'true') {
    const marker = doc.createElement('div');
    marker.dataset.pageBreak = 'true';
    out.push(marker);
    return;
  }

  if (tag === 'br') return;

  if (tag === 'img') {
    const block = makeImageBlock(node, doc);
    if (block) out.push(block);
    return;
  }

  if (tag === 'table') {
    makeTableChunks(node, orientation, doc).forEach((chunk) => out.push(chunk));
    return;
  }

  if (tag === 'pre') {
    const lines = String(node.textContent || '')
      .replace(/\r\n?/g, '\n')
      .split('\n');
    const maxLines = orientation === 'landscape' ? 26 : 38;
    const className = node.className || '';
    for (let index = 0; index < lines.length; index += maxLines) {
      const pre = doc.createElement('pre');
      if (className) pre.className = className;
      pre.textContent = lines.slice(index, index + maxLines).join('\n');
      if (pre.textContent.trim()) out.push(pre);
    }
    return;
  }

  if (tag === 'ul' || tag === 'ol') {
    makeListChunks(node, orientation, doc).forEach((chunk) => out.push(chunk));
    return;
  }

  if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'blockquote', 'hr', 'figure'].includes(tag)) {
    if (tag === 'p') {
      const imgs = Array.from(node.querySelectorAll('img'));
      if (imgs.length === 1 && !node.textContent.trim()) {
        const block = makeImageBlock(imgs[0], doc);
        if (block) out.push(block);
        return;
      }
    }
    if (tag === 'p' || tag === 'blockquote' || /^h[1-6]$/.test(tag)) {
      if ((node.textContent || '').length > 1400) {
        splitLongTextElement(node, out, doc);
        return;
      }
    }
    out.push(node.cloneNode(true));
    return;
  }

  if (
    [
      'div',
      'section',
      'article',
      'main',
      'header',
      'footer',
      'aside',
      'center',
      'address',
      'dl',
      'details',
      'summary',
      'body',
    ].includes(tag) ||
    INLINE_TAGS.has(tag)
  ) {
    if (INLINE_TAGS.has(tag)) {
      if ((node.textContent || '').trim()) {
        const p = doc.createElement('p');
        p.appendChild(node.cloneNode(true));
        out.push(p);
      }
      return;
    }
    const hasBlockChild = Array.from(node.children || []).some(
      (child) => !INLINE_TAGS.has(child.tagName.toLowerCase()),
    );
    const hasDirectText = Array.from(node.childNodes || []).some(
      (child) => child.nodeType === 3 && child.textContent.trim(),
    );
    if (!hasBlockChild && hasDirectText && !node.querySelector('img,table,pre,ul,ol,p,h1,h2,h3,h4,h5,h6,blockquote,div,section')) {
      const text = Array.from(node.childNodes || [])
        .map((child) => (child.nodeType === 3 ? escapeHtml(child.textContent) : child.outerHTML || ''))
        .join('')
        .trim();
      if (text) {
        const p = doc.createElement('p');
        p.innerHTML = text;
        out.push(p);
      }
      return;
    }
    Array.from(node.childNodes || []).forEach((child) =>
      collectBlocks(child, out, doc, orientation),
    );
    return;
  }

  if ((node.textContent || '').trim()) {
    const p = doc.createElement('p');
    p.appendChild(node.cloneNode(true));
    out.push(p);
  }
}

/**
 * Turns an HTML string into a flat list of page-flow blocks. Tables, lists and
 * long text are pre-split into reasonable chunks so pagination stays reliable.
 */
export function htmlToBlocks(html, { orientation = 'portrait' } = {}) {
  const body = sanitizedBody(html);
  if (!body) return [];
  const doc = body.ownerDocument;
  const blocks = [];
  Array.from(body.childNodes).forEach((child) => collectBlocks(child, blocks, doc, orientation));
  return blocks;
}

export function blocksToHtml(blocks) {
  const parts = [];
  blocks.forEach((block, index) => {
    if (block.dataset?.pageBreak === 'true') {
      parts.push('<div class="msp-doc-page-break" data-page-break="true"></div>');
      return;
    }
    const clone = block.cloneNode(true);
    const breakBefore = clone.dataset?.breakBefore === 'true';
    delete clone.dataset?.breakBefore;
    if (clone.getAttribute?.('data-break-before')) clone.removeAttribute('data-break-before');
    if (breakBefore && index > 0) {
      parts.push('<div class="msp-doc-page-break" data-page-break="true"></div>');
    }
    parts.push(clone.outerHTML);
  });
  return parts.join('\n');
}

// ---------------------------------------------------------------------------
// Format -> editable HTML builders
// ---------------------------------------------------------------------------

function textToHtml(text) {
  const normalized = String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .trim();
  if (!normalized) return '';
  const paragraphs = normalized.split(/\n{2,}/);
  return paragraphs
    .map((paragraph) => {
      const lines = paragraph.split('\n');
      return `<p>${lines.map((line) => escapeHtml(line)).join('<br>')}</p>`;
    })
    .join('\n');
}

function codeToHtml(text) {
  const normalized = String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '');
  if (!normalized.trim()) return '';
  return `<pre class="msp-code-block">${escapeHtml(normalized)}</pre>`;
}

function inlineMarkdown(text) {
  let value = escapeHtml(text);
  value = value.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  value = value.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '$1');
  value = value.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1');
  value = value.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  value = value.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  value = value.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  value = value.replace(/(^|[^_])_([^_\n]+)_/g, '$1<em>$2</em>');
  value = value.replace(/~~([^~\n]+)~~/g, '<s>$1</s>');
  return value;
}

export function markdownToHtml(markdown) {
  const lines = String(markdown || '')
    .replace(/\r\n?/g, '\n')
    .split('\n');
  const out = [];
  let paragraph = [];
  let listType = null;
  let listItems = [];
  let inCode = false;
  let codeLines = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    out.push(`<p>${paragraph.map((line) => inlineMarkdown(line)).join('<br>')}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (!listType || !listItems.length) {
      listType = null;
      listItems = [];
      return;
    }
    out.push(
      `<${listType}>${listItems
        .map((item) => `<li>${inlineMarkdown(item)}</li>`)
        .join('')}</${listType}>`,
    );
    listType = null;
    listItems = [];
  };

  lines.forEach((rawLine) => {
    const line = rawLine.replace(/\t/g, '    ');
    if (/^\s*```/.test(line)) {
      if (inCode) {
        out.push(`<pre class="msp-code-block">${escapeHtml(codeLines.join('\n'))}</pre>`);
        codeLines = [];
        inCode = false;
      } else {
        flushParagraph();
        flushList();
        inCode = true;
      }
      return;
    }
    if (inCode) {
      codeLines.push(rawLine);
      return;
    }
    if (!line.trim()) {
      flushParagraph();
      flushList();
      return;
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      const level = Math.min(4, heading[1].length);
      out.push(`<h${level}>${inlineMarkdown(heading[2].trim())}</h${level}>`);
      return;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flushParagraph();
      flushList();
      out.push('<hr>');
      return;
    }
    const quote = /^\s*>\s?(.*)$/.exec(line);
    if (quote) {
      flushParagraph();
      flushList();
      out.push(`<blockquote>${inlineMarkdown(quote[1])}</blockquote>`);
      return;
    }
    const unordered = /^\s*[-*+]\s+(.+)$/.exec(line);
    const ordered = /^\s*\d+[.)]\s+(.+)$/.exec(line);
    if (unordered || ordered) {
      flushParagraph();
      const nextType = unordered ? 'ul' : 'ol';
      if (listType && listType !== nextType) flushList();
      listType = nextType;
      listItems.push((unordered || ordered)[1].trim());
      return;
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      // Simple markdown table row: keep it readable rather than dropping pipes.
      flushParagraph();
      flushList();
      const cells = line
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((cell) => cell.trim());
      if (cells.every((cell) => /^:?-{2,}:?$/.test(cell))) return;
      paragraph.push(cells.join('   ·   '));
      return;
    }
    paragraph.push(line.trim());
  });
  if (inCode) out.push(`<pre class="msp-code-block">${escapeHtml(codeLines.join('\n'))}</pre>`);
  flushParagraph();
  flushList();
  return out.join('\n');
}

function decodeTextBuffer(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  }
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function looksLikeBinaryText(text) {
  const sample = String(text || '').slice(0, 4000);
  if (!sample) return false;
  let bad = 0;
  for (let index = 0; index < sample.length; index += 1) {
    const code = sample.charCodeAt(index);
    if (code === 65533 || (code < 9 && code !== 0) || (code > 13 && code < 32)) bad += 1;
  }
  return bad / sample.length > 0.03;
}

async function readTextFile(file) {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let nullCount = 0;
  const sampleLength = Math.min(bytes.length, 6000);
  for (let index = 0; index < sampleLength; index += 1) {
    if (bytes[index] === 0) nullCount += 1;
  }
  const hasUtf16Bom =
    bytes.length >= 2 &&
    ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff));
  if (!hasUtf16Bom && nullCount > sampleLength * 0.02) {
    throw new Error('This file looks like binary data and could not be read as text.');
  }
  const text = decodeTextBuffer(buffer);
  if (looksLikeBinaryText(text)) {
    throw new Error('This file could not be decoded as readable text.');
  }
  return text;
}

function rtfToText(rtf) {
  let text = String(rtf || '');
  // Drop font/colour/stylesheet groups that only contain control data.
  text = text.replace(/\{\\\*[^{}]*\}/g, '');
  text = text.replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|pict|object)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '');
  text = text.replace(/\\par[d]?\b/g, '\n');
  text = text.replace(/\\line\b/g, '\n');
  text = text.replace(/\\tab\b/g, '\t');
  // Decode contiguous \'hh byte runs as UTF-8 when possible (handles many
  // Bangla/Unicode RTF writers); otherwise fall back to Windows-1252.
  text = text.replace(/(?:\\'[0-9a-fA-F]{2})+/g, (run) => {
    const bytes = new Uint8Array((run.match(/\\'([0-9a-fA-F]{2})/g) || []).map((part) => parseInt(part.slice(2), 16)));
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return decodeCp1252(bytes);
    }
  });
  text = text.replace(/\\u(-?\d+)\??/g, (_, value) => {
    const code = Number(value);
    return String.fromCharCode(code < 0 ? code + 65536 : code);
  });
  text = text.replace(/\\[a-zA-Z]+-?\d* ?/g, '');
  text = text.replace(/[{}]/g, '');
  text = text.replace(/\r/g, '');
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

function htmlDocumentToEditable(rawHtml) {
  const sanitized = sanitizeHtml(rawHtml);
  if (stripTags(sanitized)) return sanitized;
  return '';
}

// ---------------------------------------------------------------------------
// Spreadsheets (XLSX / XLS / ODS / CSV / TSV via SheetJS)
// ---------------------------------------------------------------------------

function buildTableHtml(rows, { dense = false, headerFirstRow = true } = {}) {
  if (!rows.length) return '';
  const maxCols = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const normalized = rows.map((row) => {
    const copy = row.map((cell) => (cell == null ? '' : String(cell)));
    while (copy.length < maxCols) copy.push('');
    return copy;
  });
  const cellHtml = (cell, tag) => {
    const html = escapeHtml(cell).replace(/\n/g, '<br>');
    return `<${tag}>${html}</${tag}>`;
  };
  const useHead = headerFirstRow && normalized.length > 1;
  let table = `<table${dense ? ' class="msp-table-dense"' : ''}>`;
  if (useHead) {
    table += `<thead><tr>${normalized[0].map((cell) => cellHtml(cell, 'th')).join('')}</tr></thead>`;
    table += `<tbody>${normalized
      .slice(1)
      .map((row) => `<tr>${row.map((cell) => cellHtml(cell, 'td')).join('')}</tr>`)
      .join('')}</tbody>`;
  } else {
    table += `<tbody>${normalized
      .map((row) => `<tr>${row.map((cell) => cellHtml(cell, 'td')).join('')}</tr>`)
      .join('')}</tbody>`;
  }
  table += '</table>';
  return table;
}

async function spreadsheetToHtml(file) {
  const XLSXModule = await import('xlsx');
  const XLSX = XLSXModule.default || XLSXModule;
  const buffer = await file.arrayBuffer();
  let workbook;
  try {
    workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  } catch (error) {
    throw new Error(error?.message || 'This spreadsheet could not be read.');
  }
  const sheetNames = workbook?.SheetNames || [];
  if (!sheetNames.length) throw new Error('This spreadsheet has no sheets.');
  const sheets = [];
  let maxCols = 0;
  let totalRows = 0;

  sheetNames.forEach((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) return;
    let rows = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      raw: false,
      defval: '',
      blankrows: false,
    });
    rows = rows
      .map((row) => row.map((cell) => (cell == null ? '' : String(cell))))
      .filter((row) => row.some((cell) => cell.trim() !== ''));
    if (!rows.length) return;
    // Trim trailing empty columns.
    let lastCol = 0;
    rows.forEach((row) => {
      for (let col = row.length - 1; col >= 0; col -= 1) {
        if (row[col].trim()) {
          lastCol = Math.max(lastCol, col + 1);
          break;
        }
      }
    });
    rows = rows.map((row) => row.slice(0, lastCol));
    maxCols = Math.max(maxCols, lastCol);
    totalRows += rows.length;
    sheets.push({ name: sheetName, rows });
  });

  if (!sheets.length) throw new Error('This spreadsheet is empty.');
  const orientation = maxCols > 6 ? 'landscape' : 'portrait';
  const dense = maxCols > 8;

  let html = '';
  sheets.forEach((sheet, index) => {
    if (index > 0) html += '<div class="msp-doc-page-break" data-page-break="true"></div>';
    html += `<h2 class="msp-sheet-title">${escapeHtml(sheet.name)}</h2>`;
    html += buildTableHtml(sheet.rows, { dense, headerFirstRow: true });
  });

  return { html, orientation, rows: totalRows, cols: maxCols };
}

// ---------------------------------------------------------------------------
// Word DOCX (mammoth)
// ---------------------------------------------------------------------------

async function docxToHtml(file) {
  const mammothModule = await import('mammoth');
  const mammoth = mammothModule.default || mammothModule;
  const arrayBuffer = await file.arrayBuffer();
  let result;
  try {
    result = await mammoth.convertToHtml(
      { arrayBuffer },
      {
        convertImage: mammoth.images?.imgElement
          ? mammoth.images.imgElement(async (image) => {
              const base64 = await image.read('base64');
              return { src: `data:${image.contentType || 'image/png'};base64,${base64}` };
            })
          : undefined,
      },
    );
  } catch (error) {
    throw new Error(error?.message || 'This Word document could not be read.');
  }
  const sanitized = htmlDocumentToEditable(result?.value || '');
  if (!hasRenderableHtml(sanitized)) {
    // Some older Word files hold only text boxes/images; try raw text extraction.
    const raw = await mammoth.extractRawText({ arrayBuffer }).catch(() => ({ value: '' }));
    if (raw?.value?.trim()) return textToHtml(raw.value);
    throw new Error('This Word document appears to be empty.');
  }
  return sanitized;
}

/**
 * Faithful DOCX rendering via docx-preview: keeps alignment, run sizes,
 * colours and table layout that mammoth drops. Returns page-flow blocks
 * plus a cleanup that removes the renderer's generated styles/container.
 * Throws or returns null when unusable so callers can fall back to mammoth.
 */
async function renderDocxBlocks(file) {
  const mod = await import('docx-preview');
  const renderAsync = mod.renderAsync || mod.default?.renderAsync;
  if (!renderAsync) throw new Error('DOCX renderer unavailable');
  const container = document.createElement('div');
  container.style.cssText = 'position:fixed;left:-20000px;top:0;width:794px;';
  document.body.appendChild(container);
  try {
    const buffer = await file.arrayBuffer();
    await renderAsync(buffer, container, undefined, {
      inWrapper: true,
      ignoreWidth: false,
      ignoreHeight: true,
      breakPages: false,
      useBase64URL: true,
      renderHeaders: false,
      renderFooters: false,
    });
    const wrapper = container.querySelector('.docx-wrapper') || container.firstElementChild;
    if (!wrapper) return null;
    const blocks = [];
    Array.from(wrapper.childNodes).forEach((child) => collectBlocks(child, blocks, document, 'portrait'));
    const textLen = blocks.reduce((n, b) => n + (b.textContent || '').length, 0);
    if (!blocks.length || textLen < 1) return null;
    // Keep the renderer's generated styles alive in <head> while the PDF
    // pages are rasterised, then remove them via cleanup().
    const styleNodes = Array.from(container.querySelectorAll('style'));
    styleNodes.forEach((s) => document.head.appendChild(s));
    return {
      blocks,
      cleanup: () => {
        styleNodes.forEach((s) => s.remove());
        container.remove();
      },
    };
  } catch (error) {
    container.remove();
    throw error;
  }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('File পড়া যায়নি।'));
    reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
    reader.readAsDataURL(file);
  });
}

function base64ToPdfBlob(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: 'application/pdf' });
}

/**
 * Exact server-side Word -> PDF (LibreOffice / MS Word on the backend, like
 * iLovePDF): the PDF keeps the original layout. Returns a converted result,
 * or null when the server converter is unavailable so callers can fall back
 * to the in-browser conversion paths.
 */
async function tryServerWordConvert(file, displayName, ext) {
  try {
    const fileBase64 = await fileToBase64(file);
    const res = await fetch('/api/convert/word-to-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileBase64, fileName: file.name }),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(180000) : undefined,
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.pdfBase64) return null;
    let html = '';
    try {
      html = ext === 'docx' ? await docxToHtml(file) : textToHtml(await legacyDocToText(file));
    } catch {
      html = '';
    }
    return convertedResult({
      file,
      displayName,
      ext,
      html,
      orientation: 'portrait',
      pdfResult: { blob: base64ToPdfBlob(json.pdfBase64), pages: json.pages || 1 },
      convertedFrom: String(ext || '').toUpperCase(),
    });
  } catch {
    return null;
  }
}

/**
 * Most faithful DOCX conversion: let docx-preview lay out the document's own
 * pages (breakPages), then rasterise each rendered page section as-is into a
 * PDF page of the same size. The renderer's styles stay attached to the
 * elements (unlike the block-cloning path, which drops wrapper-scoped styles
 * and breaks columns, headings and tables). Throws when unusable so callers
 * fall back to the block/mammoth paths.
 */
async function convertDocxFaithful(file, displayName) {
  const mod = await import('docx-preview');
  const renderAsync = mod.renderAsync || mod.default?.renderAsync;
  if (!renderAsync) throw new Error('DOCX renderer unavailable');
  const { toJpeg } = await import('html-to-image');
  const { jsPDF } = await import('jspdf');
  try {
    await document.fonts?.ready;
  } catch {
    // Font loading is best effort.
  }

  const container = document.createElement('div');
  container.style.cssText = 'position:fixed;left:-20000px;top:0;width:2000px;';
  document.body.appendChild(container);
  try {
    const buffer = await file.arrayBuffer();
    await renderAsync(buffer, container, undefined, {
      inWrapper: true,
      ignoreWidth: false,
      ignoreHeight: false,
      breakPages: true,
      useBase64URL: true,
      renderHeaders: true,
      renderFooters: true,
    });
    const sections = Array.from(container.querySelectorAll('section.docx'));
    if (!sections.length) throw new Error('DOCX renderer produced no pages.');
    const textLen = sections.reduce((n, s) => n + (s.textContent || '').length, 0);
    if (textLen < 1) throw new Error('DOCX renderer produced no text.');

    await waitForImages(container);
    const pages = [];
    await withAnimationFrameFallback(async () => {
      for (const section of sections) {
        const wMm = (section.offsetWidth * 25.4) / 96;
        const hMm = (section.offsetHeight * 25.4) / 96;
        if (!wMm || !hMm) continue;
        const jpeg = await withTimeout(
          toJpeg(section, { quality: 0.92, pixelRatio: 2, backgroundColor: '#ffffff', cacheBust: false }),
          30000,
          'Preparing the PDF page took too long. Please try again.',
        );
        pages.push({ jpeg, wMm, hMm });
      }
    });
    if (!pages.length) throw new Error('DOCX pages could not be rendered.');

    const first = pages[0];
    const firstLandscape = first.wMm > first.hMm;
    const pdf = new jsPDF({
      orientation: firstLandscape ? 'l' : 'p',
      unit: 'mm',
      format: [first.wMm, first.hMm],
      compress: true,
    });
    pdf.setProperties({ title: stripExtension(displayName) });
    pages.forEach((page, index) => {
      if (index > 0) pdf.addPage([page.wMm, page.hMm], page.wMm > page.hMm ? 'l' : 'p');
      pdf.addImage(page.jpeg, 'JPEG', 0, 0, page.wMm, page.hMm, undefined, 'FAST');
    });

    let editableHtml = '';
    try {
      editableHtml = await docxToHtml(file);
    } catch {
      editableHtml = '';
    }
    return convertedResult({
      file,
      displayName,
      ext: 'docx',
      html: editableHtml,
      orientation: firstLandscape ? 'landscape' : 'portrait',
      pdfResult: { blob: pdf.output('blob'), pages: pages.length },
      convertedFrom: 'DOCX',
    });
  } finally {
    container.remove();
  }
}

// ---------------------------------------------------------------------------
// PowerPoint PPTX / OpenDocument (JSZip + XML)
// ---------------------------------------------------------------------------

function makeSlideBlocks(slides) {
  const doc = document;
  return slides.map((texts, index) => {
    const section = doc.createElement('section');
    section.className = 'msp-slide-block';
    if (index > 0) section.dataset.breakBefore = 'true';

    const label = doc.createElement('div');
    label.className = 'msp-slide-label';
    label.textContent = `Slide ${index + 1}`;
    section.appendChild(label);

    const clean = (texts || []).map((text) => String(text || '').trim()).filter(Boolean);
    if (!clean.length) {
      const p = doc.createElement('p');
      p.textContent = '(No text on this slide)';
      p.style.color = '#94a3b8';
      section.appendChild(p);
      return section;
    }
    clean.forEach((text, lineIndex) => {
      const tag = lineIndex === 0 && clean.length > 1 ? 'h2' : 'p';
      const element = doc.createElement(tag);
      element.textContent = text;
      section.appendChild(element);
    });
    return section;
  });
}

function slideNumberFromPath(path) {
  const match = /slide(\d+)\.xml$/i.exec(path);
  return match ? Number(match[1]) : 0;
}

async function pptxToHtmlAndBlocks(file) {
  const JSZipModule = await import('jszip');
  const JSZip = JSZipModule.default || JSZipModule;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slidePaths = Object.keys(zip.files)
    .filter((path) => /^ppt\/slides\/slide\d+\.xml$/i.test(path))
    .sort((a, b) => slideNumberFromPath(a) - slideNumberFromPath(b));
  if (!slidePaths.length) throw new Error('No slides were found in this presentation.');

  const slides = [];
  for (const path of slidePaths) {
    const xml = await zip.file(path).async('string');
    const xmlDoc = new DOMParser().parseFromString(xml, 'application/xml');
    const paragraphs = Array.from(xmlDoc.getElementsByTagName('a:p'));
    const texts = paragraphs
      .map((paragraph) =>
        Array.from(paragraph.getElementsByTagName('a:t'))
          .map((node) => node.textContent || '')
          .join('')
          .trim(),
      )
      .filter(Boolean);
    slides.push(texts);
  }

  const blocks = makeSlideBlocks(slides);
  const html = blocksToHtml(blocks);
  return { html, blocks, orientation: 'landscape', slideCount: slides.length };
}

async function odtToHtml(file) {
  const JSZipModule = await import('jszip');
  const JSZip = JSZipModule.default || JSZipModule;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const contentFile = zip.file('content.xml');
  if (!contentFile) throw new Error('This OpenDocument file could not be read.');
  const xml = await contentFile.async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const TEXT = 'urn:oasis:names:tc:opendocument:xmlns:text:1.0';
  const TABLE = 'urn:oasis:names:tc:opendocument:xmlns:table:1.0';
  const parts = [];

  const insideTag = (element, namespace, localName) => {
    let parent = element.parentNode;
    while (parent && parent.nodeType === 1) {
      if (parent.namespaceURI === namespace && parent.localName === localName) return true;
      parent = parent.parentNode;
    }
    return false;
  };

  Array.from(doc.getElementsByTagName('*')).forEach((element) => {
    if (element.namespaceURI === TEXT && element.localName === 'h') {
      const level = Math.min(3, Math.max(1, Number(element.getAttributeNS(TEXT, 'outline-level')) || 1));
      const text = (element.textContent || '').trim();
      if (text) parts.push(`<h${level}>${escapeHtml(text)}</h${level}>`);
      return;
    }
    if (
      element.namespaceURI === TEXT &&
      element.localName === 'p' &&
      !insideTag(element, TABLE, 'table-cell') &&
      !insideTag(element, TABLE, 'covered-table-cell') &&
      !insideTag(element, TEXT, 'h') &&
      !insideTag(element, TEXT, 'table-of-content')
    ) {
      const text = (element.textContent || '').trim();
      if (text) parts.push(`<p>${escapeHtml(text)}</p>`);
      return;
    }
    if (element.namespaceURI === TABLE && element.localName === 'table') {
      const rowNodes = Array.from(element.getElementsByTagNameNS(TABLE, 'table-row'));
      const rows = rowNodes
        .map((row) => {
          const cells = Array.from(row.children || []).filter(
            (cell) =>
              cell.namespaceURI === TABLE &&
              (cell.localName === 'table-cell' || cell.localName === 'covered-table-cell'),
          );
          return cells.map((cell) =>
            Array.from(cell.getElementsByTagNameNS(TEXT, 'p'))
              .map((p) => (p.textContent || '').trim())
              .filter(Boolean)
              .join(' '),
          );
        })
        .filter((row) => row.some((cell) => cell.trim() !== ''));
      if (rows.length) parts.push(buildTableHtml(rows, { headerFirstRow: false }));
    }
  });

  if (!parts.length) throw new Error('This OpenDocument text file appears to be empty.');
  return parts.join('\n');
}

async function odsToHtml(file) {
  const JSZipModule = await import('jszip');
  const JSZip = JSZipModule.default || JSZipModule;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const contentFile = zip.file('content.xml');
  if (!contentFile) throw new Error('This OpenDocument spreadsheet could not be read.');
  const xml = await contentFile.async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const TABLE = 'urn:oasis:names:tc:opendocument:xmlns:table:1.0';
  const TEXT = 'urn:oasis:names:tc:opendocument:xmlns:text:1.0';
  const tables = Array.from(doc.getElementsByTagNameNS(TABLE, 'table'));
  const parts = [];
  let maxCols = 0;
  tables.forEach((tableElement, index) => {
    const sheetName = tableElement.getAttributeNS(TABLE, 'name') || `Sheet ${index + 1}`;
    const rows = Array.from(tableElement.getElementsByTagNameNS(TABLE, 'table-row'))
      .map((row) => {
        const cells = [];
        Array.from(row.children || []).forEach((cell) => {
          if (cell.namespaceURI !== TABLE) return;
          if (cell.localName !== 'table-cell' && cell.localName !== 'covered-table-cell') return;
          const repeat = Math.min(
            60,
            Math.max(1, Number(cell.getAttributeNS(TABLE, 'number-columns-repeated')) || 1),
          );
          const text = Array.from(cell.getElementsByTagNameNS(TEXT, 'p'))
            .map((p) => (p.textContent || '').trim())
            .filter(Boolean)
            .join('\n');
          for (let i = 0; i < repeat; i += 1) cells.push(i === 0 ? text : '');
        });
        return cells;
      })
      .filter((row) => row.some((cell) => cell.trim() !== ''));
    if (!rows.length) return;
    maxCols = Math.max(maxCols, ...rows.map((row) => row.length));
    if (parts.length) parts.push('<div class="msp-doc-page-break" data-page-break="true"></div>');
    parts.push(`<h2 class="msp-sheet-title">${escapeHtml(sheetName)}</h2>`);
    parts.push(buildTableHtml(rows, { dense: maxCols > 8, headerFirstRow: false }));
  });
  if (!parts.length) throw new Error('This OpenDocument spreadsheet is empty.');
  return { html: parts.join('\n'), orientation: maxCols > 6 ? 'landscape' : 'portrait' };
}

async function odpToHtmlAndBlocks(file) {
  const JSZipModule = await import('jszip');
  const JSZip = JSZipModule.default || JSZipModule;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const contentFile = zip.file('content.xml');
  if (!contentFile) throw new Error('This OpenDocument presentation could not be read.');
  const xml = await contentFile.async('string');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const DRAW = 'urn:oasis:names:tc:opendocument:xmlns:drawing:1.0';
  const TEXT = 'urn:oasis:names:tc:opendocument:xmlns:text:1.0';
  const pages = Array.from(doc.getElementsByTagNameNS(DRAW, 'page'));
  if (!pages.length) throw new Error('No slides were found in this presentation.');
  const slides = pages.map((page) =>
    Array.from(page.getElementsByTagName('*'))
      .filter(
        (element) =>
          element.namespaceURI === TEXT &&
          (element.localName === 'p' || element.localName === 'h'),
      )
      .map((element) => (element.textContent || '').trim())
      .filter(Boolean),
  );
  const blocks = makeSlideBlocks(slides);
  return { html: blocksToHtml(blocks), blocks, orientation: 'landscape', slideCount: slides.length };
}

// ---------------------------------------------------------------------------
// Legacy binary .doc / .ppt (best effort, pure browser)
// ---------------------------------------------------------------------------

function cleanExtractedText(text) {
  return String(text || '')
    .replace(/\u0000/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0001-\u0008\u000b\u000e-\u001f]/g, ' ')
    .replace(/\u0007/g, '\t')
    .replace(/\u000c/g, '\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function decodeCp1252(bytes) {
  try {
    return new TextDecoder('windows-1252').decode(bytes);
  } catch {
    return Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  }
}

async function legacyDocToText(file) {
  const buffer = await file.arrayBuffer();
  try {
    const CFBModule = await import('cfb');
    const CFB = CFBModule.default || CFBModule;
    const container = CFB.read(new Uint8Array(buffer), { type: 'array' });
    const findStream = (name) => {
      const entry = CFB.find(container, name) || CFB.find(container, `/${name}`);
      return entry?.content ? new Uint8Array(entry.content) : null;
    };
    const wordDoc = findStream('WordDocument');
    if (wordDoc && wordDoc.length > 512) {
      const view = new DataView(wordDoc.buffer, wordDoc.byteOffset, wordDoc.byteLength);
      const flags = wordDoc.length >= 12 ? view.getUint16(10, true) : 0;
      const tableName = flags & 0x0200 ? '1Table' : '0Table';
      const tableStream = findStream(tableName) || findStream('0Table') || findStream('1Table');
      const fcClx = wordDoc.length >= 0x1aa ? view.getUint32(0x01a2, true) : 0;
      const lcbClx = wordDoc.length >= 0x1ae ? view.getUint32(0x01a6, true) : 0;
      if (
        tableStream &&
        fcClx > 0 &&
        lcbClx > 8 &&
        fcClx + lcbClx <= tableStream.length
      ) {
        const clx = tableStream.subarray(fcClx, fcClx + lcbClx);
        let offset = 0;
        while (offset < clx.length && clx[offset] === 0x01) {
          const cb = clx[offset + 1] | (clx[offset + 2] << 8);
          offset += 3 + cb;
        }
        if (offset + 5 <= clx.length && clx[offset] === 0x02) {
          const lcb = clx[offset + 1] | (clx[offset + 2] << 8) | (clx[offset + 3] << 16) | (clx[offset + 4] << 24);
          const plc = clx.subarray(offset + 5, offset + 5 + lcb);
          const pieceCount = Math.floor((lcb - 4) / 12);
          if (pieceCount > 0) {
            const cpView = new DataView(plc.buffer, plc.byteOffset, plc.byteLength);
            const cps = [];
            for (let i = 0; i <= pieceCount; i += 1) cps.push(cpView.getUint32(i * 4, true));
            const pcdOffset = (pieceCount + 1) * 4;
            let text = '';
            for (let i = 0; i < pieceCount; i += 1) {
              const charCount = cps[i + 1] - cps[i];
              if (charCount <= 0) continue;
              const fcRaw = cpView.getUint32(pcdOffset + i * 8 + 2, true);
              const compressed = Boolean(fcRaw & 0x40000000);
              const fc = compressed ? (fcRaw & 0x3fffffff) / 2 : fcRaw;
              if (compressed) {
                if (fc + charCount <= wordDoc.length) {
                  text += decodeCp1252(wordDoc.subarray(fc, fc + charCount));
                }
              } else if (fc + charCount * 2 <= wordDoc.length) {
                text += new TextDecoder('utf-16le').decode(wordDoc.subarray(fc, fc + charCount * 2));
              }
            }
            const cleaned = cleanExtractedText(text);
            if (cleaned.length > 12) return cleaned;
          }
        }
      }
      // Word 6/95 fallback: fcMin / fcMac at 0x18 / 0x1c.
      if (wordDoc.length >= 32) {
        const fcMin = view.getUint32(0x18, true);
        const fcMac = view.getUint32(0x1c, true);
        if (fcMin > 0 && fcMac > fcMin && fcMac <= wordDoc.length) {
          const slice = wordDoc.subarray(fcMin, Math.min(fcMac, fcMin + 2_000_000));
          const utf16 = new TextDecoder('utf-16le').decode(slice);
          const cleanedUtf16 = cleanExtractedText(utf16);
          const cleanedAscii = cleanExtractedText(decodeCp1252(slice));
          const best = cleanedUtf16.length > cleanedAscii.length ? cleanedUtf16 : cleanedAscii;
          if (best.length > 12) return best;
        }
      }
    }
  } catch {
    // Fall through to heuristic text extraction.
  }
  const text = extractBinaryStrings(buffer);
  if (!text) {
    throw new Error('This older .doc file could not be read. Save it as .docx or PDF and try again.');
  }
  return text;
}

function extractBinaryStrings(buffer) {
  const bytes = new Uint8Array(buffer);
  const utf16 = new TextDecoder('utf-16le').decode(bytes);
  const chunks = [];
  const regex = /[A-Za-z0-9\u0980-\u09FF][A-Za-z0-9\u0980-\u09FF\s.,;:!?'"“”‘’()\-_/&%@#+=*]{5,}/g;
  let match;
  while ((match = regex.exec(utf16))) {
    const text = match[0].replace(/\s+/g, ' ').trim();
    if (text.length >= 6 && /[A-Za-z\u0980-\u09FF]{2,}/.test(text)) chunks.push(text);
  }
  const unique = [];
  const seen = new Set();
  chunks.forEach((chunk) => {
    if (!seen.has(chunk)) {
      seen.add(chunk);
      unique.push(chunk);
    }
  });
  return cleanExtractedText(unique.join('\n'));
}

// ---------------------------------------------------------------------------
// Image normalisation
// ---------------------------------------------------------------------------

function loadImageElement(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This image could not be decoded.'));
    img.src = url;
  });
}

async function normalizeImage(file, ext) {
  const mime = String(file.type || '').toLowerCase();
  const keepNative =
    (ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'jfif') &&
    (mime === 'image/jpeg' || mime === 'image/png' || !mime);
  if (keepNative) {
    const normalizedMime = ext === 'png' ? 'image/png' : 'image/jpeg';
    return {
      blob: new Blob([file], { type: normalizedMime }),
      mime: normalizedMime,
      extension: ext === 'jpg' || ext === 'jpeg' || ext === 'jfif' ? ext : 'png',
    };
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(url);
    const width = Math.max(1, img.naturalWidth || img.width || 1600);
    const height = Math.max(1, img.naturalHeight || img.height || 1200);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This image could not be processed.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 1));
    if (!blob) throw new Error('This image could not be converted.');
    return { blob, mime: 'image/png', extension: 'png' };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------------------------------------------------------------------------
// Pagination + PDF export
// ---------------------------------------------------------------------------

const PAGE_SPEC = {
  portrait: { width: 794, height: 1123, padX: 68, padY: 64, mmW: 210, mmH: 297 },
  landscape: { width: 1123, height: 794, padX: 64, padY: 54, mmW: 297, mmH: 210 },
};

function createShellClone(block) {
  const shell = block.cloneNode(false);
  delete shell.dataset?.breakBefore;
  if (shell.getAttribute?.('data-break-before')) shell.removeAttribute('data-break-before');
  return shell;
}

function splitTableBlock(table, flowMax, measureFlow) {
  const headerRow = table.tHead?.rows?.[0] || null;
  const bodyRows = [];
  Array.from(table.tBodies || []).forEach((tbody) => {
    Array.from(tbody.rows || []).forEach((row) => bodyRows.push(row));
  });
  const rows =
    bodyRows.length > 0
      ? bodyRows
      : Array.from(table.rows || []).filter((row) => row !== headerRow);
  if (!rows.length) return [table];

  const makeTable = () => {
    const chunk = table.cloneNode(false);
    if (headerRow) {
      const thead = table.ownerDocument.createElement('thead');
      thead.appendChild(cloneRow(headerRow));
      chunk.appendChild(thead);
    }
    const tbody = table.ownerDocument.createElement('tbody');
    chunk.appendChild(tbody);
    return chunk;
  };

  const pieces = [];
  let start = 0;
  while (start < rows.length) {
    const chunk = makeTable();
    const tbody = chunk.querySelector('tbody');
    measureFlow.appendChild(chunk);
    let end = start;
    while (end < rows.length) {
      const rowClone = cloneRow(rows[end]);
      tbody.appendChild(rowClone);
      if (measureFlow.scrollHeight > flowMax + 2) {
        tbody.removeChild(rowClone);
        break;
      }
      end += 1;
    }
    measureFlow.removeChild(chunk);
    if (end === start) {
      const single = makeTable();
      single.querySelector('tbody').appendChild(cloneRow(rows[start]));
      pieces.push(single);
      start += 1;
    } else {
      pieces.push(chunk);
      start = end;
    }
  }
  return pieces;
}

function splitListBlock(list, flowMax, measureFlow) {
  const items = Array.from(list.children || []).filter(
    (child) => child.tagName?.toLowerCase() === 'li',
  );
  if (!items.length) return [list];
  const pieces = [];
  let start = 0;
  while (start < items.length) {
    const chunk = list.cloneNode(false);
    measureFlow.appendChild(chunk);
    let end = start;
    while (end < items.length) {
      const clone = items[end].cloneNode(true);
      chunk.appendChild(clone);
      if (measureFlow.scrollHeight > flowMax + 2) {
        chunk.removeChild(clone);
        break;
      }
      end += 1;
    }
    measureFlow.removeChild(chunk);
    if (end === start) {
      const single = list.cloneNode(false);
      single.appendChild(items[start].cloneNode(true));
      pieces.push(single);
      start += 1;
    } else {
      pieces.push(chunk);
      start = end;
    }
  }
  return pieces;
}

function splitPreBlock(pre, flowMax, measureFlow) {
  const lines = String(pre.textContent || '').split('\n');
  if (lines.length <= 1) return [pre];
  const pieces = [];
  let start = 0;
  while (start < lines.length) {
    const chunk = pre.cloneNode(false);
    measureFlow.appendChild(chunk);
    let end = start;
    while (end < lines.length) {
      const candidateText = lines.slice(start, end + 1).join('\n');
      chunk.textContent = candidateText;
      if (measureFlow.scrollHeight > flowMax + 2) break;
      end += 1;
    }
    measureFlow.removeChild(chunk);
    if (end === start) {
      const single = pre.cloneNode(false);
      single.textContent = lines[start];
      pieces.push(single);
      start += 1;
    } else {
      const piece = pre.cloneNode(false);
      piece.textContent = lines.slice(start, end).join('\n');
      pieces.push(piece);
      start = end;
    }
  }
  return pieces;
}

function splitContainerBlock(block, flowMax, measureFlow) {
  const shell = createShellClone(block);
  const children = Array.from(block.childNodes);
  if (children.length <= 1) return [shell];
  const pieces = [];
  let current = shell.cloneNode(false);
  measureFlow.appendChild(current);
  children.forEach((child) => {
    const clone = child.cloneNode(true);
    current.appendChild(clone);
    if (measureFlow.scrollHeight > flowMax + 2 && current.childNodes.length > 1) {
      current.removeChild(clone);
      pieces.push(current);
      current = shell.cloneNode(false);
      measureFlow.removeChild(pieces[pieces.length - 1]);
      measureFlow.appendChild(current);
      current.appendChild(clone);
    }
  });
  measureFlow.removeChild(current);
  if (current.childNodes.length) pieces.push(current);
  return pieces.length ? pieces : [block];
}

function splitTextBlock(block, flowMax, measureFlow) {
  const text = (block.textContent || '').trim();
  if (text.length < 2) return [block];
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= 1) return [block];
  const tag = block.tagName?.toLowerCase() || 'p';
  const pieces = [];
  let index = 0;
  while (index < words.length) {
    const shell = block.cloneNode(false);
    shell.textContent = '';
    measureFlow.appendChild(shell);
    let chunkWords = [];
    while (index < words.length) {
      chunkWords.push(words[index]);
      shell.textContent = chunkWords.join(' ');
      if (measureFlow.scrollHeight > flowMax + 2) {
        if (chunkWords.length === 1) {
          // A single huge word cannot be split further; keep it.
          index += 1;
          break;
        }
        chunkWords.pop();
        shell.textContent = chunkWords.join(' ');
        break;
      }
      index += 1;
    }
    measureFlow.removeChild(shell);
    const piece = block.cloneNode(false);
    piece.textContent = chunkWords.join(' ');
    if (piece.textContent.trim()) pieces.push(piece);
  }
  if (tag === 'pre') return pieces.length ? pieces : [block];
  return pieces.length ? pieces : [block];
}

function splitBlockToFit(block, flowMax, measureFlow) {
  const tag = block.tagName?.toLowerCase();
  if (tag === 'table') return splitTableBlock(block, flowMax, measureFlow);
  if (tag === 'ul' || tag === 'ol') return splitListBlock(block, flowMax, measureFlow);
  if (tag === 'pre') return splitPreBlock(block, flowMax, measureFlow);
  if (block.children?.length > 1) return splitContainerBlock(block, flowMax, measureFlow);
  if ((block.textContent || '').trim().length > 20) {
    return splitTextBlock(block, flowMax, measureFlow);
  }
  const shell = createShellClone(block);
  return [shell];
}

async function paginateBlocks(blocks, orientation) {
  const spec = PAGE_SPEC[orientation] || PAGE_SPEC.portrait;
  const flowMax = spec.height - spec.padY * 2;
  const host = document.createElement('div');
  host.className = 'msp-pdf-export-host';
  host.setAttribute('aria-hidden', 'true');
  document.body.appendChild(host);

  const pages = [];
  let current = null;

  const newPage = () => {
    const page = document.createElement('div');
    page.className = `msp-doc-page${orientation === 'landscape' ? ' landscape' : ''}`;
    page.style.width = `${spec.width}px`;
    page.style.height = `${spec.height}px`;
    page.style.padding = `${spec.padY}px ${spec.padX}px`;
    const flow = document.createElement('div');
    flow.className = 'msp-doc-flow';
    flow.style.height = `${flowMax}px`;
    page.appendChild(flow);
    host.appendChild(page);
    const record = { page, flow };
    pages.push(record);
    current = record;
    return record;
  };

  for (const rawBlock of blocks) {
    if (!rawBlock) continue;
    if (rawBlock.dataset?.pageBreak === 'true') {
      if (current && current.flow.children.length > 0) current = null;
      continue;
    }
    const breakBefore = rawBlock.dataset?.breakBefore === 'true';
    if (breakBefore && current && current.flow.children.length > 0) current = null;
    if (!current) newPage();

    current.flow.appendChild(rawBlock);
    if (current.flow.scrollHeight <= flowMax + 2) continue;
    current.flow.removeChild(rawBlock);

    if (current.flow.children.length > 0) {
      newPage();
      current.flow.appendChild(rawBlock);
      if (current.flow.scrollHeight <= flowMax + 2) continue;
      current.flow.removeChild(rawBlock);
    }

    // The block is taller than an empty page. Split it into fitting pieces.
    const pieces = splitBlockToFit(rawBlock, flowMax, current.flow);
    pieces.forEach((piece) => {
      if (current.flow.children.length > 0) {
        current.flow.appendChild(piece);
        if (current.flow.scrollHeight > flowMax + 2) {
          current.flow.removeChild(piece);
          newPage();
          current.flow.appendChild(piece);
        }
      } else {
        current.flow.appendChild(piece);
      }
    });
  }

  if (!pages.length) newPage();
  return { host, pages: pages.map((record) => record.page) };
}

async function waitForImages(root) {
  const images = Array.from(root.querySelectorAll('img'));
  await Promise.all(
    images.map(
      (img) =>
        new Promise((resolve) => {
          if (img.complete) {
            resolve();
            return;
          }
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          window.setTimeout(done, 4000);
        }),
    ),
  );
}

/**
 * html-to-image resolves its intermediate SVG image inside
 * requestAnimationFrame. Background/hidden tabs do not receive animation
 * frames, so use a short timeout fallback there while keeping normal tabs
 * untouched.
 */
async function withAnimationFrameFallback(run) {
  const originalRaf = window.requestAnimationFrame;
  const originalCancel = window.cancelAnimationFrame;
  let patched = false;
  if (typeof document !== 'undefined' && document.hidden) {
    patched = true;
    window.requestAnimationFrame = (callback) =>
      window.setTimeout(() => callback(window.performance?.now?.() ?? Date.now()), 16);
    window.cancelAnimationFrame = (id) => window.clearTimeout(id);
  }
  try {
    return await run();
  } finally {
    if (patched) {
      window.requestAnimationFrame = originalRaf;
      window.cancelAnimationFrame = originalCancel;
    }
  }
}

function withTimeout(promise, ms, message) {
  let timer = null;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = window.setTimeout(() => reject(new Error(message)), ms);
    }),
  ]).finally(() => {
    if (timer) window.clearTimeout(timer);
  });
}

/**
 * Renders editable HTML (or pre-built block elements) into an A4 PDF.
 * Browser text shaping is used, so Bangla and mixed-language documents keep
 * their glyphs, colours and tables instead of relying on jsPDF's Latin fonts.
 */
export async function htmlToPdf(
  htmlOrBlocks,
  { title = 'Document', orientation = 'portrait', quality = 0.92, pixelRatio = 1.75 } = {},
) {
  const { toJpeg } = await import('html-to-image');
  const { jsPDF } = await import('jspdf');

  try {
    await document.fonts?.ready;
  } catch {
    // Font loading is best effort.
  }

  const blocks = Array.isArray(htmlOrBlocks)
    ? htmlOrBlocks
    : htmlToBlocks(htmlOrBlocks, { orientation });
  const { host, pages } = await paginateBlocks(blocks, orientation);

  try {
    await waitForImages(host);
    const jpegs = [];
    await withAnimationFrameFallback(async () => {
      for (const page of pages) {
        const dataUrl = await withTimeout(
          toJpeg(page, {
            quality,
            pixelRatio,
            backgroundColor: '#ffffff',
            cacheBust: false,
          }),
          30000,
          'Preparing the PDF page took too long. Please try again.',
        );
        jpegs.push(dataUrl);
      }
    });
    const spec = PAGE_SPEC[orientation] || PAGE_SPEC.portrait;
    const pdf = new jsPDF({
      orientation: orientation === 'landscape' ? 'l' : 'p',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });
    pdf.setProperties({ title });
    jpegs.forEach((jpeg, index) => {
      if (index > 0) pdf.addPage();
      pdf.addImage(jpeg, 'JPEG', 0, 0, spec.mmW, spec.mmH, undefined, 'FAST');
    });
    const blob = pdf.output('blob');
    return { blob, pages: pages.length };
  } finally {
    host.remove();
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

function convertedResult({
  file,
  displayName,
  ext,
  html,
  blocks = null,
  orientation = 'portrait',
  pdfResult,
  convertedFrom,
}) {
  const base = stripExtension(displayName);
  return {
    blob: pdfResult.blob,
    kind: 'pdf',
    mime: 'application/pdf',
    extension: 'pdf',
    pages: pdfResult.pages,
    downloadName: `${base}.pdf`,
    editableHtml: html || '',
    editableOrientation: orientation,
    convertedFrom: convertedFrom || String(ext || '').toUpperCase(),
    originalMime: file.type || '',
    originalExtension: ext || '',
    originalName: file.name || displayName,
    originalSize: file.size,
  };
}

async function convertHtmlSource(file, displayName, ext, html, { orientation = 'portrait', blocks = null, convertedFrom } = {}) {
  if (!html || !hasRenderableHtml(html)) {
    throw new Error(`This ${ext ? `.${ext}` : ''} file appears to be empty.`);
  }
  const base = stripExtension(displayName);
  const pdfResult = await htmlToPdf(blocks || html, {
    title: base,
    orientation,
  });
  return convertedResult({
    file,
    displayName,
    ext,
    html,
    blocks,
    orientation,
    pdfResult,
    convertedFrom,
  });
}

/**
 * Inspects a file and returns everything needed to save it into the library.
 * PDF/image documents keep their kind; converted documents become PDFs with
 * editable HTML attached.
 */
export async function prepareDocumentFile(file) {
  if (!file || !file.size) throw new Error('The file is empty.');
  if (file.size > MAX_FILE_SIZE) {
    throw new Error('File is larger than the 50 MB limit.');
  }
  const displayName = file.name || 'Document';
  const ext = detectExtension(file);
  const mime = String(file.type || '').toLowerCase();
  const base = stripExtension(displayName);

  // 1. PDFs stay untouched.
  if (ext === 'pdf' || mime === 'application/pdf') {
    let pages;
    try {
      pages = await getPdfPageCount(file);
      if (!pages || pages < 1) throw new Error('empty');
    } catch (error) {
      throw new Error(
        error?.message === 'empty'
          ? 'The PDF has no readable pages.'
          : describePdfError(error),
      );
    }
    return {
      blob: new Blob([file], { type: 'application/pdf' }),
      kind: 'pdf',
      mime: 'application/pdf',
      extension: 'pdf',
      pages,
      editableHtml: '',
      editableOrientation: 'portrait',
      convertedFrom: '',
      originalMime: file.type || '',
      originalExtension: 'pdf',
      originalName: displayName,
      originalSize: file.size,
    };
  }

  // 2. Images (JPG/PNG native; WebP/GIF/BMP/SVG/AVIF/ICO normalised to PNG).
  if (isImageFile(file, ext)) {
    let normalized;
    try {
      await validateImageBlob(file);
      normalized = await normalizeImage(file, ext || mimeExtension(file));
    } catch (error) {
      throw new Error(
        error?.message || 'This image could not be read. It may be damaged or not supported by this browser.',
      );
    }
    const changedFormat =
      normalized.extension === 'png' && !['png'].includes(ext) && mime !== 'image/png';
    return {
      blob: normalized.blob,
      kind: 'image',
      mime: normalized.mime,
      extension: normalized.extension,
      pages: 1,
      editableHtml: '',
      editableOrientation: 'portrait',
      convertedFrom: '',
      originalMime: file.type || '',
      originalExtension: ext || normalized.extension,
      originalName: displayName,
      originalSize: file.size,
      downloadName: changedFormat ? `${base}.${normalized.extension}` : displayName,
    };
  }

  // 3. Spreadsheets: XLSX / XLS / ODS / CSV / TSV.
  if (SPREADSHEET_EXTENSIONS.has(ext) || /spreadsheet|excel|ms-excel|tab-separated/.test(mime)) {
    try {
      const parsed = await spreadsheetToHtml(file);
      return await convertHtmlSource(file, displayName, ext || 'xlsx', parsed.html, {
        orientation: parsed.orientation,
        convertedFrom: (ext || 'spreadsheet').toUpperCase(),
      });
    } catch (error) {
      if (ext === 'csv' || ext === 'tsv') {
        // Fall back to a simple text rendering if the CSV parser chokes.
        const text = await readTextFile(file);
        const html = textToHtml(text);
        return await convertHtmlSource(file, displayName, ext, html, {
          orientation: 'portrait',
          convertedFrom: ext.toUpperCase(),
        });
      }
      if (ext === 'ods') {
        try {
          const parsed = await odsToHtml(file);
          return await convertHtmlSource(file, displayName, 'ods', parsed.html, {
            orientation: parsed.orientation,
            convertedFrom: 'ODS',
          });
        } catch {
          // Fall through to the original spreadsheet error.
        }
      }
      throw error;
    }
  }

  // 4. Word: DOCX via the faithful direct-page renderer (falls back to
  // block-cloning, then mammoth), legacy DOC via best-effort CFB extraction.
  if (
    ext === 'docx' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const serverConverted = await tryServerWordConvert(file, displayName, 'docx');
    if (serverConverted) return serverConverted;
    try {
      return await convertDocxFaithful(file, displayName);
    } catch {
      // Fall through to the block/mammoth paths below.
    }
    let rendered = null;
    try {
      rendered = await renderDocxBlocks(file);
    } catch {
      rendered = null;
    }
    if (rendered?.blocks?.length) {
      try {
        const html = blocksToHtml(rendered.blocks);
        if (hasRenderableHtml(html)) {
          return await convertHtmlSource(file, displayName, 'docx', html, {
            orientation: 'portrait',
            blocks: rendered.blocks,
            convertedFrom: 'DOCX',
          });
        }
      } finally {
        rendered.cleanup();
      }
    }
    const html = await docxToHtml(file);
    return await convertHtmlSource(file, displayName, 'docx', html, {
      orientation: 'portrait',
      convertedFrom: 'DOCX',
    });
  }

  if (ext === 'doc' || mime === 'application/msword') {
    const serverConverted = await tryServerWordConvert(file, displayName, 'doc');
    if (serverConverted) return serverConverted;
    const text = await legacyDocToText(file);
    const html = textToHtml(text);
    return await convertHtmlSource(file, displayName, 'doc', html, {
      orientation: 'portrait',
      convertedFrom: 'DOC',
    });
  }

  // 5. PowerPoint: PPTX via JSZip, legacy PPT via best-effort strings.
  if (
    ext === 'pptx' ||
    mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ) {
    const parsed = await pptxToHtmlAndBlocks(file);
    return await convertHtmlSource(file, displayName, 'pptx', parsed.html, {
      orientation: parsed.orientation,
      blocks: parsed.blocks,
      convertedFrom: 'PPTX',
    });
  }

  if (ext === 'ppt' || mime === 'application/vnd.ms-powerpoint') {
    const text = extractBinaryStrings(await file.arrayBuffer());
    if (!text) {
      throw new Error('This older .ppt file could not be read. Save it as .pptx or PDF and try again.');
    }
    const html = textToHtml(text);
    return await convertHtmlSource(file, displayName, 'ppt', html, {
      orientation: 'landscape',
      convertedFrom: 'PPT',
    });
  }

  // 6. OpenDocument: ODT / ODS / ODP.
  if (ext === 'odt' || mime === 'application/vnd.oasis.opendocument.text') {
    const html = await odtToHtml(file);
    return await convertHtmlSource(file, displayName, 'odt', html, {
      orientation: 'portrait',
      convertedFrom: 'ODT',
    });
  }

  if (ext === 'ods' || mime === 'application/vnd.oasis.opendocument.spreadsheet') {
    // ODS normally goes through the spreadsheet branch above; this is a safety net.
    const parsed = await odsToHtml(file);
    return await convertHtmlSource(file, displayName, 'ods', parsed.html, {
      orientation: parsed.orientation,
      convertedFrom: 'ODS',
    });
  }

  if (ext === 'odp' || mime === 'application/vnd.oasis.opendocument.presentation') {
    const parsed = await odpToHtmlAndBlocks(file);
    return await convertHtmlSource(file, displayName, 'odp', parsed.html, {
      orientation: parsed.orientation,
      blocks: parsed.blocks,
      convertedFrom: 'ODP',
    });
  }

  // 7. RTF / HTML / Markdown / plain text / code.
  if (ext === 'rtf' || mime === 'application/rtf' || mime === 'text/rtf') {
    const rtf = await readTextFile(file);
    const html = textToHtml(rtfToText(rtf));
    return await convertHtmlSource(file, displayName, 'rtf', html, {
      orientation: 'portrait',
      convertedFrom: 'RTF',
    });
  }

  if (HTML_EXTENSIONS.has(ext) || mime === 'text/html') {
    const raw = await readTextFile(file);
    let html = htmlDocumentToEditable(raw);
    if (!html) html = textToHtml(stripTags(raw));
    return await convertHtmlSource(file, displayName, ext || 'html', html, {
      orientation: 'portrait',
      convertedFrom: (ext || 'html').toUpperCase(),
    });
  }

  if (MARKDOWN_EXTENSIONS.has(ext) || mime === 'text/markdown') {
    const text = await readTextFile(file);
    const html = markdownToHtml(text);
    return await convertHtmlSource(file, displayName, ext || 'md', html, {
      orientation: 'portrait',
      convertedFrom: 'MARKDOWN',
    });
  }

  const looksTextual =
    TEXT_EXTENSIONS.has(ext) ||
    CODE_EXTENSIONS.has(ext) ||
    mime.startsWith('text/') ||
    ['application/json', 'application/xml', 'application/javascript', 'application/x-javascript', 'application/x-yaml'].includes(
      mime,
    ) ||
    (!ext && !mime);

  if (looksTextual) {
    const text = await readTextFile(file);
    if (!text.trim()) throw new Error('This text file is empty.');
    const isCode = CODE_EXTENSIONS.has(ext) || mime === 'application/json' || mime === 'application/xml';
    const html = isCode ? codeToHtml(text) : textToHtml(text);
    return await convertHtmlSource(file, displayName, ext || 'txt', html, {
      orientation: 'portrait',
      convertedFrom: (ext || 'TXT').toUpperCase(),
    });
  }

  // Last chance: try to read an unknown extension as text if it decodes cleanly.
  try {
    const text = await readTextFile(file);
    if (text.trim()) {
      const html = textToHtml(text);
      return await convertHtmlSource(file, displayName, ext || 'txt', html, {
        orientation: 'portrait',
        convertedFrom: (ext || 'TEXT').toUpperCase(),
      });
    }
  } catch {
    // Fall through to the helpful unsupported-format message.
  }

  throw new Error(
    `This file type${ext ? ` (.${ext})` : ''} could not be converted. Try saving it as PDF, DOCX, XLSX, PPTX, TXT, HTML or an image.`,
  );
}

export function makeDocumentRecord(prepared, file) {
  const name = file?.name || prepared.originalName || 'Document';
  return {
    id: makeId('doc'),
    name,
    kind: prepared.kind,
    mime: prepared.mime,
    extension: prepared.extension,
    size: prepared.blob.size,
    originalSize: prepared.originalSize ?? file?.size ?? prepared.blob.size,
    pages: Math.max(1, prepared.pages || 1),
    blob: prepared.blob,
    downloadName: prepared.downloadName || name,
    editableHtml: prepared.editableHtml || '',
    editableOrientation: prepared.editableOrientation || 'portrait',
    convertedFrom: prepared.convertedFrom || '',
    originalMime: prepared.originalMime || file?.type || '',
    originalExtension: prepared.originalExtension || '',
    originalName: prepared.originalName || name,
    createdAt: new Date().toISOString(),
  };
}

export { baseDocumentName as documentBaseName };

function baseDocumentName(name) {
  return stripExtension(name);
}
