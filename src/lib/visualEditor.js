import { PHOTO_FILTERS, photoFilterCss } from './photoEditor';
import { PAPER_SIZES } from './print';

/**
 * Visual editor helpers: loading, drawing, transforming, filtering and
 * exporting. Everything is local canvas work so photos, documents and
 * certificate snapshots never leave the browser.
 */

export const EDITOR_MAX_DIMENSION = 3600;
export const EDITOR_MAX_PIXELS = 16_000_000;
export const EDITOR_MIN_DIMENSION = 32;
export const EDITOR_MAX_RESIZE = 6000;

export const EDITOR_PAPER_PRESETS = [
  { key: 'a4-portrait-300', label: 'A4 portrait · 300 DPI', width: 2480, height: 3508 },
  { key: 'a4-landscape-300', label: 'A4 landscape · 300 DPI', width: 3508, height: 2480 },
  { key: 'a4-portrait-150', label: 'A4 portrait · 150 DPI', width: 1240, height: 1754 },
  { key: 'certificate-a4-landscape', label: 'Certificate · A4 landscape', width: 3508, height: 2480 },
  { key: 'a5-portrait-300', label: 'A5 portrait · 300 DPI', width: 1748, height: 2480 },
  { key: 'square-1080', label: 'Square post · 1080 × 1080', width: 1080, height: 1080 },
];

export const EDITOR_FONTS = [
  {
    value: '"Plus Jakarta Sans Variable", "Plus Jakarta Sans", sans-serif',
    label: 'Plus Jakarta Sans',
  },
  { value: 'Georgia, "Times New Roman", serif', label: 'Georgia (classic)' },
  { value: '"Times New Roman", Times, serif', label: 'Times New Roman' },
  { value: 'Arial, Helvetica, sans-serif', label: 'Arial' },
  { value: '"Courier New", Courier, monospace', label: 'Courier' },
  {
    value: '"Brush Script MT", "Segoe Script", "Comic Sans MS", cursive',
    label: 'Signature script',
  },
];

export const SIGNATURE_FONT = EDITOR_FONTS[5].value;

export const EDITOR_COLOR_SWATCHES = [
  '#111827',
  '#ffffff',
  '#2563eb',
  '#dc2626',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#db2777',
  '#0ea5e9',
  '#64748b',
  '#fde047',
  '#000000',
];

export const EDITOR_LOOKS = PHOTO_FILTERS;

export const DEFAULT_EDITOR_ADJUST = {
  look: 'original',
  brightness: 100,
  contrast: 100,
  saturation: 100,
  blur: 0,
  grayscale: 0,
  sepia: 0,
  invert: 0,
  hue: 0,
};

function clamp(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

export function normalizeEditorAdjust(input = {}) {
  const lookKeys = new Set(PHOTO_FILTERS.map((item) => item.key));
  const look = lookKeys.has(String(input.look || 'original')) ? String(input.look) : 'original';
  return {
    look,
    brightness: Math.round(clamp(input.brightness, 50, 150, 100)),
    contrast: Math.round(clamp(input.contrast, 50, 150, 100)),
    saturation: Math.round(clamp(input.saturation, 0, 200, 100)),
    blur: Math.round(clamp(input.blur, 0, 30, 0) * 10) / 10,
    grayscale: Math.round(clamp(input.grayscale, 0, 100, 0)),
    sepia: Math.round(clamp(input.sepia, 0, 100, 0)),
    invert: Math.round(clamp(input.invert, 0, 100, 0)),
    hue: Math.round(clamp(input.hue, -180, 180, 0)),
  };
}

export function hasEditorAdjust(input) {
  const a = normalizeEditorAdjust(input);
  return (
    a.look !== 'original' ||
    a.brightness !== 100 ||
    a.contrast !== 100 ||
    a.saturation !== 100 ||
    a.blur !== 0 ||
    a.grayscale !== 0 ||
    a.sepia !== 0 ||
    a.invert !== 0 ||
    a.hue !== 0
  );
}

/**
 * CSS filter for the live preview. `scale` converts canvas-pixel blur radius
 * into on-screen pixels so the preview matches the baked output.
 */
export function editorAdjustCss(input, scale = 1) {
  const a = normalizeEditorAdjust(input);
  const parts = [];
  const preset = photoFilterCss(a.look);
  if (preset !== 'none') parts.push(preset);
  if (a.brightness !== 100) parts.push(`brightness(${a.brightness}%)`);
  if (a.contrast !== 100) parts.push(`contrast(${a.contrast}%)`);
  if (a.saturation !== 100) parts.push(`saturate(${a.saturation}%)`);
  if (a.blur > 0) parts.push(`blur(${Math.max(0.1, a.blur * scale).toFixed(2)}px)`);
  if (a.grayscale > 0) parts.push(`grayscale(${a.grayscale}%)`);
  if (a.sepia > 0) parts.push(`sepia(${a.sepia}%)`);
  if (a.invert > 0) parts.push(`invert(${a.invert}%)`);
  if (a.hue !== 0) parts.push(`hue-rotate(${a.hue}deg)`);
  return parts.length ? parts.join(' ') : 'none';
}

export function loadImageUrl(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('This image could not be loaded for editing.'));
    image.src = url;
  });
}

export async function loadImageFromBlob(blob) {
  if (!blob) throw new Error('The image file is missing.');
  const url = URL.createObjectURL(blob);
  try {
    return await loadImageUrl(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function fitDimensions(
  width,
  height,
  maxDimension = EDITOR_MAX_DIMENSION,
  maxPixels = EDITOR_MAX_PIXELS,
) {
  const sourceWidth = Math.max(1, Math.round(Number(width) || 1));
  const sourceHeight = Math.max(1, Math.round(Number(height) || 1));
  let scale = 1;
  const longest = Math.max(sourceWidth, sourceHeight);
  if (longest > maxDimension) scale = Math.min(scale, maxDimension / longest);
  const pixels = sourceWidth * sourceHeight;
  if (pixels * scale * scale > maxPixels) {
    scale = Math.min(scale, Math.sqrt(maxPixels / pixels));
  }
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
    scale,
    scaled: scale < 0.999,
    sourceWidth,
    sourceHeight,
  };
}

export function canvasFromImage(image, options = {}) {
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  if (!sourceWidth || !sourceHeight) throw new Error('This image has no readable dimensions.');
  const fit = fitDimensions(
    sourceWidth,
    sourceHeight,
    options.maxDimension || EDITOR_MAX_DIMENSION,
    options.maxPixels || EDITOR_MAX_PIXELS,
  );
  const canvas = document.createElement('canvas');
  canvas.width = fit.width;
  canvas.height = fit.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot open the visual editor.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, fit.width, fit.height);
  return { canvas, ...fit };
}

export async function loadBlobToCanvas(blob, options = {}) {
  const image = await loadImageFromBlob(blob);
  return canvasFromImage(image, options);
}

export function createBlankCanvas(width, height, background = '#ffffff') {
  const safeWidth = Math.round(clamp(width, EDITOR_MIN_DIMENSION, EDITOR_MAX_RESIZE, 1240));
  const safeHeight = Math.round(clamp(height, EDITOR_MIN_DIMENSION, EDITOR_MAX_RESIZE, 1754));
  const canvas = document.createElement('canvas');
  canvas.width = safeWidth;
  canvas.height = safeHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot create a canvas.');
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, safeWidth, safeHeight);
  }
  return canvas;
}

export function copyCanvas(source) {
  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0);
  }
  return out;
}

export function replaceCanvasContent(target, source) {
  target.width = source.width;
  target.height = source.height;
  const ctx = target.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(source, 0, 0);
}

export function flattenCanvas(source, background = '#ffffff') {
  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext('2d');
  if (!ctx) return out;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(source, 0, 0);
  return out;
}

export function canvasToBlob(canvas, mime = 'image/png', quality = 0.95) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not prepare this image. Try a smaller canvas.'));
      },
      mime,
      quality,
    );
  });
}

export function bakeEditorAdjustments(canvas, input) {
  const adjust = normalizeEditorAdjust(input);
  const filter = editorAdjustCss(adjust, 1);
  if (filter === 'none') return canvas;
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext('2d');
  if (!ctx) return copyCanvas(canvas);
  if ('filter' in ctx) ctx.filter = filter;
  ctx.drawImage(canvas, 0, 0);
  return out;
}

export function normalizeHex(value, fallback = '#111827') {
  const raw = String(value || '').trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(raw)) return raw;
  if (/^#[0-9a-f]{3}$/.test(raw)) {
    return `#${raw[1]}${raw[1]}${raw[2]}${raw[2]}${raw[3]}${raw[3]}`;
  }
  return fallback;
}

export function hexToRgb(hex) {
  const safe = normalizeHex(hex);
  return {
    r: parseInt(safe.slice(1, 3), 16),
    g: parseInt(safe.slice(3, 5), 16),
    b: parseInt(safe.slice(5, 7), 16),
  };
}

export function rgbToHex(r, g, b) {
  const part = (value) =>
    Math.max(0, Math.min(255, Math.round(Number(value) || 0)))
      .toString(16)
      .padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

export function rgbaString(hex, alpha = 1) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha))})`;
}

/** Stamps one round brush dab. Soft brushes use a radial gradient. */
export function stampBrush(ctx, x, y, options = {}) {
  const {
    color = '#111827',
    size = 20,
    opacity = 1,
    hardness = 80,
    erase = false,
    composite = 'source-over',
  } = options;
  const radius = Math.max(0.5, Number(size) / 2);
  const alpha = Math.max(0, Math.min(1, Number(opacity)));
  const hard = Math.max(0, Math.min(100, Number(hardness)));
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = erase ? 'destination-out' : composite;
  if (hard >= 96) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = erase ? '#000000' : color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const { r, g, b } = hexToRgb(color);
    const rgb = erase ? '0,0,0' : `${r},${g},${b}`;
    const inner = Math.max(0, Math.min(0.92, hard / 100));
    const gradient = ctx.createRadialGradient(x, y, radius * inner, x, y, radius);
    gradient.addColorStop(0, `rgba(${rgb},${alpha})`);
    gradient.addColorStop(1, `rgba(${rgb},0)`);
    ctx.globalAlpha = 1;
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function strokeBrushSegment(ctx, from, to, options = {}) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 0.01) {
    stampBrush(ctx, to.x, to.y, options);
    return;
  }
  const size = Math.max(1, Number(options.size) || 20);
  const step = Math.max(1, size * 0.14);
  const steps = Math.max(1, Math.ceil(distance / step));
  for (let index = 1; index <= steps; index += 1) {
    const t = index / steps;
    stampBrush(ctx, from.x + dx * t, from.y + dy * t, options);
  }
}

function roundedRectPath(ctx, x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  if (r <= 0.01) {
    ctx.rect(x, y, width, height);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function paintShape(ctx, style, color, secondary, lineWidth) {
  if (style === 'fill' || style === 'both') {
    ctx.fillStyle = color;
    ctx.fill();
  }
  if (style === 'outline' || style === 'both') {
    ctx.strokeStyle = style === 'both' ? secondary : color;
    ctx.lineWidth = Math.max(1, lineWidth);
    ctx.stroke();
  }
}

/** Draws a line, arrow or geometric shape from start to end. */
export function drawShape(ctx, tool, start, end, options = {}) {
  const {
    color = '#111827',
    secondary = '#ffffff',
    size = 8,
    opacity = 1,
    style = 'outline',
    cornerRadius = 0,
    shift = false,
  } = options;
  const alpha = Math.max(0, Math.min(1, Number(opacity)));
  if (alpha <= 0) return;
  let x1 = start.x;
  let y1 = start.y;
  let x2 = end.x;
  let y2 = end.y;
  const rawDx = x2 - x1;
  const rawDy = y2 - y1;

  if (shift && (tool === 'line' || tool === 'arrow')) {
    const length = Math.hypot(rawDx, rawDy);
    const angle = Math.round(Math.atan2(rawDy, rawDx) / (Math.PI / 4)) * (Math.PI / 4);
    x2 = x1 + Math.cos(angle) * length;
    y2 = y1 + Math.sin(angle) * length;
  } else if (shift) {
    const side = Math.max(Math.abs(rawDx), Math.abs(rawDy));
    x2 = x1 + (rawDx < 0 ? -side : side);
    y2 = y1 + (rawDy < 0 ? -side : side);
  }

  const dx = x2 - x1;
  const dy = y2 - y1;
  const left = Math.min(x1, x2);
  const top = Math.min(y1, y2);
  const width = Math.abs(dx);
  const height = Math.abs(dy);
  const lineWidth = Math.max(1, Number(size) || 1);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (tool === 'line') {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (tool === 'arrow') {
    const distance = Math.hypot(dx, dy);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    if (distance > 2) {
      const angle = Math.atan2(dy, dx);
      const head = Math.min(distance * 0.5, Math.max(lineWidth * 3.4, 18));
      const spread = 0.48;
      const ax = x2 - Math.cos(angle - spread) * head;
      const ay = y2 - Math.sin(angle - spread) * head;
      const bx = x2 - Math.cos(angle + spread) * head;
      const by = y2 - Math.sin(angle + spread) * head;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (tool === 'rect') {
    ctx.beginPath();
    roundedRectPath(ctx, left, top, width, height, Number(cornerRadius) || 0);
    paintShape(ctx, style, color, secondary, lineWidth);
    ctx.restore();
    return;
  }

  if (tool === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(left + width / 2, top + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
    paintShape(ctx, style, color, secondary, lineWidth);
    ctx.restore();
    return;
  }

  if (tool === 'triangle') {
    ctx.beginPath();
    ctx.moveTo(left + width / 2, top);
    ctx.lineTo(left + width, top + height);
    ctx.lineTo(left, top + height);
    ctx.closePath();
    paintShape(ctx, style, color, secondary, lineWidth);
    ctx.restore();
    return;
  }

  if (tool === 'diamond') {
    ctx.beginPath();
    ctx.moveTo(left + width / 2, top);
    ctx.lineTo(left + width, top + height / 2);
    ctx.lineTo(left + width / 2, top + height);
    ctx.lineTo(left, top + height / 2);
    ctx.closePath();
    paintShape(ctx, style, color, secondary, lineWidth);
    ctx.restore();
    return;
  }

  if (tool === 'star') {
    const cx = left + width / 2;
    const cy = top + height / 2;
    const rx = width / 2;
    const ry = height / 2;
    ctx.beginPath();
    for (let index = 0; index < 10; index += 1) {
      const radius = index % 2 === 0 ? 1 : 0.42;
      const angle = -Math.PI / 2 + (index * Math.PI) / 5;
      const px = cx + Math.cos(angle) * rx * radius;
      const py = cy + Math.sin(angle) * ry * radius;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    paintShape(ctx, style, color, secondary, lineWidth);
    ctx.restore();
    return;
  }

  ctx.restore();
}

function wrapTextLines(ctx, text, maxWidth) {
  const paragraphs = String(text || '').replace(/\r/g, '').split('\n');
  const lines = [];
  paragraphs.forEach((paragraph) => {
    if (!paragraph.trim()) {
      lines.push('');
      return;
    }
    const words = paragraph.split(/\s+/);
    let current = '';
    words.forEach((word) => {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !current) {
        if (ctx.measureText(candidate).width > maxWidth && !current) {
          // Break a very long single word character by character.
          let piece = '';
          for (const char of word) {
            const next = piece + char;
            if (piece && ctx.measureText(next).width > maxWidth) {
              lines.push(piece);
              piece = char;
            } else {
              piece = next;
            }
          }
          current = piece;
        } else {
          current = candidate;
        }
      } else {
        lines.push(current);
        current = word;
      }
    });
    if (current) lines.push(current);
  });
  return lines.length ? lines : [''];
}

export function drawTextOnCanvas(ctx, text, x, y, options = {}) {
  const {
    fontFamily = EDITOR_FONTS[0].value,
    fontSize = 48,
    color = '#111827',
    bold = false,
    italic = false,
    align = 'left',
    opacity = 1,
    lineHeight = 1.25,
  } = options;
  const safeSize = Math.max(8, Number(fontSize) || 48);
  const alpha = Math.max(0, Math.min(1, Number(opacity)));
  const content = String(text || '');
  if (!content.trim() || alpha <= 0) return { lines: [], width: 0, height: 0 };

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  ctx.textAlign = align === 'center' ? 'center' : align === 'right' ? 'right' : 'left';
  ctx.font = `${italic ? 'italic ' : ''}${bold ? '700' : '400'} ${safeSize}px ${fontFamily}`;

  const margin = 16;
  let available;
  if (align === 'left') available = ctx.canvas.width - x - margin;
  else if (align === 'right') available = x - margin;
  else available = Math.min(x, ctx.canvas.width - x) * 2 - margin;
  available = Math.max(safeSize * 2, available);

  const lines = wrapTextLines(ctx, content, available);
  const lineStep = safeSize * lineHeight;
  lines.forEach((line, index) => {
    ctx.fillText(line, x, y + index * lineStep);
  });
  ctx.restore();

  const width = lines.reduce((max, line) => Math.max(max, ctx.measureText(line).width), 0);
  return { lines, width, height: lines.length * lineStep };
}

/**
 * Scanline flood fill with tolerance. Works on transparent and opaque pixels.
 */
export function floodFillCanvas(canvas, x, y, options = {}) {
  const { color = '#111827', tolerance = 32, opacity = 100 } = options;
  const width = canvas.width;
  const height = canvas.height;
  const sx = Math.floor(x);
  const sy = Math.floor(y);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return false;

  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const startIndex = (sy * width + sx) * 4;
  const target = [data[startIndex], data[startIndex + 1], data[startIndex + 2], data[startIndex + 3]];
  const fill = hexToRgb(color);
  const fillAlpha = Math.round(Math.max(0, Math.min(100, Number(opacity) || 0)) * 2.55);
  const tol = Math.max(0, Math.min(255, Number(tolerance) || 0));
  const targetTransparent = target[3] <= 8;

  const matches = (pixelIndex) => {
    const offset = pixelIndex * 4;
    const alpha = data[offset + 3];
    if (targetTransparent) return alpha <= Math.max(8, tol);
    return (
      Math.abs(data[offset] - target[0]) <= tol &&
      Math.abs(data[offset + 1] - target[1]) <= tol &&
      Math.abs(data[offset + 2] - target[2]) <= tol &&
      Math.abs(alpha - target[3]) <= tol
    );
  };

  const paint = (pixelIndex) => {
    const offset = pixelIndex * 4;
    if (fillAlpha >= 250) {
      data[offset] = fill.r;
      data[offset + 1] = fill.g;
      data[offset + 2] = fill.b;
      data[offset + 3] = Math.max(targetTransparent ? 0 : target[3], 255);
    } else {
      const ratio = fillAlpha / 255;
      data[offset] = Math.round(data[offset] * (1 - ratio) + fill.r * ratio);
      data[offset + 1] = Math.round(data[offset + 1] * (1 - ratio) + fill.g * ratio);
      data[offset + 2] = Math.round(data[offset + 2] * (1 - ratio) + fill.b * ratio);
      data[offset + 3] = Math.max(data[offset + 3], fillAlpha);
    }
  };

  if (!matches(sy * width + sx)) return false;
  if (!targetTransparent && fillAlpha >= 250) {
    if (
      Math.abs(target[0] - fill.r) <= 1 &&
      Math.abs(target[1] - fill.g) <= 1 &&
      Math.abs(target[2] - fill.b) <= 1 &&
      target[3] === 255
    ) {
      return false;
    }
  }

  const visited = new Uint8Array(width * height);
  const stack = [[sx, sy]];

  while (stack.length) {
    const [px, py] = stack.pop();
    if (py < 0 || py >= height) continue;
    const row = py * width;
    let left = px;
    while (left >= 0) {
      const index = row + left;
      if (visited[index] || !matches(index)) break;
      left -= 1;
    }
    left += 1;
    let spanAbove = false;
    let spanBelow = false;
    let cursor = left;
    while (cursor < width) {
      const index = row + cursor;
      if (visited[index] || !matches(index)) break;
      visited[index] = 1;
      paint(index);
      if (py > 0) {
        const above = (py - 1) * width + cursor;
        const canFill = !visited[above] && matches(above);
        if (canFill && !spanAbove) {
          stack.push([cursor, py - 1]);
          spanAbove = true;
        } else if (!canFill) {
          spanAbove = false;
        }
      }
      if (py < height - 1) {
        const below = (py + 1) * width + cursor;
        const canFill = !visited[below] && matches(below);
        if (canFill && !spanBelow) {
          stack.push([cursor, py + 1]);
          spanBelow = true;
        } else if (!canFill) {
          spanBelow = false;
        }
      }
      cursor += 1;
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return true;
}

export function drawGradientOnCanvas(ctx, start, end, options = {}) {
  const { color = '#111827', secondary = '#ffffff', opacity = 1, mode = 'secondary' } = options;
  const alpha = Math.max(0, Math.min(1, Number(opacity)));
  if (alpha <= 0) return;
  const x2 = Math.abs(end.x - start.x) + Math.abs(end.y - start.y) < 0.01 ? start.x + 1 : end.x;
  const y2 = Math.abs(end.x - start.x) + Math.abs(end.y - start.y) < 0.01 ? start.y : end.y;
  let endColor = secondary;
  if (mode === 'transparent') endColor = rgbaString(color, 0);
  else if (mode === 'white') endColor = '#ffffff';
  else if (mode === 'black') endColor = '#000000';
  const gradient = ctx.createLinearGradient(start.x, start.y, x2, y2);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, endColor);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

export function cropCanvasRegion(canvas, rect) {
  const sx = Math.round(clamp(rect.x, 0, canvas.width - 1, 0));
  const sy = Math.round(clamp(rect.y, 0, canvas.height - 1, 0));
  const sw = Math.round(clamp(rect.width, 1, canvas.width - sx, 1));
  const sh = Math.round(clamp(rect.height, 1, canvas.height - sy, 1));
  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  }
  return out;
}

export function rotateCanvas(canvas, degrees) {
  const normalized = ((Math.round((Number(degrees) || 0) / 90) * 90) % 360 + 360) % 360;
  if (normalized === 0) return copyCanvas(canvas);
  const quarter = normalized === 90 || normalized === 270;
  const out = document.createElement('canvas');
  out.width = quarter ? canvas.height : canvas.width;
  out.height = quarter ? canvas.width : canvas.height;
  const ctx = out.getContext('2d');
  if (!ctx) return copyCanvas(canvas);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((normalized * Math.PI) / 180);
  ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
  return out;
}

export function flipCanvas(canvas, axis = 'h') {
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext('2d');
  if (!ctx) return copyCanvas(canvas);
  ctx.translate(axis === 'h' ? out.width : 0, axis === 'v' ? out.height : 0);
  ctx.scale(axis === 'h' ? -1 : 1, axis === 'v' ? -1 : 1);
  ctx.drawImage(canvas, 0, 0);
  return out;
}

export function resizeCanvasTo(canvas, width, height) {
  const safeWidth = Math.round(clamp(width, EDITOR_MIN_DIMENSION, EDITOR_MAX_RESIZE, canvas.width));
  const safeHeight = Math.round(clamp(height, EDITOR_MIN_DIMENSION, EDITOR_MAX_RESIZE, canvas.height));
  const out = document.createElement('canvas');
  out.width = safeWidth;
  out.height = safeHeight;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, safeWidth, safeHeight);
  }
  return out;
}

export function placeCanvasOnPage(canvas, pageWidth, pageHeight, background = '#ffffff') {
  const out = createBlankCanvas(pageWidth, pageHeight, background);
  const ctx = out.getContext('2d');
  if (!ctx) return out;
  const scale = Math.min(out.width / canvas.width, out.height / canvas.height);
  const drawWidth = canvas.width * scale;
  const drawHeight = canvas.height * scale;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    canvas,
    (out.width - drawWidth) / 2,
    (out.height - drawHeight) / 2,
    drawWidth,
    drawHeight,
  );
  return out;
}

export function resolveEditorPage(canvas, paperKey = 'A4', orientation = 'auto') {
  const safeKey = PAPER_SIZES[paperKey] ? paperKey : 'A4';
  const info = PAPER_SIZES[safeKey];
  const portrait =
    orientation === 'portrait'
      ? true
      : orientation === 'landscape'
        ? false
        : canvas.width <= canvas.height;
  const widthMm = portrait ? info.widthMm : info.heightMm;
  const heightMm = portrait ? info.heightMm : info.widthMm;
  return {
    paperKey: safeKey,
    label: info.label,
    widthMm,
    heightMm,
    orientation: portrait ? 'portrait' : 'landscape',
    pageCss: `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }`,
  };
}

export async function buildPdfFromCanvas(canvas, options = {}) {
  const { paperKey = 'A4', orientation = 'auto', quality = 0.95 } = options;
  const page = resolveEditorPage(canvas, paperKey, orientation);
  const flat = flattenCanvas(canvas, '#ffffff');
  const dataUrl = flat.toDataURL('image/jpeg', Math.max(0.5, Math.min(1, Number(quality) || 0.95)));
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({
    orientation: page.widthMm >= page.heightMm ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [page.widthMm, page.heightMm],
    compress: true,
  });
  const scale = Math.min(page.widthMm / flat.width, page.heightMm / flat.height);
  const drawWidth = flat.width * scale;
  const drawHeight = flat.height * scale;
  pdf.addImage(
    dataUrl,
    'JPEG',
    (page.widthMm - drawWidth) / 2,
    (page.heightMm - drawHeight) / 2,
    drawWidth,
    drawHeight,
    undefined,
    'FAST',
  );
  return { blob: pdf.output('blob'), page };
}
