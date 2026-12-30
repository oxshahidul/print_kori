import { randomBytes, bytesToHex } from '@noble/hashes/utils';
import { isMixedPhotoOrder, orderMixItems } from './mixPhoto';

export const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

export const DEFAULT_PHOTO_PRICING = {
  passportSheet: 60,
  stampSheet: 50,
  passportSheetA4: 120,
  stampSheetA4: 100,
  r4: 15,
  r5: 25,
  r6: 35,
  r8: 60,
  a4: 40,
  a3: 80,
};

export const DEFAULT_PRICING = {
  currency: '৳',
  a4bw: 2,
  a4color: 10,
  a3bw: 5,
  a3color: 20,
  duplexDiscount: 5,
  photo: { ...DEFAULT_PHOTO_PRICING },
};

/**
 * Full paper-size catalogue in portrait millimetres. `kind` is the Windows
 * DMPAPER id used by the local print bridge; `alias` is SumatraPDF's paper name.
 * Any size other than A3 is billed at the A4 rate (per printed side).
 */
export const PAPER_SIZES = {
  A4: {
    label: 'A4',
    dimensions: '210 × 297 mm',
    widthMm: 210,
    heightMm: 297,
    kind: 9,
    alias: 'A4',
  },
  A3: {
    label: 'A3',
    dimensions: '297 × 420 mm',
    widthMm: 297,
    heightMm: 420,
    kind: 8,
    alias: 'A3',
  },
  A5: {
    label: 'A5',
    dimensions: '148 × 210 mm',
    widthMm: 148,
    heightMm: 210,
    kind: 11,
    alias: 'A5',
  },
  A6: {
    label: 'A6',
    dimensions: '105 × 148 mm',
    widthMm: 105,
    heightMm: 148,
    kind: 70,
    alias: 'A6',
  },
  B4: {
    label: 'B4',
    dimensions: '250 × 353 mm',
    widthMm: 250,
    heightMm: 353,
    kind: 12,
    alias: 'B4',
  },
  B5: {
    label: 'B5',
    dimensions: '176 × 250 mm',
    widthMm: 176,
    heightMm: 250,
    kind: 13,
    alias: 'B5',
  },
  Letter: {
    label: 'Letter',
    dimensions: '8.5 × 11 in · 216 × 279 mm',
    widthMm: 215.9,
    heightMm: 279.4,
    kind: 1,
    alias: 'Letter',
  },
  Legal: {
    label: 'Legal',
    dimensions: '8.5 × 14 in · 216 × 356 mm',
    widthMm: 215.9,
    heightMm: 355.6,
    kind: 5,
    alias: 'Legal',
  },
  Executive: {
    label: 'Executive',
    dimensions: '7.25 × 10.5 in · 184 × 267 mm',
    widthMm: 184.15,
    heightMm: 266.7,
    kind: 7,
    alias: 'Executive',
  },
  Tabloid: {
    label: 'Tabloid',
    dimensions: '11 × 17 in · 279 × 432 mm',
    widthMm: 279.4,
    heightMm: 431.8,
    kind: 3,
    alias: 'Tabloid',
  },
  Statement: {
    label: 'Statement',
    dimensions: '5.5 × 8.5 in · 140 × 216 mm',
    widthMm: 139.7,
    heightMm: 215.9,
    kind: 6,
    alias: 'Statement',
  },
  Folio: {
    label: 'Folio',
    dimensions: '8.5 × 13 in · 216 × 330 mm',
    widthMm: 215.9,
    heightMm: 330.2,
    kind: 14,
    alias: 'Folio',
  },
  '4R': {
    label: '4R',
    dimensions: '4 × 6 in · 102 × 152 mm',
    widthMm: 102,
    heightMm: 152,
    match: /(^|[^0-9])(4\s*[x×]\s*6|10\s*[x×]\s*15|102\s*[x×]\s*152|4r)([^0-9]|$)/i,
  },
  '5R': {
    label: '5R',
    dimensions: '5 × 7 in · 127 × 178 mm',
    widthMm: 127,
    heightMm: 178,
    match: /(^|[^0-9])(5\s*[x×]\s*7|13\s*[x×]\s*18|127\s*[x×]\s*178|5r)([^0-9]|$)/i,
  },
  '6R': {
    label: '6R',
    dimensions: '6 × 8 in · 152 × 203 mm',
    widthMm: 152,
    heightMm: 203,
    match: /(^|[^0-9])(6\s*[x×]\s*8|15\s*[x×]\s*20|152\s*[x×]\s*203|6r)([^0-9]|$)/i,
  },
  '8R': {
    label: '8R',
    dimensions: '8 × 10 in · 203 × 254 mm',
    widthMm: 203,
    heightMm: 254,
    match: /(^|[^0-9])(8\s*[x×]\s*10|20\s*[x×]\s*25|203\s*[x×]\s*254|8r)([^0-9]|$)/i,
  },
  '16K': {
    label: '16K',
    dimensions: '195 × 270 mm',
    widthMm: 195,
    heightMm: 270,
    kind: 93,
    alias: '16K',
  },
};

export const PAPER_SIZE_KEYS = Object.keys(PAPER_SIZES);

/** Paper choices offered by the certificate studio (large sheet sizes). */
export const CERTIFICATE_PAPER_KEYS = ['A4', 'A3', 'A5', 'B5', 'Letter', 'Legal'];

export const PRINT_PAPER_KEYS = PAPER_SIZE_KEYS;

export const COLOR_MODES = {
  bw: { label: 'Black & White', short: 'B&W' },
  color: { label: 'Colour', short: 'Colour' },
};

/**
 * Press / studio photo products. Sheet dimensions are in millimetres so the
 * preview, saved order and direct browser print all use the exact same layout.
 */
export const PHOTO_PRODUCTS = {
  passport: {
    key: 'passport',
    label: 'Passport size photo sheet',
    short: 'Passport (8 copies)',
    sizeLabel: '35 × 45 mm',
    detail: '35 × 45 mm · 8 copies on one 4R sheet',
    rateKey: 'passportSheet',
    sheetWidthMm: 152,
    sheetHeightMm: 102,
    cellWidthMm: 35,
    cellHeightMm: 45,
    cols: 4,
    rows: 2,
    copiesPerSheet: 8,
    paperLabel: '4R sheet · 6 × 4 in (landscape)',
    pressNote: 'Bangladesh passport size 35 × 45 mm',
  },
  stamp: {
    key: 'stamp',
    label: 'Stamp size photo sheet',
    short: 'Stamp (20 copies)',
    sizeLabel: '20 × 25 mm',
    detail: '20 × 25 mm · 20 copies on one 4R sheet',
    rateKey: 'stampSheet',
    sheetWidthMm: 152,
    sheetHeightMm: 102,
    cellWidthMm: 20,
    cellHeightMm: 25,
    cols: 5,
    rows: 4,
    copiesPerSheet: 20,
    paperLabel: '4R sheet · 6 × 4 in (landscape)',
    pressNote: 'Bangladesh stamp size 20 × 25 mm',
  },
  // LOCKED A4 layouts - do not recompute or auto-flip these grids.
  // Passport 35x45mm on A4 portrait (210x297) is exactly 6 cols x 6 rows = 36.
  passportA4: {
    key: 'passportA4',
    label: 'Passport size photo sheet (A4)',
    short: 'Passport A4 (36 copies)',
    sizeLabel: '35 × 45 mm',
    detail: '35 × 45 mm · 36 copies on one A4 sheet (6 × 6)',
    rateKey: 'passportSheetA4',
    sheetWidthMm: 210,
    sheetHeightMm: 297,
    cellWidthMm: 35,
    cellHeightMm: 45,
    cols: 6,
    rows: 6,
    copiesPerSheet: 36,
    paperLabel: 'A4 sheet · 210 × 297 mm (portrait)',
    pressNote: 'Bangladesh passport size 35 × 45 mm on A4 portrait',
  },
  stampA4: {
    key: 'stampA4',
    label: 'Stamp size photo sheet (A4)',
    short: 'Stamp A4 (110 copies)',
    sizeLabel: '20 × 25 mm',
    detail: '20 × 25 mm · 110 copies on one A4 sheet (10 × 11)',
    rateKey: 'stampSheetA4',
    sheetWidthMm: 210,
    sheetHeightMm: 297,
    cellWidthMm: 20,
    cellHeightMm: 25,
    cols: 10,
    rows: 11,
    copiesPerSheet: 110,
    paperLabel: 'A4 sheet · 210 × 297 mm (portrait)',
    pressNote: 'Bangladesh stamp size 20 × 25 mm on A4 portrait',
  },
  r4: {
    key: 'r4',
    label: '4R photo print',
    short: '4R print',
    sizeLabel: '4 × 6 in',
    detail: '4 × 6 in · 102 × 152 mm',
    rateKey: 'r4',
    sheetWidthMm: 102,
    sheetHeightMm: 152,
    cellWidthMm: 102,
    cellHeightMm: 152,
    cols: 1,
    rows: 1,
    copiesPerSheet: 1,
    paperLabel: '4R · 4 × 6 in (102 × 152 mm)',
    pressNote: 'Classic postcard / studio print',
  },
  r5: {
    key: 'r5',
    label: '5R photo print',
    short: '5R print',
    sizeLabel: '5 × 7 in',
    detail: '5 × 7 in · 127 × 178 mm',
    rateKey: 'r5',
    sheetWidthMm: 127,
    sheetHeightMm: 178,
    cellWidthMm: 127,
    cellHeightMm: 178,
    cols: 1,
    rows: 1,
    copiesPerSheet: 1,
    paperLabel: '5R · 5 × 7 in (127 × 178 mm)',
    pressNote: 'Large studio portrait print',
  },
  r6: {
    key: 'r6',
    label: '6R photo print',
    short: '6R print',
    sizeLabel: '6 × 8 in',
    detail: '6 × 8 in · 152 × 203 mm',
    rateKey: 'r6',
    sheetWidthMm: 152,
    sheetHeightMm: 203,
    cellWidthMm: 152,
    cellHeightMm: 203,
    cols: 1,
    rows: 1,
    copiesPerSheet: 1,
    paperLabel: '6R · 6 × 8 in (152 × 203 mm)',
    pressNote: 'Enlarged photo print',
  },
  r8: {
    key: 'r8',
    label: '8R photo print',
    short: '8R print',
    sizeLabel: '8 × 10 in',
    detail: '8 × 10 in · 203 × 254 mm',
    rateKey: 'r8',
    sheetWidthMm: 203,
    sheetHeightMm: 254,
    cellWidthMm: 203,
    cellHeightMm: 254,
    cols: 1,
    rows: 1,
    copiesPerSheet: 1,
    paperLabel: '8R · 8 × 10 in (203 × 254 mm)',
    pressNote: 'Frame-size enlargement',
  },
  a4: {
    key: 'a4',
    label: 'A4 photo print',
    short: 'A4 photo',
    sizeLabel: 'A4 · 210 × 297 mm',
    detail: 'Full-page photo on A4 · 210 × 297 mm',
    rateKey: 'a4',
    sheetWidthMm: 210,
    sheetHeightMm: 297,
    cellWidthMm: 210,
    cellHeightMm: 297,
    cols: 1,
    rows: 1,
    copiesPerSheet: 1,
    paperLabel: 'A4 · 210 × 297 mm',
    pressNote: 'Full-bleed style A4 photo sheet',
  },
  a3: {
    key: 'a3',
    label: 'A3 photo print',
    short: 'A3 photo',
    sizeLabel: 'A3 · 297 × 420 mm',
    detail: 'Full-page photo on A3 · 297 × 420 mm',
    rateKey: 'a3',
    sheetWidthMm: 297,
    sheetHeightMm: 420,
    cellWidthMm: 297,
    cellHeightMm: 420,
    cols: 1,
    rows: 1,
    copiesPerSheet: 1,
    paperLabel: 'A3 · 297 × 420 mm',
    pressNote: 'Large poster-style photo print',
  },
};

export const PHOTO_PRODUCT_KEYS = Object.keys(PHOTO_PRODUCTS);

/**
 * Photo sheets available for custom-size photo layouts. Dimensions are the
 * sheet's portrait orientation in millimetres; the layout picks whichever
 * orientation (portrait or landscape) fits more photos of the custom size.
 */
export const PHOTO_CUSTOM_SHEETS = {
  r4: {
    key: 'r4',
    label: '4R',
    widthMm: 102,
    heightMm: 152,
    rateKey: 'r4',
    paperLabel: '4 × 6 in · 102 × 152 mm',
  },
  r5: {
    key: 'r5',
    label: '5R',
    widthMm: 127,
    heightMm: 178,
    rateKey: 'r5',
    paperLabel: '5 × 7 in · 127 × 178 mm',
  },
  r6: {
    key: 'r6',
    label: '6R',
    widthMm: 152,
    heightMm: 203,
    rateKey: 'r6',
    paperLabel: '6 × 8 in · 152 × 203 mm',
  },
  r8: {
    key: 'r8',
    label: '8R',
    widthMm: 203,
    heightMm: 254,
    rateKey: 'r8',
    paperLabel: '8 × 10 in · 203 × 254 mm',
  },
  a4: {
    key: 'a4',
    label: 'A4',
    widthMm: 210,
    heightMm: 297,
    rateKey: 'a4',
    paperLabel: '210 × 297 mm',
  },
  a3: {
    key: 'a3',
    label: 'A3',
    widthMm: 297,
    heightMm: 420,
    rateKey: 'a3',
    paperLabel: '297 × 420 mm',
  },
};

export const PHOTO_CUSTOM_SHEET_KEYS = Object.keys(PHOTO_CUSTOM_SHEETS);
export const MAX_PHOTOS_PER_SHEET = 100;

const PHOTO_SHEET_BY_PRODUCT = {
  passport: 'r4',
  stamp: 'r4',
  passportA4: 'a4',
  stampA4: 'a4',
  r4: 'r4',
  r5: 'r5',
  r6: 'r6',
  r8: 'r8',
  a4: 'a4',
  a3: 'a3',
};

export function clampPhotoDimension(value, fallback = 35, axis = 'width') {
  const number = Number(value);
  const min = 10;
  const max = axis === 'height' ? 500 : 400;
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number * 10) / 10));
}

function clampPerSheet(value, max) {
  const number = Math.floor(Number(value));
  if (!Number.isFinite(number) || number < 1) return max;
  return Math.min(max, number);
}

function gridFit(sheetWidth, sheetHeight, cellWidth, cellHeight) {
  const cols = Math.floor((sheetWidth + 1e-6) / cellWidth);
  const rows = Math.floor((sheetHeight + 1e-6) / cellHeight);
  if (cols < 1 || rows < 1) return { cols: 0, rows: 0, count: 0 };
  return { cols, rows, count: cols * rows };
}

/**
 * Resolves any photo product (built-in or custom) against saved/current
 * options. Always returns the exact sheet size, grid and rate key so the
 * preview, saved order and print job stay identical.
 */
export function resolvePhotoProduct(productKey = 'passport', options = {}) {
  const key = String(productKey || 'passport');
  if (key !== 'custom' && PHOTO_PRODUCTS[key]) {
    const base = PHOTO_PRODUCTS[key];
    const maxPerSheet = Math.max(1, base.cols * base.rows);
    return {
      ...base,
      valid: true,
      custom: false,
      isCustom: false,
      maxPerSheet,
      perSheet: clampPerSheet(options?.perSheet, maxPerSheet),
      defaultPerSheet: maxPerSheet,
      sheetKey: PHOTO_SHEET_BY_PRODUCT[key] || 'r4',
    };
  }

  const sheetKey = PHOTO_CUSTOM_SHEETS[options?.sheetKey] ? options.sheetKey : 'r4';
  const sheet = PHOTO_CUSTOM_SHEETS[sheetKey];
  const cellWidthMm = clampPhotoDimension(options?.customWidthMm, 35, 'width');
  const cellHeightMm = clampPhotoDimension(options?.customHeightMm, 45, 'height');
  const portrait = gridFit(sheet.widthMm, sheet.heightMm, cellWidthMm, cellHeightMm);
  const landscape = gridFit(sheet.heightMm, sheet.widthMm, cellWidthMm, cellHeightMm);

  // A4 custom sheets are portrait-locked (210x297, never flipped to landscape),
  // so passport 35x45 stays a vertical 6x6 = 36 grid on every save/reprint.
  const useLandscape = sheetKey !== 'a4' && landscape.count > portrait.count;
  const chosen = useLandscape ? landscape : portrait;
  const sheetWidthMm = useLandscape ? sheet.heightMm : sheet.widthMm;
  const sheetHeightMm = useLandscape ? sheet.widthMm : sheet.heightMm;
  const maxCount = chosen.count;
  const valid = maxCount > 0 && maxCount <= MAX_PHOTOS_PER_SHEET;
  const maxPerSheet = valid ? maxCount : 1;
  const sizeText = `${formatPhotoMm(cellWidthMm)} × ${formatPhotoMm(cellHeightMm)} mm`;
  const invalidReason =
    maxCount <= 0
      ? `A ${sizeText} photo does not fit on a ${sheet.label} sheet (${sheet.paperLabel}). Make the photo smaller or choose a bigger sheet.`
      : maxCount > MAX_PHOTOS_PER_SHEET
        ? `A ${sizeText} photo would fit ${maxCount} times on a ${sheet.label} sheet. The press studio allows up to ${MAX_PHOTOS_PER_SHEET} photos per sheet — make the size larger or choose a smaller sheet.`
        : '';

  return {
    key: 'custom',
    custom: true,
    isCustom: true,
    label: 'Custom size photo sheet',
    short: `Custom ${formatPhotoMm(cellWidthMm)}×${formatPhotoMm(cellHeightMm)}`,
    sizeLabel: sizeText,
    detail: valid
      ? `${sizeText} · up to ${maxCount} photos on one ${sheet.label} sheet`
      : `${sizeText} on ${sheet.label} — adjust size or sheet`,
    rateKey: sheet.rateKey,
    sheetKey,
    sheetWidthMm,
    sheetHeightMm,
    cellWidthMm,
    cellHeightMm,
    cols: valid ? chosen.cols : 0,
    rows: valid ? chosen.rows : 0,
    copiesPerSheet: valid ? maxCount : 0,
    paperLabel: `${sheet.label} sheet · ${sheet.paperLabel}`,
    pressNote: `Custom photo size on ${sheet.label} paper`,
    valid,
    invalidReason,
    maxPerSheet,
    perSheet: valid ? clampPerSheet(options?.perSheet, maxPerSheet) : 0,
    defaultPerSheet: valid ? maxPerSheet : 1,
  };
}

export function formatPhotoMm(value) {
  const rounded = Math.round(Number(value) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace(/0$/, '');
}

/**
 * Works out how many photos go on each physical sheet. Total pieces are
 * converted into sheets (e.g. 10 photos at 8 per sheet = 8 + 2).
 * Legacy orders without `pieces` / `perSheet` keep repeating full sheets.
 */
export function photoSheetCounts(product, options = {}) {
  const maxPerSheet = Math.max(1, Number(product?.maxPerSheet) || 1);
  const perSheet = clampPerSheet(
    options?.perSheet !== undefined && options?.perSheet !== null && options?.perSheet !== ''
      ? options.perSheet
      : maxPerSheet,
    maxPerSheet,
  );
  const requestedPieces = Number(options?.pieces);
  let pieces;
  if (Number.isFinite(requestedPieces) && requestedPieces >= 1) {
    pieces = Math.min(999, Math.max(1, Math.floor(requestedPieces)));
  } else {
    const legacySheets = Math.min(999, Math.max(1, Math.floor(Number(options?.copies) || 1)));
    pieces = legacySheets * perSheet;
  }
  const counts = [];
  let remaining = pieces;
  while (remaining > 0) {
    const onSheet = Math.min(perSheet, remaining);
    counts.push(onSheet);
    remaining -= onSheet;
  }
  return counts.length ? counts : [Math.min(perSheet, 1)];
}

export const STATUS_META = {
  pending: {
    label: 'Pending',
    dot: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  },
  printing: {
    label: 'Printing',
    dot: 'bg-blue-500',
    badge: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  },
  completed: {
    label: 'Completed',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  },
  cancelled: {
    label: 'Cancelled',
    dot: 'bg-rose-500',
    badge: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  },
};

export const STATUS_ORDER = ['pending', 'printing', 'completed', 'cancelled'];

export function makeId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${bytesToHex(randomBytes(6))}`;
}

export function generateOrderNumber() {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const suffix = bytesToHex(randomBytes(2)).toUpperCase();
  return `MSP-${yy}${mm}${dd}-${suffix}`;
}

export function paperSizeInfo(paperSize) {
  return PAPER_SIZES[paperSize] || PAPER_SIZES.a4 || PAPER_SIZES.A4;
}

export function rateFor(pricing, paperSize, colorMode) {
  const key = `${String(paperSize).toLowerCase()}${colorMode === 'color' ? 'color' : 'bw'}`;
  const value = Number(pricing?.[key]);
  if (Number.isFinite(value)) return value;
  // Every other paper size (A5, Letter, Legal, 4R, …) uses the A4 rate.
  const fallback = Number(pricing?.[`a4${colorMode === 'color' ? 'color' : 'bw'}`]);
  return Number.isFinite(fallback) ? fallback : 0;
}

export function rateLabel(paperSize, colorMode) {
  return `${paperSize} · ${COLOR_MODES[colorMode]?.short || colorMode}`;
}

function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Parse a friendly page range such as "1-3, 5, 8-10" into a sorted list of unique pages.
 */
export function parsePageRange(input, totalPages) {
  const text = String(input ?? '').trim();
  if (!text) {
    return { pages: [], error: 'Enter at least one page or range.' };
  }
  if (/^all$/i.test(text)) {
    return { pages: Array.from({ length: totalPages }, (_, i) => i + 1), error: null };
  }

  const tokens = text
    .replace(/[–—]/g, '-')
    .split(/[\s,;]+/)
    .filter(Boolean);

  if (!tokens.length) {
    return { pages: [], error: 'Enter at least one page or range.' };
  }

  const pages = new Set();
  for (const token of tokens) {
    const rangeMatch = token.match(/^(\d+)-(\d+)$/);
    const singleMatch = token.match(/^(\d+)$/);
    if (!rangeMatch && !singleMatch) {
      return { pages: [], error: `“${token}” is not a valid page or range. Try 1-3, 5.` };
    }
    const start = Number(rangeMatch ? rangeMatch[1] : singleMatch[1]);
    const end = Number(rangeMatch ? rangeMatch[2] : singleMatch[1]);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < 1) {
      return { pages: [], error: `Page numbers must start from 1. Check “${token}”.` };
    }
    if (start > end) {
      return { pages: [], error: `Range “${token}” should start with the smaller number.` };
    }
    if (end > totalPages) {
      return {
        pages: [],
        error: `This document has ${totalPages} page${totalPages === 1 ? '' : 's'}, so page ${end} is out of range.`,
      };
    }
    for (let p = start; p <= end; p += 1) pages.add(p);
  }

  return { pages: [...pages].sort((a, b) => a - b), error: null };
}

export function compressPages(pages = []) {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  if (!sorted.length) return '';
  const ranges = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i <= sorted.length; i += 1) {
    const current = sorted[i];
    if (current === prev + 1) {
      prev = current;
    } else {
      ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = current;
      prev = current;
    }
  }
  return ranges.join(', ');
}

export function getOrderCategory(order) {
  const category = order?.category;
  if (category === 'photo' || category === 'certificate') return category;
  return 'document';
}

/** Every source photo id used by an order (single, legacy or mixed sheet). */
export function getOrderPhotoIds(order) {
  const ids = [];
  const add = (id) => {
    if (id && !ids.includes(id)) ids.push(String(id));
  };
  if (isMixedPhotoOrder(order)) {
    orderMixItems(order).forEach((item) => add(item.photoId));
  }
  if (Array.isArray(order?.photoIds)) order.photoIds.forEach(add);
  add(order?.photoId);
  return ids;
}

export function describePages(order) {
  const options = order?.options || {};
  const selected = options.selectedPages || [];
  const total = order?.documentPages || 0;
  if (options.selectionMode === 'all' || (total > 0 && selected.length >= total)) {
    return 'All pages';
  }
  return `Pages ${compressPages(selected) || '—'}`;
}

export function describeOrderLine(order) {
  const category = getOrderCategory(order);
  const options = order?.options || {};
  if (category === 'photo') {
    if (isMixedPhotoOrder(order)) {
      const items = orderMixItems(order);
      const perSheet = items.reduce((sum, item) => sum + item.count, 0);
      const sheets = Math.max(1, Number(options.copies) || 1);
      const totalPhotos = perSheet * sheets;
      return `Mixed photo sheet · ${items.length} ${items.length === 1 ? 'photo' : 'people/photos'} · ${totalPhotos} photo${
        totalPhotos === 1 ? '' : 's'
      }${sheets > 1 ? ` · ${sheets} sheets` : ''}${options.colorMode === 'bw' ? ' · B&W' : ''}`;
    }
    const product = resolvePhotoProduct(options.productKey, options);
    const counts = photoSheetCounts(product, options);
    const totalPhotos = counts.reduce((sum, count) => sum + count, 0);
    const sheets = counts.length;
    return `${product.short || options.productShort || 'Photo print'} · ${totalPhotos} photo${
      totalPhotos === 1 ? '' : 's'
    }${sheets > 1 ? ` · ${sheets} sheets` : ''}${options.colorMode === 'bw' ? ' · B&W' : ''}`;
  }
  if (category === 'certificate') {
    return `Certificate · ${options.paperSize || 'A4'} ${
      options.orientation === 'portrait' ? 'Portrait' : 'Landscape'
    } · ${COLOR_MODES[options.colorMode]?.short || 'Colour'}`;
  }
  return `${describePages(order)} · ${COLOR_MODES[options.colorMode]?.short || options.colorMode} ${
    options.paperSize || ''
  }`;
}

/**
 * Central cost calculator used by the studio and every order snapshot.
 */
export function calculatePrintCost(pricing, options) {
  const {
    paperSize = 'A4',
    colorMode = 'bw',
    doubleSided = false,
    copies = 1,
    pageCount = 0,
  } = options || {};
  const safeCopies = Math.max(1, Math.floor(Number(copies) || 1));
  const safePages = Math.max(0, Math.floor(Number(pageCount) || 0));
  const rate = rateFor(pricing, paperSize, colorMode);
  const printedSides = safePages * safeCopies;
  const sheetsPerCopy = doubleSided ? Math.ceil(safePages / 2) : safePages;
  const sheets = sheetsPerCopy * safeCopies;
  const subtotal = roundMoney(printedSides * rate);
  const discountPct = doubleSided ? Math.min(100, Math.max(0, Number(pricing?.duplexDiscount) || 0)) : 0;
  const discount = roundMoney((subtotal * discountPct) / 100);
  const total = roundMoney(subtotal - discount);
  return {
    rate,
    pagesPerCopy: safePages,
    copies: safeCopies,
    printedSides,
    sheets,
    subtotal,
    discountPct,
    discount,
    total,
  };
}

/**
 * Photo pricing. Accepts either legacy `(pricing, productKey, copiesNumber)`
 * or full options `(pricing, productKey, { pieces, perSheet, sheetKey, … })`.
 * Each physical sheet is billed at its sheet rate; the last sheet may hold
 * fewer photos when the total number of pieces is not a multiple of perSheet.
 */
export function calculatePhotoCost(pricing, productKey, optionsOrCopies = 1, extraOptions = null) {
  const input =
    optionsOrCopies && typeof optionsOrCopies === 'object'
      ? optionsOrCopies
      : { ...(extraOptions || {}), copies: optionsOrCopies ?? 1 };
  const product = resolvePhotoProduct(productKey, input);
  const counts = product.valid === false ? [] : photoSheetCounts(product, input);
  const safeSheets = Math.max(1, counts.length || 1);
  const totalPhotos = product.valid === false ? 0 : counts.reduce((sum, count) => sum + count, 0);
  const rawRate = Number(pricing?.photo?.[product.rateKey]);
  const rate = Number.isFinite(rawRate) && rawRate >= 0 ? rawRate : 0;
  const subtotal = roundMoney(rate * safeSheets);
  const total = subtotal;
  return {
    product,
    rate,
    rateKey: product.rateKey,
    copies: safeSheets,
    subtotal,
    discountPct: 0,
    discount: 0,
    total,
    sheets: safeSheets,
    printedSides: safeSheets,
    pagesPerCopy: product.valid === false ? 0 : product.perSheet,
    copiesPerSheet: product.valid === false ? 0 : product.perSheet,
    maxPerSheet: product.maxPerSheet,
    totalPhotos,
    sheetCounts: counts,
    valid: product.valid !== false,
  };
}

export function getFileType(file) {
  const name = String(file?.name || '').toLowerCase();
  const ext = name.includes('.') ? name.split('.').pop() : '';
  const mime = String(file?.type || '').toLowerCase();

  if (mime === 'application/pdf' || ext === 'pdf') {
    return { kind: 'pdf', mime: 'application/pdf', extension: 'pdf' };
  }
  if (['image/jpeg', 'image/jpg', 'image/pjpeg'].includes(mime) || ['jpg', 'jpeg'].includes(ext)) {
    return { kind: 'image', mime: 'image/jpeg', extension: ext === 'jpeg' ? 'jpeg' : 'jpg' };
  }
  if (mime === 'image/png' || ext === 'png') {
    return { kind: 'image', mime: 'image/png', extension: 'png' };
  }
  return null;
}

export function fileTypeLabel(doc) {
  if (!doc) return '';
  if (doc.kind === 'pdf' || doc.mime === 'application/pdf') return 'PDF';
  return (doc.mime || '').includes('png') ? 'PNG' : 'JPG';
}
