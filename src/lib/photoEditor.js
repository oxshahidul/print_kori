/**
 * High-resolution photo editing helpers.
 *
 * Adjustments are baked into a full-resolution canvas copy before printing so
 * the saved photo stays untouched and the printed sheet (browser or computer
 * printer bridge) always matches the live preview. Neutral edits return the
 * original blob untouched — originals are never downscaled unless the photo
 * is larger than the high-resolution editing limit.
 */

export const MAX_EDIT_DIMENSION = 6000;
export const MAX_EDIT_PIXELS = 24_000_000; // ~24 MP keeps huge phone photos smooth on mobile

/**
 * One-tap looks. Every preset is a CSS filter string so the live preview and
 * the baked high-resolution canvas copy use exactly the same recipe.
 */
export const PHOTO_FILTERS = [
  { key: 'original', label: 'Original', css: 'none' },
  { key: 'vivid', label: 'Vivid', css: 'saturate(1.25) contrast(1.06)' },
  { key: 'soft', label: 'Soft', css: 'brightness(1.04) contrast(0.94) saturate(0.96)' },
  { key: 'warm', label: 'Warm', css: 'sepia(0.22) saturate(1.16) brightness(1.03)' },
  { key: 'cool', label: 'Cool', css: 'hue-rotate(8deg) saturate(1.12) brightness(1.02)' },
  { key: 'bright', label: 'Bright', css: 'brightness(1.12) contrast(1.03)' },
  { key: 'dramatic', label: 'Dramatic', css: 'contrast(1.18) saturate(0.92) brightness(0.98)' },
  { key: 'fade', label: 'Fade', css: 'contrast(0.88) brightness(1.06) saturate(0.8)' },
  { key: 'sepia', label: 'Sepia', css: 'sepia(0.85) saturate(1.1)' },
  { key: 'mono', label: 'Mono', css: 'grayscale(1) contrast(1.04)' },
];

const FILTER_KEYS = new Set(PHOTO_FILTERS.map((item) => item.key));

export function normalizePhotoFilter(value) {
  const key = String(value || 'original').toLowerCase();
  return FILTER_KEYS.has(key) ? key : 'original';
}

export function photoFilterCss(value) {
  const key = normalizePhotoFilter(value);
  return PHOTO_FILTERS.find((item) => item.key === key)?.css || 'none';
}

export const DEFAULT_PHOTO_EDITS = {
  rotation: 0,
  flipH: false,
  flipV: false,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  filter: 'original',
};

export function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

export function normalizeRotation(value) {
  const number = Number(value) || 0;
  return ((Math.round(number / 90) * 90) % 360 + 360) % 360;
}

export function normalizePhotoEdits(input = {}) {
  return {
    rotation: normalizeRotation(input.rotation),
    flipH: Boolean(input.flipH),
    flipV: Boolean(input.flipV),
    brightness: Math.round(clampNumber(input.brightness, 50, 150, 100)),
    contrast: Math.round(clampNumber(input.contrast, 50, 150, 100)),
    saturation: Math.round(clampNumber(input.saturation, 0, 200, 100)),
    filter: normalizePhotoFilter(input.filter),
  };
}

export function hasGeometryEdits(edits) {
  const safe = normalizePhotoEdits(edits);
  return safe.rotation !== 0 || safe.flipH || safe.flipV;
}

export function hasToneEdits(edits, colorMode = 'color') {
  const safe = normalizePhotoEdits(edits);
  return (
    colorMode === 'bw' ||
    safe.brightness !== 100 ||
    safe.contrast !== 100 ||
    safe.saturation !== 100 ||
    safe.filter !== 'original'
  );
}

export function hasAnyPhotoEdits(edits, colorMode = 'color') {
  return hasGeometryEdits(edits) || hasToneEdits(edits, colorMode);
}

/**
 * CSS filter string used for instant live previews. The same adjustments are
 * applied on a canvas at print resolution.
 */
export function editsCssFilter(edits, colorMode = 'color') {
  const safe = normalizePhotoEdits(edits);
  const parts = [];
  const preset = photoFilterCss(safe.filter);
  if (preset !== 'none') parts.push(preset);
  if (colorMode === 'bw') parts.push('grayscale(1)');
  if (safe.brightness !== 100) parts.push(`brightness(${safe.brightness / 100})`);
  if (safe.contrast !== 100) parts.push(`contrast(${safe.contrast / 100})`);
  if (safe.saturation !== 100 && colorMode !== 'bw') {
    parts.push(`saturate(${safe.saturation / 100})`);
  }
  return parts.length ? parts.join(' ') : 'none';
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('This photo could not be loaded for editing.'));
    image.src = src;
  });
}

function canvasToBlob(canvas, mime = 'image/jpeg', quality = 0.95) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not prepare the edited photo. Try a smaller image.'));
      },
      mime,
      quality,
    );
  });
}

function outputMime(originalType) {
  const type = String(originalType || '').toLowerCase();
  if (type === 'image/png') return 'image/png';
  return 'image/jpeg';
}

function targetScale(width, height) {
  let scale = 1;
  const longest = Math.max(width, height);
  if (longest > MAX_EDIT_DIMENSION) scale = Math.min(scale, MAX_EDIT_DIMENSION / longest);
  const pixels = width * height;
  if (pixels * scale * scale > MAX_EDIT_PIXELS) {
    scale = Math.min(scale, Math.sqrt(MAX_EDIT_PIXELS / pixels));
  }
  return scale;
}

/**
 * Renders geometry-only edits (rotation / flips) at full resolution. Used for
 * the live preview source; tone adjustments stay as a fast CSS filter.
 */
export async function renderPhotoGeometry(blob, edits = {}) {
  if (!blob) throw new Error('Photo is missing.');
  const safe = normalizePhotoEdits(edits);
  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = await loadImage(objectUrl);
    const sourceWidth = image.naturalWidth || image.width;
    const sourceHeight = image.naturalHeight || image.height;
    if (!sourceWidth || !sourceHeight) throw new Error('The photo has no readable dimensions.');

    const quarterTurn = safe.rotation === 90 || safe.rotation === 270;
    const width = quarterTurn ? sourceHeight : sourceWidth;
    const height = quarterTurn ? sourceWidth : sourceHeight;

    if (!hasGeometryEdits(safe)) {
      return { blob, width, height, changed: false };
    }

    const scale = targetScale(width, height);
    const outputWidth = Math.max(1, Math.round(width * scale));
    const outputHeight = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = outputWidth;
    canvas.height = outputHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot edit photos.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outputWidth, outputHeight);
    ctx.translate(outputWidth / 2, outputHeight / 2);
    ctx.scale(safe.flipH ? -1 : 1, safe.flipV ? -1 : 1);
    ctx.rotate((safe.rotation * Math.PI) / 180);
    // Drawing the source centred and unrotated fills the swapped canvas after
    // the 90° / 270° rotation because contain = cover for the same scale.
    const baseWidth = sourceWidth * scale;
    const baseHeight = sourceHeight * scale;
    ctx.drawImage(image, -baseWidth / 2, -baseHeight / 2, baseWidth, baseHeight);
    const outputBlob = await canvasToBlob(canvas, outputMime(blob.type), 0.96);
    return { blob: outputBlob, width: outputWidth, height: outputHeight, changed: true };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Bakes rotation, flips, tone adjustments and B&W into a high-resolution blob
 * for printing. Returns the original blob when nothing changed.
 */
export async function renderEditedPhoto(blob, editsInput = {}, colorMode = 'color') {
  if (!blob) throw new Error('Photo is missing.');
  const edits = normalizePhotoEdits(editsInput);
  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = await loadImage(objectUrl);
    const sourceWidth = image.naturalWidth || image.width;
    const sourceHeight = image.naturalHeight || image.height;
    if (!sourceWidth || !sourceHeight) throw new Error('The photo has no readable dimensions.');

    const quarterTurn = edits.rotation === 90 || edits.rotation === 270;
    const orientedWidth = quarterTurn ? sourceHeight : sourceWidth;
    const orientedHeight = quarterTurn ? sourceWidth : sourceHeight;

    if (!hasAnyPhotoEdits(edits, colorMode)) {
      return { blob, width: sourceWidth, height: sourceHeight, changed: false };
    }

    const scale = targetScale(orientedWidth, orientedHeight);
    const outputWidth = Math.max(1, Math.round(orientedWidth * scale));
    const outputHeight = Math.max(1, Math.round(orientedHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = outputWidth;
    canvas.height = outputHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot edit photos.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outputWidth, outputHeight);

    const filterParts = [];
    const preset = photoFilterCss(edits.filter);
    if (preset !== 'none') filterParts.push(preset);
    if (colorMode === 'bw') filterParts.push('grayscale(100%)');
    if (edits.brightness !== 100) filterParts.push(`brightness(${edits.brightness}%)`);
    if (edits.contrast !== 100) filterParts.push(`contrast(${edits.contrast}%)`);
    if (edits.saturation !== 100 && colorMode !== 'bw') {
      filterParts.push(`saturate(${edits.saturation}%)`);
    }
    if (filterParts.length && 'filter' in ctx) ctx.filter = filterParts.join(' ');

    ctx.translate(outputWidth / 2, outputHeight / 2);
    ctx.scale(edits.flipH ? -1 : 1, edits.flipV ? -1 : 1);
    ctx.rotate((edits.rotation * Math.PI) / 180);
    const drawScale = Math.max(outputWidth / orientedWidth, outputHeight / orientedHeight);
    const baseWidth = sourceWidth * drawScale;
    const baseHeight = sourceHeight * drawScale;
    ctx.drawImage(image, -baseWidth / 2, -baseHeight / 2, baseWidth, baseHeight);

    const outputBlob = await canvasToBlob(canvas, outputMime(blob.type), 0.95);
    return {
      blob: outputBlob,
      width: outputWidth,
      height: outputHeight,
      changed: true,
      filterApplied: filterParts.length > 0,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Loads a photo blob and returns a data URL plus its natural dimensions. */
export async function photoBlobInfo(blob) {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = await loadImage(objectUrl);
    return { width: image.naturalWidth || image.width, height: image.naturalHeight || image.height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Suggests gentle tone corrections from a small downscaled copy of the photo.
 * The values are deliberately conservative so faces keep their natural look.
 */
export async function suggestAutoEnhance(blob) {
  if (!blob) throw new Error('Photo is missing.');
  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = await loadImage(objectUrl);
    const sourceWidth = image.naturalWidth || image.width;
    const sourceHeight = image.naturalHeight || image.height;
    if (!sourceWidth || !sourceHeight) throw new Error('The photo has no readable dimensions.');
    const sampleWidth = Math.max(1, Math.min(240, sourceWidth));
    const sampleHeight = Math.max(1, Math.round((sourceHeight / sourceWidth) * sampleWidth));
    const canvas = document.createElement('canvas');
    canvas.width = sampleWidth;
    canvas.height = sampleHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('This browser cannot analyse photos.');
    ctx.drawImage(image, 0, 0, sampleWidth, sampleHeight);
    const { data } = ctx.getImageData(0, 0, sampleWidth, sampleHeight);
    let lumaSum = 0;
    let lumaSquareSum = 0;
    let saturationSum = 0;
    let pixels = 0;
    for (let index = 0; index < data.length; index += 4) {
      const r = data[index] / 255;
      const g = data[index + 1] / 255;
      const b = data[index + 2] / 255;
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      lumaSum += luma;
      lumaSquareSum += luma * luma;
      saturationSum += max === 0 ? 0 : (max - min) / max;
      pixels += 1;
    }
    if (!pixels) return { brightness: 100, contrast: 100, saturation: 100 };
    const mean = lumaSum / pixels;
    const variance = Math.max(0, lumaSquareSum / pixels - mean * mean);
    const deviation = Math.sqrt(variance);
    const saturation = saturationSum / pixels;
    const brightness = Math.round(
      clampNumber(100 + (0.48 - mean) * 90, 90, 118, 100),
    );
    const contrast = Math.round(
      clampNumber(100 + (0.22 - deviation) * 90, 92, 118, 100),
    );
    const saturate = Math.round(
      clampNumber(100 + (0.28 - saturation) * 55, 88, 124, 100),
    );
    return { brightness, contrast, saturation: saturate };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
