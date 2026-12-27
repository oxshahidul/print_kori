import {
  clampNumber,
  normalizePhotoEdits,
  normalizeRotation,
} from './photoEditor';

function clampPosition(value, fallback = 50) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(100, Math.max(0, Math.round(parsed))) : fallback;
}

function clampZoom(value) {
  return clampNumber(value, 1, 4, 1);
}

export function normalizeMixCount(value) {
  const parsed = Math.floor(Number(value));
  return Number.isFinite(parsed) ? Math.min(100, Math.max(1, parsed)) : 1;
}

/**
 * Normalises one person/photo entry on a mixed group sheet. `count` is the
 * number of times this photo is printed on every sheet (1, 2, 3… copies).
 */
export function normalizeMixSlot(input = {}) {
  const edits = normalizePhotoEdits(input);
  return {
    photoId: String(input.photoId || ''),
    photoName: String(input.photoName || input.name || 'Photo'),
    count: normalizeMixCount(input.count),
    zoom: clampZoom(input.zoom ?? 1),
    posX: clampPosition(input.posX ?? 50, 50),
    posY: clampPosition(input.posY ?? 50, 50),
    rotation: normalizeRotation(edits.rotation),
    flipH: edits.flipH,
    flipV: edits.flipV,
    brightness: edits.brightness,
    contrast: edits.contrast,
    saturation: edits.saturation,
    filter: edits.filter,
    autoFrame: Boolean(input.autoFrame),
  };
}

export function createMixSlot(photo, overrides = {}) {
  return normalizeMixSlot({
    photoId: photo?.id || '',
    photoName: photo?.name || 'Photo',
    count: 1,
    ...overrides,
  });
}

/**
 * Keeps a mixed layout inside the current product's grid. Every kept person
 * keeps at least one cell, and extra cells are handed out in the order the
 * user requested them. Returns flags so the UI can explain any adjustments.
 */
export function fitMixCounts(slotsInput, maxPerSheet) {
  const safeMax = Math.max(1, Math.floor(Number(maxPerSheet) || 1));
  const list = Array.isArray(slotsInput)
    ? slotsInput.map((slot) => ({ ...slot, ...normalizeMixSlot(slot) }))
    : [];
  const removed = Math.max(0, list.length - safeMax);
  const kept = list.slice(0, safeMax);
  let spare = Math.max(0, safeMax - kept.length);
  let changed = false;
  const slots = kept.map((slot) => {
    const extraWanted = Math.max(0, slot.count - 1);
    const extra = Math.min(extraWanted, spare);
    spare -= extra;
    const count = 1 + extra;
    if (count !== slot.count) changed = true;
    return count === slot.count ? slot : { ...slot, count };
  });
  return {
    slots,
    removed,
    changed: changed || removed > 0,
    maxPerSheet: safeMax,
  };
}

/** True when an order is a saved mixed group-photo sheet. */
export function isMixedPhotoOrder(order) {
  const options = order?.options || {};
  return Boolean(
    order &&
      (order.category === 'photo' ||
        (order.options && !order.documentId && !order.certificate)) &&
      options.multiPhoto &&
      Array.isArray(options.mixItems) &&
      options.mixItems.length > 0,
  );
}

/** Every source photo referenced by an order (single or mixed sheets). */
export function orderMixItems(order) {
  const options = order?.options || {};
  return Array.isArray(options.mixItems) ? options.mixItems.map(normalizeMixSlot) : [];
}
