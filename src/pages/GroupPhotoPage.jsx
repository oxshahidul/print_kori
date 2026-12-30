import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Contrast,
  FlipHorizontal,
  FlipVertical,
  Image as ImageIcon,
  Loader2,
  Minus,
  Move,
  Palette,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  ScanFace,
  Scissors,
  ShieldCheck,
  SlidersHorizontal,
  SunMedium,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Wand2,
  ZoomIn,
} from 'lucide-react';
import PhotoSheet from '../components/PhotoSheet';
import { useApp } from '../context/AppContext';
import { usePrint } from '../context/PrintContext';
import { useToast } from '../context/ToastContext';
import { formatMoney } from '../lib/format';
import { openPicker, pickerKeyDown, PICKER_TYPES } from '../lib/filePicker';
import {
  PHOTO_CUSTOM_SHEETS,
  PHOTO_PRODUCTS,
  calculatePhotoCost,
  clampPhotoDimension,
  formatPhotoMm,
  getOrderCategory,
  resolvePhotoProduct,
} from '../lib/print';
import {
  createMixSlot,
  fitMixCounts,
  isMixedPhotoOrder,
  normalizeMixSlot,
} from '../lib/mixPhoto';
import { buildMixPhotoPrintJob } from '../lib/printJobs';
import {
  PHOTO_FILTERS,
  editsCssFilter,
  hasAnyPhotoEdits,
  normalizePhotoEdits,
  normalizeRotation,
  renderPhotoGeometry,
  suggestAutoEnhance,
} from '../lib/photoEditor';
import { computeAutoFrame, detectFace } from '../lib/faceFrame';
import { prefersPrintSheet, printSheetPath } from '../lib/phonePrint';

const PHOTO_KEYS = Object.keys(PHOTO_PRODUCTS);
const CUSTOM_PRESETS = [
  { label: 'Passport 35 × 45', width: 35, height: 45 },
  { label: 'Stamp 20 × 25', width: 20, height: 25 },
  { label: 'PAN 25 × 35', width: 25, height: 35 },
  { label: '2 × 2 in', width: 50.8, height: 50.8 },
  { label: '4 × 6 in', width: 102, height: 152 },
  { label: '5 × 7 in', width: 127, height: 178 },
];

let localSlotSeq = 0;
function nextSlotId() {
  localSlotSeq += 1;
  return `group-slot-${Date.now()}-${localSlotSeq}`;
}

function clampZoom(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(4, Math.max(1, parsed)) : 1;
}

function clampPosition(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(100, Math.max(0, Math.round(parsed))) : 50;
}

function clampSheets(value) {
  const parsed = parseInt(value, 10);
  return Math.min(999, Math.max(1, Number.isFinite(parsed) ? parsed : 1));
}

function slotGeometrySig(slot) {
  return `${slot.photoId}|${slot.rotation}|${slot.flipH ? 1 : 0}|${slot.flipV ? 1 : 0}`;
}

function slotFaceLabel(slot) {
  if (!slot.photoId) return slot.savedPhotoId ? 'Photo missing — choose again' : 'Choose a photo';
  if (!slot.autoMode) return 'Manual framing';
  if (slot.faceState === 'detecting') return 'Detecting face…';
  if (slot.faceState === 'detected') return 'Face framed';
  if (slot.faceState === 'fallback') return 'Centred — no face found';
  return 'Waiting to frame…';
}

function initialProductOptions(sourceOrder) {
  const o = sourceOrder?.options || {};
  const requestedKey = o.productKey === 'custom' || PHOTO_PRODUCTS[o.productKey] ? o.productKey : 'passport';
  const baseProduct = resolvePhotoProduct(requestedKey, o);
  const sheetFromProduct = baseProduct.sheetKey && PHOTO_CUSTOM_SHEETS[baseProduct.sheetKey]
    ? baseProduct.sheetKey
    : null;
  return {
    productKey: requestedKey,
    sheetKey: PHOTO_CUSTOM_SHEETS[o.sheetKey] ? o.sheetKey : sheetFromProduct || 'r4',
    customWidth: String(o.customWidthMm ?? 35),
    customHeight: String(o.customHeightMm ?? 45),
  };
}

function PhotoBlobImage({ photo, alt, className = '' }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!photo?.blob) {
      setUrl(null);
      return undefined;
    }
    const objectUrl = URL.createObjectURL(photo.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo?.blob]);
  if (!url) {
    return (
      <span className="grid h-full w-full place-items-center text-slate-400">
        <ImageIcon className="h-5 w-5" aria-hidden="true" />
      </span>
    );
  }
  return (
    <img
      src={url}
      alt={alt || photo?.name || 'Photo'}
      className={className || 'h-full w-full object-cover'}
      draggable={false}
    />
  );
}

function SliderField({ id, label, value, min, max, step = 1, display, onChange, icon: Icon, disabled }) {
  return (
    <div>
      <label htmlFor={id} className="flex items-center justify-between gap-3 text-xs font-bold text-slate-700">
        <span className="inline-flex items-center gap-1.5">
          {Icon && <Icon className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />}
          {label}
        </span>
        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700">
          {display}
        </span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-2 w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
      />
    </div>
  );
}

export default function GroupPhotoPage() {
  const { photos, orders, pricing, uploadPhoto, addOrder } = useApp();
  const { printJob } = usePrint();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('order');

  const [sourceOrder] = useState(() => {
    if (!orderId) return null;
    return orders.find((order) => order.id === orderId && isMixedPhotoOrder(order)) || null;
  });

  const photoById = useMemo(() => new Map(photos.map((photo) => [photo.id, photo])), [photos]);

  const initial = useMemo(() => initialProductOptions(sourceOrder), [sourceOrder]);

  const [slots, setSlots] = useState(() => {
    const savedMix = sourceOrder?.options?.mixItems;
    if (Array.isArray(savedMix) && savedMix.length > 0) {
      return savedMix.map((raw, index) => {
        const normalized = normalizeMixSlot(raw);
        const found = photos.find((photo) => photo.id === normalized.photoId);
        return {
          ...normalized,
          id: `saved-slot-${index}`,
          photoId: found ? found.id : '',
          savedPhotoId: normalized.photoId,
          photoName: found?.name || normalized.photoName,
          autoMode: false,
          faceState: 'idle',
        };
      });
    }
    // Fresh group sheet: bring in up to three library photos one per person.
    return photos.slice(0, 3).map((photo) => ({
      ...createMixSlot(photo, { count: 1 }),
      id: nextSlotId(),
      autoMode: true,
      faceState: 'idle',
    }));
  });

  const [activeSlotId, setActiveSlotId] = useState(() => slots[0]?.id || null);
  const [productKey, setProductKey] = useState(initial.productKey);
  const [sheetKey, setSheetKey] = useState(initial.sheetKey);
  const [customWidthInput, setCustomWidthInput] = useState(initial.customWidth);
  const [customHeightInput, setCustomHeightInput] = useState(initial.customHeight);
  const [sheetsInput, setSheetsInput] = useState(() => {
    const savedSheets = Number(sourceOrder?.options?.copies ?? sourceOrder?.pricing?.copies);
    return String(clampSheets(Number.isFinite(savedSheets) ? savedSheets : 1));
  });
  const [colorMode, setColorMode] = useState(() =>
    sourceOrder?.options?.colorMode === 'bw' ? 'bw' : 'color',
  );
  const [guides, setGuides] = useState(() => sourceOrder?.options?.guides ?? true);
  const [busy, setBusy] = useState(null); // 'uploading' | 'print' | 'save'
  const [enhanceBusy, setEnhanceBusy] = useState(false);
  const [renders, setRenders] = useState({}); // slotId -> { sig, url, blob, width, height }
  const fileInputRef = useRef(null);

  const customWidthMm = clampPhotoDimension(customWidthInput, 35, 'width');
  const customHeightMm = clampPhotoDimension(customHeightInput, 45, 'height');

  const product = useMemo(
    () =>
      resolvePhotoProduct(productKey, {
        sheetKey,
        customWidthMm,
        customHeightMm,
      }),
    [productKey, sheetKey, customWidthMm, customHeightMm],
  );
  const customPreviewProduct = useMemo(
    () =>
      resolvePhotoProduct('custom', {
        sheetKey,
        customWidthMm,
        customHeightMm,
      }),
    [sheetKey, customWidthMm, customHeightMm],
  );

  const productValid = product.valid !== false;
  const maxPerSheet = Math.max(1, product.maxPerSheet || 1);
  const perSheet = slots.reduce((sum, slot) => sum + slot.count, 0);
  const sheets = clampSheets(sheetsInput);
  const totalPhotos = perSheet * sheets;
  const currency = pricing.currency || '৳';
  const layoutFits =
    productValid && slots.length > 0 && slots.length <= maxPerSheet && perSheet > 0 && perSheet <= maxPerSheet;

  const cost = useMemo(() => {
    if (!productValid || perSheet < 1) {
      const rate = Number(pricing.photo?.[product.rateKey]) || 0;
      return { rate, subtotal: 0, total: 0 };
    }
    return calculatePhotoCost(pricing, productKey, {
      pieces: perSheet * sheets,
      perSheet,
      sheetKey,
      customWidthMm,
      customHeightMm,
    });
  }, [
    pricing,
    productKey,
    productValid,
    product.rateKey,
    perSheet,
    sheets,
    sheetKey,
    customWidthMm,
    customHeightMm,
  ]);

  const activeSlot = slots.find((slot) => slot.id === activeSlotId) || null;
  const activePhoto = activeSlot?.photoId ? photoById.get(activeSlot.photoId) || null : null;
  const activeRender = activeSlot ? renders[activeSlot.id] : null;
  const activeReady = Boolean(
    activeSlot && activePhoto && activeRender?.sig === slotGeometrySig(activeSlot),
  );

  const productRef = useRef(product);
  productRef.current = product;
  const maxPerSheetRef = useRef(maxPerSheet);
  maxPerSheetRef.current = maxPerSheet;
  const slotsRef = useRef(slots);
  slotsRef.current = slots;
  const rendersRef = useRef(renders);
  rendersRef.current = renders;
  const photoByIdRef = useRef(photoById);
  photoByIdRef.current = photoById;
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Keep the group layout inside the current sheet's grid whenever a valid
  // photo size is selected. Invalid custom dimensions leave the people intact.
  useEffect(() => {
    if (!productValid) return;
    setSlots((current) => {
      const fitted = fitMixCounts(current, maxPerSheet);
      return fitted.changed ? fitted.slots : current;
    });
  }, [productValid, maxPerSheet]);

  useEffect(() => {
    if (!slots.length) {
      if (activeSlotId !== null) setActiveSlotId(null);
      return;
    }
    if (!slots.some((slot) => slot.id === activeSlotId)) {
      setActiveSlotId(slots[0].id);
    }
  }, [slots, activeSlotId]);

  // Rotate/flip geometry is baked once per slot for the live preview and the
  // face detector. Each slot owns its render so the same source photo can be
  // used twice with different edits.
  const geometrySpecs = useMemo(
    () =>
      slots
        .filter((slot) => slot.photoId && photoById.has(slot.photoId))
        .map((slot) => ({
          slotId: slot.id,
          photoId: slot.photoId,
          sig: slotGeometrySig(slot),
          rotation: slot.rotation,
          flipH: slot.flipH,
          flipV: slot.flipV,
        })),
    [slots, photoById],
  );
  const geometryKey = geometrySpecs
    .map((spec) => `${spec.slotId}@${spec.sig}`)
    .join('||');
  const geometrySpecsRef = useRef(geometrySpecs);
  geometrySpecsRef.current = geometrySpecs;
  const desiredSigsRef = useRef(new Map());

  useEffect(() => {
    const specs = geometrySpecsRef.current;
    const desired = new Map(specs.map((spec) => [spec.slotId, spec.sig]));
    desiredSigsRef.current = desired;

    setRenders((prev) => {
      let next = null;
      for (const key of Object.keys(prev)) {
        if (!desired.has(key)) {
          if (!next) next = { ...prev };
          if (next[key]?.url) URL.revokeObjectURL(next[key].url);
          delete next[key];
        }
      }
      if (next) rendersRef.current = next;
      return next || prev;
    });

    let cancelled = false;
    for (const spec of specs) {
      const existing = rendersRef.current[spec.slotId];
      if (existing?.sig === spec.sig) continue;
      const photo = photoByIdRef.current.get(spec.photoId);
      if (!photo?.blob) continue;
      renderPhotoGeometry(photo.blob, {
        rotation: spec.rotation,
        flipH: spec.flipH,
        flipV: spec.flipV,
      })
        .then((result) => {
          if (cancelled || !mountedRef.current) return;
          if (desiredSigsRef.current.get(spec.slotId) !== spec.sig) return;
          const url = URL.createObjectURL(result.blob);
          setRenders((prev) => {
            const old = prev[spec.slotId];
            if (old?.url && old.sig !== spec.sig) URL.revokeObjectURL(old.url);
            const entry = {
              sig: spec.sig,
              url,
              blob: result.blob,
              width: result.width,
              height: result.height,
            };
            const next = { ...prev, [spec.slotId]: entry };
            rendersRef.current = next;
            return next;
          });
        })
        .catch((error) => {
          if (!cancelled && mountedRef.current) {
            toast.error(error?.message || 'Could not prepare this photo for preview.');
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [geometryKey, toast]);

  // Automatic face framing runs for new people / newly chosen photos. Saved
  // orders keep their exact saved framing until Auto frame is tapped.
  const pendingDetectKey = slots
    .filter(
      (slot) =>
        slot.autoMode &&
        slot.faceState === 'idle' &&
        slot.photoId &&
        renders[slot.id]?.sig === slotGeometrySig(slot),
    )
    .map(
      (slot) =>
        `${slot.id}@${slot.photoId}@${slot.rotation}@${slot.flipH ? 1 : 0}@${slot.flipV ? 1 : 0}`,
    )
    .join('||');

  useEffect(() => {
    if (!productValid) return;
    const pending = slotsRef.current.filter(
      (slot) =>
        slot.autoMode &&
        slot.faceState === 'idle' &&
        slot.photoId &&
        rendersRef.current[slot.id]?.sig === slotGeometrySig(slot),
    );
    if (!pending.length) return;

    setSlots((current) =>
      current.map((slot) =>
        pending.some((item) => item.id === slot.id) && slot.faceState === 'idle'
          ? { ...slot, faceState: 'detecting' }
          : slot,
      ),
    );

    pending.forEach((slot) => {
      const render = rendersRef.current[slot.id];
      if (!render?.blob) return;
      const reqPhotoId = slot.photoId;
      const reqSig = slotGeometrySig(slot);
      detectFace(render.blob)
        .then((face) => {
          if (!mountedRef.current) return;
          const currentProduct = productRef.current;
          setSlots((current) =>
            current.map((entry) => {
              if (entry.id !== slot.id || entry.photoId !== reqPhotoId) return entry;
              if (entry.faceState !== 'detecting') return entry;
              const currentRender = rendersRef.current[entry.id];
              if (!currentRender || currentRender.sig !== reqSig) {
                return { ...entry, faceState: 'idle' };
              }
              if (face && currentProduct.valid !== false) {
                const frame = computeAutoFrame({
                  imageWidth: currentRender.width,
                  imageHeight: currentRender.height,
                  face,
                  cellWidthMm: currentProduct.cellWidthMm,
                  cellHeightMm: currentProduct.cellHeightMm,
                });
                return {
                  ...entry,
                  zoom: clampZoom(frame.zoom),
                  posX: clampPosition(frame.posX),
                  posY: clampPosition(frame.posY),
                  autoMode: true,
                  faceState: frame.detected ? 'detected' : 'fallback',
                };
              }
              return {
                ...entry,
                zoom: 1,
                posX: 50,
                posY: 35,
                autoMode: true,
                faceState: 'fallback',
              };
            }),
          );
        })
        .catch(() => {
          if (!mountedRef.current) return;
          setSlots((current) =>
            current.map((entry) =>
              entry.id === slot.id &&
              entry.photoId === reqPhotoId &&
              entry.faceState === 'detecting'
                ? { ...entry, zoom: 1, posX: 50, posY: 35, faceState: 'fallback' }
                : entry,
            ),
          );
        });
    });
  }, [pendingDetectKey, productValid]);

  const patchSlot = (slotId, patch) => {
    setSlots((current) =>
      current.map((slot) =>
        slot.id === slotId
          ? { ...slot, ...(typeof patch === 'function' ? patch(slot) : patch) }
          : slot,
      ),
    );
  };

  const appendUploadedPhotos = (uploaded) => {
    setSlots((current) => {
      const next = [...current];
      for (const photo of uploaded) {
        if (next.length >= maxPerSheetRef.current) break;
        next.push({
          ...createMixSlot(photo, { count: 1 }),
          id: nextSlotId(),
          autoMode: true,
          faceState: 'idle',
        });
      }
      return next;
    });
  };

  const handleUpload = async (filesInput) => {
    const files = Array.from(filesInput || []).filter(Boolean);
    if (!files.length || busy) return;
    setBusy('uploading');
    const uploaded = [];
    const errors = [];
    for (const file of files) {
      try {
        const photo = await uploadPhoto(file);
        uploaded.push(photo);
      } catch (error) {
        errors.push(error?.message || 'Could not add this photo.');
      }
    }
    if (uploaded.length) {
      const capacity = Math.max(0, maxPerSheetRef.current - slotsRef.current.length);
      const added = Math.min(capacity, uploaded.length);
      appendUploadedPhotos(uploaded);
      if (added > 0) {
        toast.success(
          `${added} photo${added === 1 ? '' : 's'} added to this group sheet${
            added < uploaded.length
              ? `. The other ${uploaded.length - added} stay in your photo library — this sheet fits up to ${maxPerSheetRef.current}.`
              : '.'
          }`,
        );
      } else {
        toast.info(
          `Photo added to your library. This sheet already holds the maximum ${maxPerSheetRef.current} photo${
            maxPerSheetRef.current === 1 ? '' : 's'
          } — remove someone or choose a larger sheet.`,
        );
      }
      if (errors.length) toast.error(errors[0]);
    } else if (errors.length) {
      toast.error(errors[0]);
    }
    setBusy(null);
  };

  const handleFileInput = (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length) handleUpload(files);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    const files = Array.from(event.dataTransfer?.files || []);
    if (files.length) handleUpload(files);
  };

  const openGroupPicker = () => {
    if (busy) return;
    void openPicker({
      input: fileInputRef.current,
      multiple: true,
      types: PICKER_TYPES.imageJpgPng,
      onFiles: (files) => handleUpload(files),
    });
  };

  const addSlot = () => {
    if (slots.length >= maxPerSheet) {
      toast.error(
        `A ${product.label || 'sheet'} fits up to ${maxPerSheet} photo${
          maxPerSheet === 1 ? '' : 's'
        }. Remove someone or choose a larger photo size / sheet.`,
      );
      return;
    }
    const pick =
      photos.find((photo) => !slots.some((slot) => slot.photoId === photo.id)) || photos[0];
    if (!pick) {
      toast.info('Upload a photo first, then add each person to the sheet.');
      openGroupPicker();
      return;
    }
    const slot = {
      ...createMixSlot(pick, { count: 1 }),
      id: nextSlotId(),
      autoMode: true,
      faceState: 'idle',
    };
    setSlots((current) => [...current, slot]);
    setActiveSlotId(slot.id);
  };

  const addAllLibraryPhotos = () => {
    const available = photos.filter(
      (photo) => !slots.some((slot) => slot.photoId === photo.id),
    );
    if (!available.length) {
      toast.info('Every photo in your library is already on this group sheet.');
      return;
    }
    const room = Math.max(0, maxPerSheet - slots.length);
    if (room <= 0) {
      toast.error(
        `This sheet already holds its maximum of ${maxPerSheet} photo${maxPerSheet === 1 ? '' : 's'}.`,
      );
      return;
    }
    const picks = available.slice(0, room);
    const added = picks.map((photo) => ({
      ...createMixSlot(photo, { count: 1 }),
      id: nextSlotId(),
      autoMode: true,
      faceState: 'idle',
    }));
    setSlots((current) => [...current, ...added]);
    setActiveSlotId(added[0].id);
    if (picks.length < available.length) {
      toast.info(
        `Added ${picks.length} photo${picks.length === 1 ? '' : 's'}. ${available.length - picks.length} more stay in your library because this sheet fits up to ${maxPerSheet}.`,
      );
    }
  };

  const changeSlotPhoto = (slotId, photoId) => {
    if (!photoId) {
      patchSlot(slotId, { photoId: '', savedPhotoId: '', faceState: 'idle' });
      return;
    }
    const photo = photoById.get(photoId);
    if (!photo) return;
    patchSlot(slotId, {
      photoId: photo.id,
      photoName: photo.name,
      savedPhotoId: '',
      zoom: 1,
      posX: 50,
      posY: 50,
      rotation: 0,
      flipH: false,
      flipV: false,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      filter: 'original',
      autoMode: true,
      faceState: 'idle',
    });
    setActiveSlotId(slotId);
  };

  const removeSlot = (slotId) => {
    setSlots((current) => current.filter((slot) => slot.id !== slotId));
  };

  const stepSlotCount = (slotId, delta) => {
    setSlots((current) => {
      const total = current.reduce((sum, slot) => sum + slot.count, 0);
      return current.map((slot) => {
        if (slot.id !== slotId) return slot;
        const others = total - slot.count;
        const maxCount = Math.max(1, maxPerSheet - others);
        const nextCount = Math.min(maxCount, Math.max(1, slot.count + delta));
        return nextCount === slot.count ? slot : { ...slot, count: nextCount };
      });
    });
  };

  const fillSheetEvenly = () => {
    if (!productValid || !slots.length) return;
    const count = slots.length;
    const base = Math.floor(maxPerSheet / count);
    const remainder = maxPerSheet % count;
    setSlots((current) =>
      current.map((slot, index) => ({
        ...slot,
        count: Math.max(1, base + (index < remainder ? 1 : 0)),
      })),
    );
  };

  const selectProduct = (key) => {
    setProductKey(key);
  };

  const applyCustomSize = (width, height, nextSheetKey = sheetKey) => {
    setCustomWidthInput(String(width));
    setCustomHeightInput(String(height));
    setSheetKey(nextSheetKey);
  };

  const handleWidthChange = (raw) => {
    setCustomWidthInput(raw.replace(/[^\d.]/g, '').slice(0, 6));
  };
  const handleHeightChange = (raw) => {
    setCustomHeightInput(raw.replace(/[^\d.]/g, '').slice(0, 6));
  };
  const normalizeDimensionInput = (raw, axis) => {
    const safe = clampPhotoDimension(raw, axis === 'height' ? 45 : 35, axis);
    if (axis === 'height') setCustomHeightInput(String(safe));
    else setCustomWidthInput(String(safe));
  };

  const handleAutoFrame = () => {
    if (!activeSlot || !activeSlot.photoId || !activePhoto || !productValid) return;
    patchSlot(activeSlot.id, { autoMode: true, faceState: 'idle' });
  };

  const handleActiveFraming = (patch) => {
    if (!activeSlot) return;
    patchSlot(activeSlot.id, { ...patch, autoMode: false, faceState: 'idle' });
  };

  const handleActiveGeometry = (patch) => {
    if (!activeSlot) return;
    patchSlot(activeSlot.id, { ...patch, faceState: 'idle', savedPhotoId: '' });
  };

  const handleActiveTone = (patch) => {
    if (!activeSlot) return;
    patchSlot(activeSlot.id, patch);
  };

  const resetFraming = () => {
    if (!activeSlot) return;
    patchSlot(activeSlot.id, {
      zoom: 1,
      posX: 50,
      posY: 50,
      autoMode: false,
      faceState: 'idle',
    });
  };

  const resetTone = () => {
    if (!activeSlot) return;
    patchSlot(activeSlot.id, {
      brightness: 100,
      contrast: 100,
      saturation: 100,
      filter: 'original',
    });
  };

  const handleAutoEnhance = async () => {
    if (!activeSlot || !activePhoto?.blob || enhanceBusy) return;
    setEnhanceBusy(true);
    try {
      const suggestion = await suggestAutoEnhance(activePhoto.blob);
      patchSlot(activeSlot.id, {
        brightness: suggestion.brightness,
        contrast: suggestion.contrast,
        saturation: suggestion.saturation,
      });
      toast.success(
        `Auto enhance applied for person ${
          slots.findIndex((slot) => slot.id === activeSlot.id) + 1
        } — brightness, contrast and colour balanced.`,
      );
    } catch (error) {
      toast.error(error?.message || 'Could not analyse this photo for auto enhance.');
    } finally {
      setEnhanceBusy(false);
    }
  };

  const resetAllEdits = () => {
    if (!activeSlot) return;
    patchSlot(activeSlot.id, {
      rotation: 0,
      flipH: false,
      flipV: false,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      filter: 'original',
      faceState: 'idle',
      savedPhotoId: '',
    });
  };

  const rotateBy = (delta) => {
    if (!activeSlot) return;
    handleActiveGeometry({ rotation: normalizeRotation(activeSlot.rotation + delta) });
  };

  const slotsResolved =
    slots.length > 0 &&
    slots.every((slot) => slot.photoId && photoById.has(slot.photoId) && photoById.get(slot.photoId)?.blob);
  const geometryPending =
    slotsResolved && slots.some((slot) => renders[slot.id]?.sig !== slotGeometrySig(slot));
  const previewReady = layoutFits && slotsResolved && !geometryPending;
  const detectingAny = slots.some((slot) => slot.faceState === 'detecting');
  const canPrint = previewReady && !detectingAny && !busy;
  const hasEdits = activeSlot
    ? hasAnyPhotoEdits(activeSlot, colorMode)
    : false;

  const previewItems = useMemo(() => {
    if (!previewReady) return [];
    const list = [];
    for (const slot of slots) {
      const render = renders[slot.id];
      if (!render) continue;
      const photo = photoById.get(slot.photoId);
      const filter = editsCssFilter(slot, colorMode);
      for (let index = 0; index < slot.count; index += 1) {
        list.push({
          key: `${slot.id}-${index}`,
          photoId: slot.photoId,
          src: render.url,
          zoom: slot.zoom,
          posX: slot.posX,
          posY: slot.posY,
          filter,
          alt: `${photo?.name || slot.photoName || 'Photo'} copy ${index + 1}`,
        });
      }
    }
    return list;
  }, [previewReady, slots, renders, photoById, colorMode]);

  let previewMessage = '';
  if (!slots.length) {
    previewMessage = photos.length
      ? 'Add 2, 3 or more people from your photo library to build a mixed sheet.'
      : 'Upload two or three photos — one for each person — to start a mixed sheet.';
  } else if (!productValid) {
    previewMessage = product.invalidReason || 'This custom photo size does not fit the chosen sheet.';
  } else if (!layoutFits) {
    previewMessage = 'Adjusting the group sheet to fit the current photo size…';
  } else if (!slotsResolved) {
    previewMessage = 'Choose a photo for every person (or upload the missing original) to see the sheet.';
  } else if (geometryPending) {
    previewMessage = 'Preparing high-resolution photos for the live preview…';
  }

  const buildPayload = () => {
    const mixItems = slots.map((slot) => {
      const photo = photoById.get(slot.photoId);
      return normalizeMixSlot({
        ...slot,
        photoName: photo?.name || slot.photoName || 'Photo',
      });
    });
    const uniquePhotos = [];
    const seen = new Set();
    for (const slot of slots) {
      const photo = photoById.get(slot.photoId);
      if (photo && !seen.has(photo.id)) {
        seen.add(photo.id);
        uniquePhotos.push(photo);
      }
    }
    const firstSlot = mixItems[0];
    if (!firstSlot) throw new Error('Add at least one person to the group sheet first.');
    const firstPhoto = uniquePhotos[0];
    return {
      category: 'photo',
      photoId: firstSlot.photoId,
      photoIds: uniquePhotos.map((photo) => photo.id),
      photoName: mixItems.map((item) => item.photoName).join(' + '),
      documentId: null,
      documentName: `Group photo sheet · ${mixItems.length} ${
        mixItems.length === 1 ? 'photo' : 'people'
      } · ${product.short}`,
      documentKind: 'image',
      documentMime: firstPhoto?.mime || 'image/jpeg',
      documentSize: uniquePhotos.reduce((sum, photo) => sum + (Number(photo.size) || 0), 0),
      documentPages: 1,
      options: {
        multiPhoto: true,
        productKey: product.key,
        productLabel: product.label,
        productShort: product.short,
        productSize: product.sizeLabel,
        paperSize: product.paperLabel,
        colorMode,
        copies: sheets,
        pieces: perSheet * sheets,
        perSheet,
        maxPerSheet,
        copiesPerSheet: perSheet,
        ...(product.isCustom
          ? {
              sheetKey: product.sheetKey,
              customWidthMm: product.cellWidthMm,
              customHeightMm: product.cellHeightMm,
            }
          : {}),
        guides: Boolean(guides && perSheet > 1),
        mixItems,
        zoom: firstSlot.zoom,
        posX: firstSlot.posX,
        posY: firstSlot.posY,
        rotation: firstSlot.rotation,
        flipH: firstSlot.flipH,
        flipV: firstSlot.flipV,
        brightness: firstSlot.brightness,
        contrast: firstSlot.contrast,
        saturation: firstSlot.saturation,
        filter: firstSlot.filter,
        autoFrame: Boolean(firstSlot.autoFrame),
      },
      pricing: {
        currency,
        rate: cost.rate,
        pagesPerCopy: perSheet,
        copies: sheets,
        printedSides: sheets,
        sheets,
        copiesPerSheet: perSheet,
        totalPhotos: perSheet * sheets,
        subtotal: cost.total,
        discountPct: 0,
        discount: 0,
        total: cost.total,
      },
    };
  };

  const handleSaveOrder = async () => {
    if (!previewReady || busy) return;
    setBusy('save');
    try {
      const order = await addOrder(buildPayload());
      toast.success(
        `Group photo order ${order.orderNumber} saved — ${formatMoney(
          order.pricing.total,
          order.pricing.currency,
        )}`,
      );
      navigate('/orders');
    } catch (error) {
      toast.error(error?.message || 'Could not save this group photo order.');
    } finally {
      setBusy(null);
    }
  };

  const handlePrintNow = async () => {
    if (!previewReady || detectingAny || busy) return;
    setBusy('print');
    let savedOrder = null;
    try {
      const payload = buildPayload();
      savedOrder = await addOrder(payload);
      if (prefersPrintSheet()) {
        toast.success(
          `Group photo order ${savedOrder.orderNumber} saved — ${formatMoney(
            savedOrder.pricing.total,
            savedOrder.pricing.currency,
          )}. Print sheet opened — choose a printer installed on your computer by name.`,
          'success',
          { duration: 6500 },
        );
        navigate(printSheetPath(savedOrder.id));
        return;
      }
      const job = await buildMixPhotoPrintJob({
        items: slots.map((slot) => ({
          ...normalizeMixSlot(slot),
          photoName: photoById.get(slot.photoId)?.name || slot.photoName,
          blob: photoById.get(slot.photoId)?.blob,
        })),
        productKey: payload.options.productKey,
        copies: sheets,
        sheetKey: payload.options.sheetKey,
        customWidthMm: payload.options.customWidthMm,
        customHeightMm: payload.options.customHeightMm,
        colorMode,
        guides: payload.options.guides,
      });
      await printJob(job.element, { pageCss: job.pageCss });
      toast.success(
        `Group photo order ${savedOrder.orderNumber} saved — ${formatMoney(
          savedOrder.pricing.total,
          savedOrder.pricing.currency,
        )}. Print dialog opened for ${sheets} sheet${sheets === 1 ? '' : 's'} (${totalPhotos} photos).`,
        'success',
        { duration: 5500 },
      );
      navigate('/orders');
    } catch (error) {
      toast.error(error?.message || 'Could not print this group photo sheet.');
      if (savedOrder) navigate('/orders');
    } finally {
      setBusy((current) => (current === 'print' ? null : current));
    }
  };

  const rate = Number(cost.rate) || 0;
  const sheetCountLabel = `${sheets} sheet${sheets === 1 ? '' : 's'}`;
  const productDetails = PHOTO_KEYS.map((key) => {
    const item = resolvePhotoProduct(key);
    return { key, item, rate: Number(pricing.photo?.[item.rateKey]) || 0 };
  });
  const customItem = customPreviewProduct;
  const hasMissingSource = slots.some((slot) => slot.savedPhotoId && !slot.photoId);

  return (
    <div className="bg-slate-50">
      <section className="border-b border-slate-200/70 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/photos"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 transition hover:bg-slate-200 hover:text-slate-900"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Single-photo studio
                </Link>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1.5 text-[11px] font-bold text-blue-700 ring-1 ring-inset ring-blue-600/10">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  Group / mixed sheet
                </span>
              </div>
              <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.18em] text-blue-600">
                Group photo press studio
              </p>
              <h1 className="mt-1.5 text-3xl font-extrabold tracking-[-0.03em] text-slate-900 sm:text-4xl">
                2, 3 or more people together on one photo sheet
              </h1>
              <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-slate-500">
                Put a different photo of each person on the same sheet so you can cut and place one
                copy each. Every person gets their own face auto-framing, crop, rotation, flip and
                tone edits. Choose 4R, 5R, 6R, 8R, A4, A3 or any custom millimetre photo size.
              </p>
              {sourceOrder && (
                <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800 ring-1 ring-inset ring-amber-600/15">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Prefilled from group order {sourceOrder.orderNumber}
                </p>
              )}
              {hasMissingSource && (
                <p className="mt-3 flex max-w-3xl items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-semibold leading-relaxed text-amber-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  Some original photos from this saved order are no longer in your photo library.
                  Upload them again or choose another photo for each empty person slot.
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                Originals are never overwritten
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                <ScanFace className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
                Per-person auto framing
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                <Scissors className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
                One copy per person possible
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)] xl:items-start">
          <div className="space-y-5">
            {/* Step 1 — people on this sheet */}
            <section className="card p-5 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600">
                    Step 1 · People / photos on this sheet
                  </p>
                  <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">
                    Add 2–3 people (and how many each)
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Each card is one person/photo. Set “Copies / sheet” to how many photos of that
                    person go on every sheet — for one copy each keep it at 1. A {product.label || 'sheet'} fits
                    up to {maxPerSheet} photo{maxPerSheet === 1 ? '' : 's'} in the current size.
                  </p>
                </div>
                <input
                  id="group-photo-input"
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                  multiple
                  className="sr-only"
                  disabled={Boolean(busy)}
                  onChange={handleFileInput}
                  aria-label="Upload photos for the group sheet"
                />
                <button
                  type="button"
                  onClick={openGroupPicker}
                  disabled={Boolean(busy)}
                  className="btn btn-primary h-10 shrink-0 px-4 text-xs"
                >
                  {busy === 'uploading' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="h-4 w-4" aria-hidden="true" />
                  )}
                  {busy === 'uploading' ? 'Uploading…' : 'Upload photos'}
                </button>
              </div>

              <div
                role="button"
                tabIndex={0}
                aria-label="Upload photos"
                onClick={openGroupPicker}
                onKeyDown={pickerKeyDown(openGroupPicker)}
                className={`mt-4 block rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-4 py-3 text-center transition hover:border-blue-300 hover:bg-blue-50/40 ${busy ? 'cursor-wait' : 'cursor-pointer'}`}
                onDragOver={(event) => event.preventDefault()}
                onDrop={handleDrop}
              >
                <p className="flex flex-wrap items-center justify-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Upload className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                  Drop 2–3 photos here, or click to upload JPG / PNG
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  You can select several files at once. Uploaded photos are added as new people while
                  the sheet has room.
                </p>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-secondary h-9 px-3 text-[11px]"
                  onClick={addSlot}
                  disabled={Boolean(busy)}
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add person / photo
                </button>
                <button
                  type="button"
                  className="btn btn-secondary h-9 px-3 text-[11px]"
                  onClick={addAllLibraryPhotos}
                  disabled={Boolean(busy) || !photos.length}
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  Add all library photos ({photos.length})
                </button>
                {slots.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-secondary h-9 px-3 text-[11px]"
                    onClick={fillSheetEvenly}
                    disabled={Boolean(busy) || !productValid}
                    title="Use every cell on the sheet by sharing copies evenly between people"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    Fill sheet evenly
                  </button>
                )}
              </div>

              {slots.length > 0 ? (
                <div className="mt-4 space-y-3">
                  {slots.map((slot, index) => {
                    const photo = photoById.get(slot.photoId) || null;
                    const active = slot.id === activeSlotId;
                    const total = perSheet;
                    const maxForSlot = Math.max(1, maxPerSheet - (total - slot.count));
                    const missing = Boolean(slot.savedPhotoId && !slot.photoId);
                    return (
                      <div
                        key={slot.id}
                        className={`rounded-2xl border-2 p-3 transition ${
                          missing
                            ? 'border-amber-300 bg-amber-50/60'
                            : active
                              ? 'border-blue-500 bg-blue-50/40 shadow-[0_14px_30px_-24px_rgba(37,99,235,0.8)]'
                              : 'border-slate-200 bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveSlotId(slot.id)}
                          aria-pressed={active}
                          className="flex w-full cursor-pointer items-center gap-3 text-left"
                          title={`Edit ${photo?.name || slot.photoName || `person ${index + 1}`}`}
                        >
                          <span className="block h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200">
                            {photo ? (
                              <PhotoBlobImage photo={photo} alt={photo.name} />
                            ) : (
                              <span className="grid h-full w-full place-items-center text-amber-500">
                                <AlertCircle className="h-5 w-5" aria-hidden="true" />
                              </span>
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-slate-900">
                              <span className="grid h-5 min-w-5 place-items-center rounded-md bg-slate-900 px-1 text-[10px] font-extrabold text-white">
                                {index + 1}
                              </span>
                              <span className="truncate">
                                {photo?.name || slot.photoName || 'Choose a photo'}
                              </span>
                              {active && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                  <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                                  Editing
                                </span>
                              )}
                            </span>
                            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-semibold text-slate-500">
                              <span
                                className={
                                  slot.faceState === 'detected'
                                    ? 'text-emerald-700'
                                    : slot.faceState === 'fallback'
                                      ? 'text-amber-700'
                                      : ''
                                }
                              >
                                {slotFaceLabel(slot)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {`${slot.count} ${slot.count === 1 ? 'copy' : 'copies'} on each sheet`}
                              </span>
                            </span>
                          </span>
                          <Pencil
                            className={`h-4 w-4 shrink-0 ${active ? 'text-blue-600' : 'text-slate-300'}`}
                            aria-hidden="true"
                          />
                        </button>

                        <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                          <label className="block">
                            <span className="label mb-1 block text-[10px] uppercase tracking-wide">
                              Photo for person {index + 1}
                            </span>
                            <select
                              value={slot.photoId}
                              onChange={(event) => changeSlotPhoto(slot.id, event.target.value)}
                              disabled={Boolean(busy)}
                              className="input h-9 text-xs font-bold"
                            >
                              <option value="">
                                {missing ? 'Photo missing — choose another' : 'Choose a photo…'}
                              </option>
                              {photos.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.name}
                                </option>
                              ))}
                            </select>
                          </label>
                          <div className="flex items-center justify-between gap-2 sm:justify-end">
                            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                              Copies / sheet
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-blue-300 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                                onClick={() => stepSlotCount(slot.id, -1)}
                                disabled={slot.count <= 1 || Boolean(busy)}
                                aria-label={`One fewer copy of ${photo?.name || 'this photo'} per sheet`}
                                title="Fewer copies per sheet"
                              >
                                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <span className="w-7 text-center text-sm font-extrabold text-slate-900">
                                {slot.count}
                              </span>
                              <button
                                type="button"
                                className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-blue-300 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                                onClick={() => stepSlotCount(slot.id, 1)}
                                disabled={slot.count >= maxForSlot || Boolean(busy)}
                                aria-label={`One more copy of ${photo?.name || 'this photo'} per sheet`}
                                title={
                                  slot.count >= maxForSlot
                                    ? `This sheet fits up to ${maxPerSheet} photos in total`
                                    : 'More copies per sheet'
                                }
                              >
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="mt-2 flex justify-end">
                          <button
                            type="button"
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                            onClick={() => removeSlot(slot.id)}
                            disabled={Boolean(busy)}
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            Remove person
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center">
                  <Users className="mx-auto h-6 w-6 text-slate-300" aria-hidden="true" />
                  <p className="mt-2 text-xs font-bold text-slate-600">
                    No people on this group sheet yet
                  </p>
                  <p className="mx-auto mt-1 max-w-md text-[11px] leading-relaxed text-slate-400">
                    Upload 2–3 photos or use your photo library above. Each person stays separate so
                    you can place one copy each after cutting.
                  </p>
                </div>
              )}
            </section>

            {/* Step 2 — photo size & sheet */}
            <section className="card p-5 sm:p-6">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600">
                  Step 2 · Photo size &amp; press sheet
                </p>
                <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">
                  Choose the size for each person’s photo
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  The same size applies to every person on the sheet. Smaller sizes fit more people
                  on one sheet; larger sizes fit fewer.
                </p>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {productDetails.map(({ key, item, rate: itemRate }) => {
                  const active = productKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => selectProduct(key)}
                      aria-pressed={active}
                      className={`relative cursor-pointer rounded-2xl border p-3 text-left transition-all ${
                        active
                          ? 'border-blue-600 bg-blue-50/70 shadow-[0_12px_28px_-20px_rgba(37,99,235,0.9)] ring-2 ring-blue-600/10'
                          : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/30'
                      }`}
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="text-[12px] font-extrabold leading-tight text-slate-900">
                          {item.short}
                        </span>
                        {active && (
                          <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-blue-600 text-white">
                            <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block text-[10px] leading-snug text-slate-500">
                        {item.detail}
                      </span>
                      <span className="mt-2 flex items-baseline justify-between gap-2">
                        <span className="text-sm font-extrabold tracking-tight text-slate-900">
                          {formatMoney(itemRate, currency)}
                        </span>
                        <span className="text-[9px] font-bold uppercase tracking-wide text-slate-400">
                          per sheet
                        </span>
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => selectProduct('custom')}
                  aria-pressed={productKey === 'custom'}
                  className={`relative cursor-pointer rounded-2xl border p-3 text-left transition-all ${
                    productKey === 'custom'
                      ? 'border-blue-600 bg-blue-50/70 shadow-[0_12px_28px_-20px_rgba(37,99,235,0.9)] ring-2 ring-blue-600/10'
                      : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/30'
                  }`}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[12px] font-extrabold leading-tight text-slate-900">
                      <Ruler className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                      Custom size
                    </span>
                    {productKey === 'custom' && (
                      <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-blue-600 text-white">
                        <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block text-[10px] leading-snug text-slate-500">
                    {customItem.valid
                      ? `${customItem.cellWidthMm} × ${customItem.cellHeightMm} mm · up to ${customItem.maxPerSheet} per ${PHOTO_CUSTOM_SHEETS[sheetKey].label} sheet`
                      : 'Any width × height in mm — adjust to fit the chosen sheet'}
                  </span>
                  <span className="mt-2 flex items-baseline justify-between gap-2">
                    <span className="text-sm font-extrabold tracking-tight text-slate-900">
                      {formatMoney(Number(pricing.photo?.[PHOTO_CUSTOM_SHEETS[sheetKey].rateKey]) || 0, currency)}
                    </span>
                    <span className="text-[9px] font-bold uppercase tracking-wide text-slate-400">
                      per sheet
                    </span>
                  </span>
                </button>
              </div>

              {productKey === 'custom' && (
                <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                      <Ruler className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                      Custom photo size
                    </p>
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                      Width × height in mm
                    </span>
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="label mb-1">Photo width (mm)</span>
                      <input
                        id="group-custom-width-mm"
                        type="number"
                        inputMode="decimal"
                        min="10"
                        max="400"
                        step="0.5"
                        value={customWidthInput}
                        onChange={(event) => handleWidthChange(event.target.value)}
                        onBlur={() => normalizeDimensionInput(customWidthInput, 'width')}
                        className="input h-10 text-sm font-bold"
                      />
                    </label>
                    <label className="block">
                      <span className="label mb-1">Photo height (mm)</span>
                      <input
                        id="group-custom-height-mm"
                        type="number"
                        inputMode="decimal"
                        min="10"
                        max="500"
                        step="0.5"
                        value={customHeightInput}
                        onChange={(event) => handleHeightChange(event.target.value)}
                        onBlur={() => normalizeDimensionInput(customHeightInput, 'height')}
                        className="input h-10 text-sm font-bold"
                      />
                    </label>
                  </div>

                  <label className="mt-3 block">
                    <span className="label mb-1">Photo paper sheet</span>
                    <select
                      id="group-custom-photo-sheet"
                      value={sheetKey}
                      onChange={(event) => setSheetKey(event.target.value)}
                      className="input h-10 text-sm font-bold"
                    >
                      {Object.values(PHOTO_CUSTOM_SHEETS).map((sheet) => (
                        <option key={sheet.key} value={sheet.key}>
                          {sheet.label} — {sheet.paperLabel} ·{' '}
                          {formatMoney(Number(pricing.photo?.[sheet.rateKey]) || 0, currency)} / sheet
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="mt-3">
                    <p className="label mb-1.5">Quick presets</p>
                    <div className="flex flex-wrap gap-1.5">
                      {CUSTOM_PRESETS.map((preset) => {
                        const active =
                          Math.abs(customWidthMm - preset.width) < 0.05 &&
                          Math.abs(customHeightMm - preset.height) < 0.05;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => applyCustomSize(preset.width, preset.height)}
                            aria-pressed={active}
                            className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                              active
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-blue-200 bg-white text-blue-700 hover:border-blue-300 hover:bg-blue-50'
                            }`}
                          >
                            {preset.label} mm
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {productValid ? (
                    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-[11px] leading-relaxed text-emerald-800">
                      <strong className="font-extrabold">
                        {product.cols} × {product.rows} grid
                      </strong>{' '}
                      → up to <strong className="font-extrabold">{product.maxPerSheet}</strong>{' '}
                      photos of {product.cellWidthMm} × {product.cellHeightMm} mm fit on a{' '}
                      {PHOTO_CUSTOM_SHEETS[product.sheetKey].label} sheet (
                      {formatPhotoMm(product.sheetWidthMm)} × {formatPhotoMm(product.sheetHeightMm)} mm).
                      Billed at {formatMoney(rate, currency)} per {product.sheetKey.toUpperCase()}{' '}
                      sheet.
                    </div>
                  ) : (
                    <p className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11px] leading-relaxed text-rose-700">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {product.invalidReason || 'This custom size does not fit the selected sheet.'}
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* Step 3 — per-person editor */}
            <section className="card p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600">
                    Step 3 · Edit the selected person
                  </p>
                  <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">
                    {activeSlot
                      ? `Framing & edits for person ${
                          slots.findIndex((slot) => slot.id === activeSlot.id) + 1
                        }${activePhoto ? ` · ${activePhoto.name}` : ''}`
                      : 'Choose or add a person to edit'}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Each person keeps their own zoom, crop, rotation, flip and tone settings. Click a
                    person card above to switch who you are editing.
                  </p>
                </div>
                <button
                  type="button"
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-slate-500 transition hover:bg-slate-100 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                  onClick={resetAllEdits}
                  disabled={!activeSlot || !hasEdits || Boolean(busy)}
                  title="Reset rotation, flip and tone adjustments for this person"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset edits
                </button>
              </div>

              {!activeSlot || !activeSlot.photoId ? (
                <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs font-semibold text-slate-500">
                  {activeSlot
                    ? 'Choose a photo for this person above, or remove the empty slot.'
                    : 'Add a person from your photo library or upload photos in Step 1.'}
                </div>
              ) : (
                <div className="mt-4 space-y-5">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                        <ScanFace className="h-4 w-4 text-blue-600" aria-hidden="true" />
                        Auto face framing for this person
                      </p>
                      <button
                        type="button"
                        className="btn btn-secondary h-9 px-3 text-[11px]"
                        onClick={handleAutoFrame}
                        disabled={!activePhoto || !productValid || Boolean(busy) || !activeSlot.photoId}
                        title="Detect this person’s face and fit it for the chosen photo size"
                      >
                        {activeSlot.faceState === 'detecting' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {activeSlot.faceState === 'detecting' ? 'Framing…' : 'Auto frame'}
                      </button>
                    </div>
                    <p
                      className={`mt-2 flex items-start gap-1.5 rounded-xl px-3 py-2 text-[11px] leading-relaxed ${
                        activeSlot.faceState === 'detected'
                          ? 'bg-emerald-50 text-emerald-800'
                          : activeSlot.faceState === 'fallback'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-slate-50 text-slate-500'
                      }`}
                      role="status"
                    >
                      {activeSlot.faceState === 'detecting' ? (
                        <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                      ) : (
                        <ScanFace className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {activeSlot.faceState === 'detected'
                          ? 'Face detected — fitted to this photo size. Drag the sliders to fine-tune only this person.'
                          : activeSlot.faceState === 'fallback'
                            ? 'No clear face found — centred framing applied. Adjust zoom or position if needed.'
                            : activeSlot.faceState === 'detecting'
                              ? 'Detecting face and fitting this person’s photo…'
                              : activeSlot.autoMode
                                ? 'Preparing auto face framing for this person…'
                                : 'Manual framing is active for this person. Tap Auto frame to re-detect.'}
                      </span>
                    </p>

                    <div className="mt-4 border-t border-slate-100 pt-4">
                      <div className="flex justify-end">
                        <button
                          type="button"
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold text-slate-500 transition hover:bg-slate-100 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                          onClick={resetFraming}
                          disabled={Boolean(busy)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Reset framing
                        </button>
                      </div>
                      <SliderField
                        id="group-photo-zoom"
                        label="Zoom"
                        icon={ZoomIn}
                        value={activeSlot.zoom}
                        min="1"
                        max="4"
                        step="0.01"
                        display={`${Math.round(activeSlot.zoom * 100)}%`}
                        onChange={(value) => handleActiveFraming({ zoom: clampZoom(value) })}
                        disabled={Boolean(busy)}
                      />
                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <SliderField
                          id="group-photo-pos-x"
                          label="Move left / right"
                          icon={Move}
                          value={activeSlot.posX}
                          min="0"
                          max="100"
                          step="1"
                          display={`${activeSlot.posX}%`}
                          onChange={(value) => handleActiveFraming({ posX: clampPosition(value) })}
                          disabled={Boolean(busy)}
                        />
                        <SliderField
                          id="group-photo-pos-y"
                          label="Move up / down"
                          icon={Move}
                          value={activeSlot.posY}
                          min="0"
                          max="100"
                          step="1"
                          display={`${activeSlot.posY}%`}
                          onChange={(value) => handleActiveFraming({ posY: clampPosition(value) })}
                          disabled={Boolean(busy)}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-slate-100" />

                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                      <RotateCw className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                      Rotate &amp; flip
                    </p>
                    <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <button
                        type="button"
                        className="btn btn-secondary h-10 px-3 text-[11px]"
                        onClick={() => rotateBy(-90)}
                        aria-label="Rotate left 90 degrees"
                        disabled={Boolean(busy)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Left 90°
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary h-10 px-3 text-[11px]"
                        onClick={() => rotateBy(90)}
                        aria-label="Rotate right 90 degrees"
                        disabled={Boolean(busy)}
                      >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Right 90°
                      </button>
                      <button
                        type="button"
                        className={`btn h-10 px-3 text-[11px] ${
                          activeSlot.flipH
                            ? 'border-blue-600 bg-blue-50 text-blue-700'
                            : 'btn-secondary'
                        }`}
                        onClick={() => handleActiveGeometry({ flipH: !activeSlot.flipH })}
                        aria-pressed={activeSlot.flipH}
                        disabled={Boolean(busy)}
                      >
                        <FlipHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                        Flip H
                      </button>
                      <button
                        type="button"
                        className={`btn h-10 px-3 text-[11px] ${
                          activeSlot.flipV
                            ? 'border-blue-600 bg-blue-50 text-blue-700'
                            : 'btn-secondary'
                        }`}
                        onClick={() => handleActiveGeometry({ flipV: !activeSlot.flipV })}
                        aria-pressed={activeSlot.flipV}
                        disabled={Boolean(busy)}
                      >
                        <FlipVertical className="h-3.5 w-3.5" aria-hidden="true" />
                        Flip V
                      </button>
                    </div>
                  </div>

                  <div className="border-t border-slate-100" />

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                        <SunMedium className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                        Colour &amp; tone for this person
                      </p>
                      <button
                        type="button"
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-slate-500 transition hover:bg-slate-100 hover:text-blue-700"
                        onClick={resetTone}
                        disabled={Boolean(busy)}
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Neutral
                      </button>
                    </div>
                    <div className="mt-3 space-y-3.5">
                      <SliderField
                        id="group-photo-brightness"
                        label="Brightness"
                        icon={SunMedium}
                        value={activeSlot.brightness}
                        min="50"
                        max="150"
                        step="1"
                        display={`${activeSlot.brightness}%`}
                        onChange={(value) => handleActiveTone({ brightness: Math.round(value) })}
                        disabled={Boolean(busy)}
                      />
                      <SliderField
                        id="group-photo-contrast"
                        label="Contrast"
                        icon={Contrast}
                        value={activeSlot.contrast}
                        min="50"
                        max="150"
                        step="1"
                        display={`${activeSlot.contrast}%`}
                        onChange={(value) => handleActiveTone({ contrast: Math.round(value) })}
                        disabled={Boolean(busy)}
                      />
                      <SliderField
                        id="group-photo-saturation"
                        label="Saturation"
                        icon={Palette}
                        value={activeSlot.saturation}
                        min="0"
                        max="200"
                        step="1"
                        display={`${activeSlot.saturation}%`}
                        onChange={(value) => handleActiveTone({ saturation: Math.round(value) })}
                        disabled={Boolean(busy) || colorMode === 'bw'}
                      />
                    </div>

                    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700">
                          <Wand2 className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                          One-tap looks for this person
                        </p>
                        <button
                          type="button"
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-blue-200 bg-white px-2 py-1 text-[10px] font-bold text-blue-700 transition hover:border-blue-300 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                          onClick={handleAutoEnhance}
                          disabled={Boolean(busy) || enhanceBusy || !activePhoto}
                          title="Balance brightness, contrast and colour automatically for this person"
                        >
                          {enhanceBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          ) : (
                            <Wand2 className="h-3 w-3" aria-hidden="true" />
                          )}
                          {enhanceBusy ? 'Analysing…' : 'Auto enhance'}
                        </button>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {PHOTO_FILTERS.map((preset) => (
                          <button
                            key={preset.key}
                            type="button"
                            onClick={() => handleActiveTone({ filter: preset.key })}
                            aria-pressed={(activeSlot.filter || 'original') === preset.key}
                            disabled={Boolean(busy)}
                            className={`cursor-pointer rounded-lg border px-2 py-1 text-[10px] font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                              (activeSlot.filter || 'original') === preset.key
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    {colorMode === 'bw' && (
                      <p className="mt-2 text-[11px] font-medium text-slate-500">
                        Black &amp; white is selected below, so saturation does not apply.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Sticky preview, sheet count, colour, cost & print */}
          <div className="space-y-5 xl:sticky xl:top-24">
            <section className="card p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600">
                    Live mixed-sheet preview
                  </p>
                  <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">
                    {slots.length} {slots.length === 1 ? 'person' : 'people'} on one sheet
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {product.valid === false
                      ? 'Adjust the custom size to preview.'
                      : `${perSheet} photo${perSheet === 1 ? '' : 's'} printed per sheet${
                          productValid && perSheet < maxPerSheet
                            ? ` · ${maxPerSheet - perSheet} cell${
                                maxPerSheet - perSheet === 1 ? '' : 's'
                              } stay blank`
                            : productValid && perSheet === maxPerSheet
                              ? ' · full sheet'
                              : ''
                        }. Each cell is a real millimetre-size crop.`}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-600">
                  <Camera className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                  {product.short}
                </span>
              </div>

              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-100/80 p-2.5 shadow-inner sm:p-3">
                {previewReady ? (
                  <div className="mx-auto max-w-[520px] overflow-hidden rounded-lg bg-white shadow-[0_18px_45px_-24px_rgba(15,23,42,0.45)]">
                    <PhotoSheet
                      product={product}
                      items={previewItems}
                      count={previewItems.length}
                      colorMode={colorMode}
                      guides={Boolean(guides && perSheet > 1)}
                      imageFilter="none"
                      mode="preview"
                    />
                  </div>
                ) : (
                  <div className="grid min-h-[230px] place-items-center rounded-lg bg-white px-4 py-8 text-center">
                    <div className="max-w-sm">
                      {!productValid || busy === 'uploading' ? (
                        <AlertCircle
                          className="mx-auto h-7 w-7 text-amber-500"
                          aria-hidden="true"
                        />
                      ) : (
                        <Loader2
                          className="mx-auto h-7 w-7 animate-spin text-blue-500"
                          aria-hidden="true"
                        />
                      )}
                      <p className="mt-3 text-xs font-bold leading-relaxed text-slate-600">
                        {previewMessage || 'Preparing your group sheet preview…'}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {previewReady && detectingAny && (
                <p className="mt-2.5 flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 text-[11px] font-semibold text-blue-800">
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                  Detecting faces and framing each person — print unlocks as soon as this finishes.
                </p>
              )}

              {previewReady && !detectingAny && (
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                    {slots.length} {slots.length === 1 ? 'person' : 'people'} framed
                  </span>
                  {product.isCustom && product.valid !== false && (
                    <span>
                      {product.cellWidthMm} × {product.cellHeightMm} mm on{' '}
                      {PHOTO_CUSTOM_SHEETS[product.sheetKey].label}
                    </span>
                  )}
                </div>
              )}

              <div className="mt-4 flex justify-end">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-slate-600">
                  <input
                    type="checkbox"
                    checked={Boolean(guides && perSheet > 1)}
                    onChange={(event) => setGuides(event.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    disabled={perSheet <= 1}
                  />
                  <Scissors className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                  Print cutting guides between photos
                </label>
              </div>
            </section>

            <section className="card p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600">
                    Quantity &amp; colour
                  </p>
                  <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">
                    Sheets to print &amp; cost
                  </h2>
                </div>
                <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                  <button
                    type="button"
                    aria-pressed={colorMode === 'color'}
                    onClick={() => setColorMode('color')}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                      colorMode === 'color'
                        ? 'bg-white text-blue-700 shadow-sm ring-1 ring-slate-200'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                    Colour
                  </button>
                  <button
                    type="button"
                    aria-pressed={colorMode === 'bw'}
                    onClick={() => setColorMode('bw')}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                      colorMode === 'bw'
                        ? 'bg-white text-blue-700 shadow-sm ring-1 ring-slate-200'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    <Contrast className="h-3.5 w-3.5" aria-hidden="true" />
                    B&amp;W
                  </button>
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-extrabold text-slate-800">Number of sheets</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Every sheet repeats the same {slots.length}-person layout ({perSheet || 0} photo
                      {(perSheet || 0) === 1 ? '' : 's'} each).
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-blue-300 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                      onClick={() => setSheetsInput(String(clampSheets(sheets - 1)))}
                      disabled={sheets <= 1 || Boolean(busy)}
                      aria-label="One fewer sheet"
                    >
                      <Minus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <input
                      id="group-sheets"
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max="999"
                      step="1"
                      value={sheetsInput}
                      onChange={(event) =>
                        setSheetsInput(event.target.value.replace(/[^\d]/g, '').slice(0, 3))
                      }
                      onBlur={() => setSheetsInput(String(clampSheets(sheetsInput)))}
                      disabled={Boolean(busy)}
                      className="input h-9 w-16 px-2 text-center text-sm font-extrabold"
                    />
                    <button
                      type="button"
                      className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-blue-300 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                      onClick={() => setSheetsInput(String(clampSheets(sheets + 1)))}
                      disabled={sheets >= 999 || Boolean(busy)}
                      aria-label="One more sheet"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-slate-200 bg-white px-2 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                      People
                    </p>
                    <p className="mt-0.5 text-base font-extrabold text-slate-900">
                      {slots.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white px-2 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                      Photos / sheet
                    </p>
                    <p className="mt-0.5 text-base font-extrabold text-slate-900">
                      {perSheet || 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white px-2 py-2">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                      Total photos
                    </p>
                    <p className="mt-0.5 text-base font-extrabold text-slate-900">
                      {totalPhotos || 0}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold text-slate-600">
                    {formatMoney(rate, currency)} × {sheetCountLabel}
                  </span>
                  <span className="font-extrabold text-slate-900">
                    {productValid && perSheet > 0 ? formatMoney(cost.subtotal, currency) : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500">
                  <span>
                    {product.sizeLabel || product.detail} ·{' '}
                    {perSheet > 0
                      ? `${perSheet} photo${perSheet === 1 ? '' : 's'} on every sheet`
                      : 'Add at least one photo'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Estimated total
                  </span>
                  <span className="text-lg font-extrabold tracking-tight text-slate-900">
                    {productValid && perSheet > 0 ? formatMoney(cost.total, currency) : '—'}
                  </span>
                </div>
                <p className="text-[10px] leading-relaxed text-slate-400">
                  Photos are billed per physical sheet ({product.sheetKey?.toUpperCase?.() || '4R'}{' '}
                  sheet). Another {sheetCountLabel} can be added later from Orders.
                </p>
              </div>

              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  className="btn btn-primary h-12 w-full text-[15px]"
                  onClick={handlePrintNow}
                  disabled={!canPrint}
                  title={
                    !previewReady
                      ? previewMessage || 'Complete the group sheet first'
                      : detectingAny
                        ? 'Face detection is finishing — print unlocks right after'
                        : 'Save this order and open the print dialog or phone print sheet'
                  }
                >
                  {busy === 'print' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Preparing print…
                    </>
                  ) : (
                    <>
                      <Printer className="h-4 w-4" aria-hidden="true" />
                      Print {sheetCountLabel} now
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary h-12 w-full text-[15px]"
                  onClick={handleSaveOrder}
                  disabled={!previewReady || Boolean(busy)}
                  title="Save this group photo order without opening the print dialog"
                >
                  {busy === 'save' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Saving…
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" aria-hidden="true" />
                      Save order only
                    </>
                  )}
                </button>
              </div>

              <div className="mt-4 flex items-start gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
                <span>
                  From a phone, Print now opens the print sheet so you can pick a printer installed on
                  your computer by name. Photos stay on this device in your browser.
                </span>
              </div>
            </section>
          </div>
        </div>
      </section>
    </div>
  );
}
