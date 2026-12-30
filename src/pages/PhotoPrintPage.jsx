import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Brush,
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
  Users,
  Wand2,
  ZoomIn,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import PhotoSheet from '../components/PhotoSheet';
import { useApp } from '../context/AppContext';
import { usePrint } from '../context/PrintContext';
import { useToast } from '../context/ToastContext';
import { stageEditorSource } from '../lib/editorSession';
import { openPicker, pickerKeyDown, PICKER_TYPES } from '../lib/filePicker';
import { formatBytes, formatMoney } from '../lib/format';
import {
  PHOTO_CUSTOM_SHEETS,
  PHOTO_PRODUCTS,
  calculatePhotoCost,
  clampPhotoDimension,
  formatPhotoMm,
  getOrderCategory,
  resolvePhotoProduct,
} from '../lib/print';
import { buildPhotoPrintJob } from '../lib/printJobs';
import {
  PHOTO_FILTERS,
  clampNumber,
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
const PIECE_PRESETS = [1, 2, 3, 4, 8, 12, 16, 24];
const CUSTOM_PRESETS = [
  { label: 'Passport 35 × 45', width: 35, height: 45 },
  { label: 'Stamp 20 × 25', width: 20, height: 25 },
  { label: 'PAN 25 × 35', width: 25, height: 35 },
  { label: '2 × 2 in', width: 50.8, height: 50.8 },
  { label: '4 × 6 in', width: 102, height: 152 },
  { label: '5 × 7 in', width: 127, height: 178 },
];

function clampPieces(value) {
  const parsed = parseInt(value, 10);
  return Math.min(999, Math.max(1, Number.isFinite(parsed) ? parsed : 1));
}

function clampPerSheet(value, max) {
  const parsed = parseInt(value, 10);
  const safeMax = Math.max(1, Number(max) || 1);
  if (!Number.isFinite(parsed)) return safeMax;
  return Math.min(safeMax, Math.max(1, parsed));
}

function clampZoom(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(4, Math.max(1, parsed)) : 1;
}

function clampPosition(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(100, Math.max(0, Math.round(parsed))) : 50;
}

function customInitialOptions(sourceOrder) {
  const o = sourceOrder?.options || {};
  const requestedKey = o.productKey === 'custom' || PHOTO_PRODUCTS[o.productKey] ? o.productKey : 'passport';
  const baseProduct = resolvePhotoProduct(requestedKey, o);
  const initialPerSheet = Math.max(
    1,
    Math.floor(Number(o.perSheet ?? baseProduct.perSheet ?? baseProduct.maxPerSheet) || 1),
  );
  const initialPieces = Number.isFinite(Number(o.pieces)) && Number(o.pieces) >= 1
    ? Math.floor(Number(o.pieces))
    : Math.max(1, (Number(o.copies) || 1) * initialPerSheet);
  return {
    productKey: requestedKey,
    sheetKey: PHOTO_CUSTOM_SHEETS[o.sheetKey] ? o.sheetKey : 'r4',
    customWidth: String(o.customWidthMm ?? 35),
    customHeight: String(o.customHeightMm ?? 45),
    perSheet: initialPerSheet,
    pieces: initialPieces,
  };
}

function PhotoThumb({ photo, selected, onSelect, onDelete }) {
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

  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border-2 bg-white transition-all ${
        selected
          ? 'border-blue-500 shadow-[0_14px_30px_-20px_rgba(37,99,235,0.8)]'
          : 'border-slate-200 hover:border-blue-300'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(photo)}
        className="block w-full cursor-pointer text-left"
        aria-pressed={selected}
        title={`Use ${photo.name}`}
      >
        <span className="block aspect-[4/3] w-full overflow-hidden bg-slate-100">
          {url ? (
            <img
              src={url}
              alt={photo.name}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
              draggable={false}
            />
          ) : (
            <span className="grid h-full w-full place-items-center text-slate-400">
              <ImageIcon className="h-5 w-5" aria-hidden="true" />
            </span>
          )}
        </span>
        <span className="block p-2">
          <span className="block truncate text-xs font-bold text-slate-800">{photo.name}</span>
          <span className="mt-0.5 block truncate text-[10px] font-medium text-slate-400">
            {photo.width && photo.height ? `${photo.width} × ${photo.height} px · ` : ''}
            {formatBytes(photo.size)}
          </span>
        </span>
      </button>

      {selected && (
        <span
          className="pointer-events-none absolute left-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-blue-600 text-white shadow"
          aria-hidden="true"
        >
          <Check className="h-3.5 w-3.5" strokeWidth={3} />
        </span>
      )}

      <button
        type="button"
        onClick={() => onDelete(photo)}
        className="absolute right-2 top-2 grid h-7 w-7 cursor-pointer place-items-center rounded-lg bg-white/95 text-slate-500 shadow ring-1 ring-slate-200 transition hover:bg-rose-50 hover:text-rose-600"
        aria-label={`Delete ${photo.name}`}
        title="Delete photo"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

function SliderField({ id, label, value, min, max, step = 1, display, onChange, icon: Icon }) {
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
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-2 w-full cursor-pointer"
      />
    </div>
  );
}

export default function PhotoPrintPage() {
  const { photos, orders, pricing, uploadPhoto, deletePhoto, photoHasActiveOrders, addOrder } =
    useApp();
  const { printJob } = usePrint();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('order');

  const [sourceOrder] = useState(() => {
    if (!orderId) return null;
    const found = orders.find(
      (order) => order.id === orderId && getOrderCategory(order) === 'photo',
    );
    return found || null;
  });

  const initial = useMemo(() => customInitialOptions(sourceOrder), [sourceOrder]);

  const [missingSourceNote, setMissingSourceNote] = useState(() => {
    if (!sourceOrder) return false;
    return !photos.some((photo) => photo.id === sourceOrder.photoId);
  });

  const [selectedPhotoId, setSelectedPhotoId] = useState(() => {
    if (sourceOrder) {
      return photos.some((photo) => photo.id === sourceOrder.photoId)
        ? sourceOrder.photoId
        : null;
    }
    return photos[0]?.id || null;
  });

  const [productKey, setProductKey] = useState(initial.productKey);
  const [sheetKey, setSheetKey] = useState(initial.sheetKey);
  const [customWidthInput, setCustomWidthInput] = useState(initial.customWidth);
  const [customHeightInput, setCustomHeightInput] = useState(initial.customHeight);
  const [piecesInput, setPiecesInput] = useState(() => String(clampPieces(initial.pieces)));
  const [perSheetInput, setPerSheetInput] = useState(() => String(initial.perSheet));

  const [zoom, setZoom] = useState(() => clampZoom(sourceOrder?.options?.zoom ?? 1));
  const [posX, setPosX] = useState(() => clampPosition(sourceOrder?.options?.posX ?? 50));
  const [posY, setPosY] = useState(() => clampPosition(sourceOrder?.options?.posY ?? 50));
  const [colorMode, setColorMode] = useState(() =>
    sourceOrder?.options?.colorMode === 'bw' ? 'bw' : 'color',
  );
  const [guides, setGuides] = useState(() => sourceOrder?.options?.guides ?? true);

  const initialEdits = useMemo(
    () =>
      normalizePhotoEdits({
        rotation: sourceOrder?.options?.rotation ?? 0,
        flipH: Boolean(sourceOrder?.options?.flipH),
        flipV: Boolean(sourceOrder?.options?.flipV),
        brightness: sourceOrder?.options?.brightness ?? 100,
        contrast: sourceOrder?.options?.contrast ?? 100,
        saturation: sourceOrder?.options?.saturation ?? 100,
        filter: sourceOrder?.options?.filter ?? 'original',
      }),
    [sourceOrder],
  );
  const [rotation, setRotation] = useState(initialEdits.rotation);
  const [flipH, setFlipH] = useState(initialEdits.flipH);
  const [flipV, setFlipV] = useState(initialEdits.flipV);
  const [brightness, setBrightness] = useState(initialEdits.brightness);
  const [contrast, setContrast] = useState(initialEdits.contrast);
  const [saturation, setSaturation] = useState(initialEdits.saturation);
  const [filterPreset, setFilterPreset] = useState(initialEdits.filter);
  const [enhancing, setEnhancing] = useState(false);

  // Auto face framing runs for fresh photos and whenever the product/size
  // changes; saved orders keep their exact saved framing until Auto frame is tapped.
  const [autoMode, setAutoMode] = useState(() => !sourceOrder);
  const [autoBusy, setAutoBusy] = useState(false);
  const [autoFaceState, setAutoFaceState] = useState('idle'); // idle | detected | fallback

  const [busy, setBusy] = useState(null); // 'uploading' | 'print' | 'save'
  const [previewRender, setPreviewRender] = useState(null); // { photoId, url, blob, width, height }
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef(null);

  const selectedPhoto = photos.find((photo) => photo.id === selectedPhotoId) || null;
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
  const perSheet = clampPerSheet(perSheetInput, maxPerSheet);
  const pieces = clampPieces(piecesInput);
  const isMulti = maxPerSheet > 1;
  const currency = pricing.currency || '৳';

  const cost = useMemo(
    () =>
      calculatePhotoCost(pricing, productKey, {
        pieces,
        perSheet,
        sheetKey,
        customWidthMm,
        customHeightMm,
      }),
    [pricing, productKey, pieces, perSheet, sheetKey, customWidthMm, customHeightMm],
  );
  const sheets = cost.copies;
  const totalPhotos = cost.totalPhotos;
  const sheetCounts = cost.sheetCounts || [];
  const lastSheetCount = sheetCounts[sheetCounts.length - 1] || 0;
  const previewSheetCount = Math.min(perSheet, pieces);
  const paperUnit = isMulti || product.isCustom ? 'sheet' : 'print';

  const previewReady = Boolean(
    selectedPhoto && previewRender && previewRender.photoId === selectedPhoto.id,
  );
  const previewFilter = editsCssFilter(
    { rotation, flipH, flipV, brightness, contrast, saturation, filter: filterPreset },
    colorMode,
  );

  // Geometry edits (rotate / flip) are rendered at high resolution for preview.
  useEffect(() => {
    let alive = true;
    let objectUrl = null;
    setPreviewRender(null);
    if (!selectedPhoto?.blob) return undefined;
    renderPhotoGeometry(selectedPhoto.blob, { rotation, flipH, flipV })
      .then((result) => {
        if (!alive) return;
        objectUrl = URL.createObjectURL(result.blob);
        setPreviewRender({
          photoId: selectedPhoto.id,
          url: objectUrl,
          blob: result.blob,
          width: result.width,
          height: result.height,
        });
      })
      .catch((error) => {
        if (alive) toast.error(error?.message || 'Could not prepare this photo for preview.');
      });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selectedPhoto?.id, selectedPhoto?.blob, rotation, flipH, flipV, toast]);

  const clampPerSheetToProduct = useCallback(() => {
    setPerSheetInput((current) => {
      const parsed = parseInt(current, 10);
      if (!Number.isFinite(parsed) || parsed < 1) return String(maxPerSheet);
      if (parsed > maxPerSheet) return String(maxPerSheet);
      return current;
    });
  }, [maxPerSheet]);

  useEffect(() => {
    if (productValid) clampPerSheetToProduct();
  }, [productValid, clampPerSheetToProduct]);

  const applyFrame = useCallback((frame) => {
    setZoom(clampZoom(frame.zoom));
    setPosX(clampPosition(frame.posX));
    setPosY(clampPosition(frame.posY));
    setAutoFaceState(frame.detected ? 'detected' : 'fallback');
  }, []);

  // Automatic face framing when enabled (new photos, product changes).
  useEffect(() => {
    if (!autoMode || !productValid || !previewReady || !previewRender?.blob) return undefined;
    let alive = true;
    const timer = window.setTimeout(async () => {
      setAutoBusy(true);
      try {
        const face = await detectFace(previewRender.blob);
        if (!alive) return;
        if (face) {
          applyFrame(
            computeAutoFrame({
              imageWidth: previewRender.width,
              imageHeight: previewRender.height,
              face,
              cellWidthMm: product.cellWidthMm,
              cellHeightMm: product.cellHeightMm,
            }),
          );
        } else {
          applyFrame({ zoom: 1, posX: 50, posY: 35, detected: false });
        }
      } catch {
        if (alive) applyFrame({ zoom: 1, posX: 50, posY: 35, detected: false });
      } finally {
        if (alive) setAutoBusy(false);
      }
    }, 180);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [
    autoMode,
    productValid,
    previewReady,
    previewRender?.blob,
    previewRender?.photoId,
    previewRender?.width,
    previewRender?.height,
    product.cellWidthMm,
    product.cellHeightMm,
    applyFrame,
  ]);

  const handleAutoFrame = async () => {
    if (!previewReady || !previewRender?.blob || !productValid || autoBusy) return;
    setAutoMode(true);
    setAutoBusy(true);
    try {
      const face = await detectFace(previewRender.blob);
      if (face) {
        applyFrame(
          computeAutoFrame({
            imageWidth: previewRender.width,
            imageHeight: previewRender.height,
            face,
            cellWidthMm: product.cellWidthMm,
            cellHeightMm: product.cellHeightMm,
          }),
        );
        toast.success('Face detected — fitted to the photo size.', 'success', { duration: 2800 });
      } else {
        applyFrame({ zoom: 1, posX: 50, posY: 35, detected: false });
        toast.info('No clear face was found — centred framing applied. Drag and zoom to adjust.');
      }
    } finally {
      setAutoBusy(false);
    }
  };

  const stopAuto = () => {
    if (autoMode) setAutoMode(false);
    setAutoFaceState('idle');
  };

  const handleUpload = async (file) => {
    if (!file || busy) return;
    setBusy('uploading');
    try {
      const photo = await uploadPhoto(file);
      setSelectedPhotoId(photo.id);
      setMissingSourceNote(false);
      setAutoMode(true);
      setAutoFaceState('idle');
      toast.success(`“${photo.name}” added to your photo library.`);
    } catch (error) {
      toast.error(error?.message || 'Could not add this photo.');
    } finally {
      setBusy(null);
    }
  };

  const handleFileInput = (event) => {
    const file = event.target.files?.[0] || null;
    event.target.value = '';
    if (file) handleUpload(file);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    const file = event.dataTransfer?.files?.[0];
    if (file) handleUpload(file);
  };

  const openPhotoPicker = () => {
    if (busy) return;
    void openPicker({
      input: fileInputRef.current,
      types: PICKER_TYPES.imageJpgPng,
      onFiles: (files) => {
        if (files[0]) handleUpload(files[0]);
      },
    });
  };

  const requestDeletePhoto = (photo) => {
    if (photoHasActiveOrders(photo.id)) {
      toast.error(
        'This photo has a pending photo order. Complete or cancel that order before deleting the photo.',
      );
      return;
    }
    setDeleteTarget(photo);
  };

  const confirmDeletePhoto = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const result = await deletePhoto(deleteTarget.id);
      if (!result.ok) {
        toast.error(result.error || 'Could not delete this photo.');
        return;
      }
      if (selectedPhotoId === deleteTarget.id) setSelectedPhotoId(null);
      if (sourceOrder?.photoId === deleteTarget.id) setMissingSourceNote(true);
      toast.success(`“${deleteTarget.name}” deleted from your photo library.`);
      setDeleteTarget(null);
    } catch (error) {
      toast.error(error?.message || 'Could not delete this photo.');
    } finally {
      setDeleting(false);
    }
  };

  const chooseProduct = (key) => {
    setProductKey(key);
    const nextProduct = resolvePhotoProduct(key, { sheetKey, customWidthMm, customHeightMm });
    const nextMax = Math.max(1, nextProduct.maxPerSheet || 1);
    setPerSheetInput(String(nextMax));
    setPiecesInput(String(nextMax));
    setAutoMode(true);
    setAutoFaceState('idle');
  };

  const applyCustomSize = (width, height, nextSheetKey = sheetKey) => {
    setCustomWidthInput(String(width));
    setCustomHeightInput(String(height));
    setSheetKey(nextSheetKey);
    setAutoMode(true);
    setAutoFaceState('idle');
  };

  const handleWidthChange = (raw) => {
    setCustomWidthInput(raw.replace(/[^\d.]/g, '').slice(0, 6));
    setAutoMode(true);
    setAutoFaceState('idle');
  };

  const handleHeightChange = (raw) => {
    setCustomHeightInput(raw.replace(/[^\d.]/g, '').slice(0, 6));
    setAutoMode(true);
    setAutoFaceState('idle');
  };

  const normalizeDimensionInput = (raw, axis) => {
    const safe = clampPhotoDimension(raw, axis === 'height' ? 45 : 35, axis);
    if (axis === 'height') setCustomHeightInput(String(safe));
    else setCustomWidthInput(String(safe));
  };

  const resetFraming = () => {
    setZoom(1);
    setPosX(50);
    setPosY(50);
    setAutoMode(false);
    setAutoFaceState('idle');
  };

  const resetTone = () => {
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setFilterPreset('original');
  };

  const handleAutoEnhance = async () => {
    if (!selectedPhoto?.blob || enhancing) return;
    setEnhancing(true);
    try {
      const suggestion = await suggestAutoEnhance(selectedPhoto.blob);
      setBrightness(suggestion.brightness);
      setContrast(suggestion.contrast);
      setSaturation(suggestion.saturation);
      toast.success('Auto enhance applied — brightness, contrast and colour balanced for this photo.');
    } catch (error) {
      toast.error(error?.message || 'Could not analyse this photo for auto enhance.');
    } finally {
      setEnhancing(false);
    }
  };

  const handleEditInEditor = async () => {
    if (!selectedPhoto?.blob) return;
    try {
      await stageEditorSource({
        blob: selectedPhoto.blob,
        name: selectedPhoto.name,
        kind: 'photo',
        source: 'photo',
        sourceId: selectedPhoto.id,
        returnTo: '/photos',
      });
      navigate('/editor');
    } catch (error) {
      toast.error(error?.message || 'Could not open this photo in the visual editor.');
    }
  };

  const resetAllEdits = () => {
    resetTone();
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
  };

  const rotateBy = (delta) => {
    setRotation((current) => normalizeRotation(current + delta));
    setAutoFaceState('idle');
  };

  const setPiecesValue = (value) => {
    setPiecesInput(String(clampPieces(value)));
  };

  const stepPieces = (delta) => {
    setPiecesValue(pieces + delta);
  };

  const setPerSheetValue = (value) => {
    setPerSheetInput(String(clampPerSheet(value, maxPerSheet)));
  };

  const stepPerSheet = (delta) => {
    setPerSheetValue(perSheet + delta);
  };

  const buildPhotoPayload = () => {
    const edits = normalizePhotoEdits({
      rotation,
      flipH,
      flipV,
      brightness,
      contrast,
      saturation,
      filter: filterPreset,
    });
    return {
      category: 'photo',
      photoId: selectedPhoto.id,
      photoName: selectedPhoto.name,
      documentId: null,
      documentName: `${product.short} · ${selectedPhoto.name}`,
      documentKind: 'image',
      documentMime: selectedPhoto.mime,
      documentSize: selectedPhoto.size,
      documentPages: 1,
      options: {
        productKey: product.key,
        productLabel: product.label,
        productShort: product.short,
        productSize: product.sizeLabel,
        paperSize: product.paperLabel,
        colorMode,
        copies: sheets,
        pieces: totalPhotos,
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
        zoom: Math.round(zoom * 100) / 100,
        posX,
        posY,
        guides: Boolean(guides && isMulti),
        rotation: edits.rotation,
        flipH: edits.flipH,
        flipV: edits.flipV,
        brightness: edits.brightness,
        contrast: edits.contrast,
        saturation: edits.saturation,
        filter: edits.filter,
        autoFrame: Boolean(autoMode),
      },
      pricing: {
        currency,
        rate: cost.rate,
        pagesPerCopy: perSheet,
        copies: sheets,
        printedSides: sheets,
        sheets,
        copiesPerSheet: perSheet,
        totalPhotos,
        subtotal: cost.subtotal,
        discountPct: 0,
        discount: 0,
        total: cost.total,
      },
    };
  };

  const handleSaveOrder = async () => {
    if (!selectedPhoto || !productValid || busy) return;
    setBusy('save');
    try {
      const order = await addOrder(buildPhotoPayload());
      toast.success(
        `Photo order ${order.orderNumber} saved · ${formatMoney(
          order.pricing.total,
          order.pricing.currency,
        )}`,
      );
      navigate('/orders');
    } catch (error) {
      toast.error(error?.message || 'Could not save this photo order.');
    } finally {
      setBusy(null);
    }
  };

  const handlePrintNow = async () => {
    if (!selectedPhoto || !productValid || !previewReady || busy) return;
    setBusy('print');
    let savedOrder = null;
    try {
      const payload = buildPhotoPayload();
      savedOrder = await addOrder(payload);
      if (prefersPrintSheet()) {
        toast.success(
          `Photo order ${savedOrder.orderNumber} saved · ${formatMoney(
            savedOrder.pricing.total,
            savedOrder.pricing.currency,
          )}. Print sheet opened — choose a printer installed on your computer by name.`,
          'success',
          { duration: 6500 },
        );
        navigate(printSheetPath(savedOrder.id));
        return;
      }
      const job = await buildPhotoPrintJob({
        blob: selectedPhoto.blob,
        ...payload.options,
      });
      await printJob(job.element, { pageCss: job.pageCss });
      toast.success(
        `Photo order ${savedOrder.orderNumber} saved · ${formatMoney(
          savedOrder.pricing.total,
          savedOrder.pricing.currency,
        )}. Print dialog opened for ${payload.options.copies} sheet${
          payload.options.copies === 1 ? '' : 's'
        } (${payload.options.pieces} photo${payload.options.pieces === 1 ? '' : 's'}).`,
        'success',
        { duration: 6000 },
      );
      navigate('/orders');
    } catch (error) {
      if (savedOrder) {
        toast.error(
          `Order ${savedOrder.orderNumber} was saved, but the print dialog could not be opened. Find it in Orders and print it again.`,
        );
        navigate('/orders');
      } else {
        toast.error(error?.message || 'Could not prepare this photo for printing.');
      }
    } finally {
      setBusy((current) => (current === 'print' ? null : current));
    }
  };

  const hasEdits = hasAnyPhotoEdits(
    { rotation, flipH, flipV, brightness, contrast, saturation, filter: filterPreset },
    colorMode,
  );
  const autoStatusText = autoBusy
    ? 'Detecting face and fitting the photo…'
    : autoFaceState === 'detected'
      ? `Face detected — auto-framed for ${product.valid && product.sizeLabel ? product.sizeLabel : 'this print'}.`
      : autoFaceState === 'fallback'
        ? 'No clear face found — centred framing applied. Use zoom and move sliders to fine-tune.'
        : autoMode
          ? 'Auto face framing is on — choose a photo or change the size.'
          : 'Manual framing. Tap Auto frame to detect the face and fit it automatically.';

  return (
    <div className="bg-slate-50">
      <section className="border-b border-slate-200/70 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-600">
                Photo press studio
              </p>
              <h1 className="mt-1.5 text-3xl font-extrabold tracking-[-0.03em] text-slate-900 sm:text-4xl">
                Passport, custom-size &amp; edited photo prints
              </h1>
              <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-slate-500">
                Upload any photo, let Auto frame fit the face for passport, stamp, PAN or any custom
                millimetre size, edit it at high resolution, then print 1, 2, 3… pieces on 4R, 5R,
                6R, 8R, A4 or A3 — or send it from your phone to a printer installed on your
                computer.
              </p>
              {sourceOrder && (
                <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800 ring-1 ring-inset ring-amber-600/15">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Prefilled from order {sourceOrder.orderNumber}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/photos/mix"
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 transition hover:border-blue-300 hover:bg-blue-100"
                title="Put 2, 3 or more people’s photos together on one sheet — one copy each"
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                Group sheet · 2–3 people together
              </Link>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                Photos stay on this device
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                <ScanFace className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
                Auto face framing
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                <Ruler className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
                Any custom mm size
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)] xl:items-start">
          <div className="space-y-5">
            {/* Step 1 — photo library */}
            <section className="card p-5 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600">
                    Step 1 · Photo
                  </p>
                  <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">
                    Choose a photo
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    JPG, JPEG or PNG up to 50 MB. Your original stays private in this browser and is
                    never overwritten by edits.
                  </p>
                </div>
                <input
                  id="photo-upload-input"
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                  className="sr-only"
                  disabled={Boolean(busy)}
                  onChange={handleFileInput}
                  aria-label="Upload photo"
                />
                <button
                  type="button"
                  onClick={openPhotoPicker}
                  disabled={Boolean(busy)}
                  className="btn btn-primary h-10 shrink-0 px-4 text-xs"
                >
                  {busy === 'uploading' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="h-4 w-4" aria-hidden="true" />
                  )}
                  {busy === 'uploading' ? 'Uploading…' : 'Upload photo'}
                </button>
              </div>

              <div
                role="button"
                tabIndex={0}
                aria-label="Upload a photo"
                onClick={openPhotoPicker}
                onKeyDown={pickerKeyDown(openPhotoPicker)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={handleDrop}
                className={`mt-4 flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-4 text-center transition hover:border-blue-300 hover:bg-blue-50/40 ${busy ? 'cursor-wait' : 'cursor-pointer'}`}
              >
                <Camera className="h-5 w-5 text-slate-400" aria-hidden="true" />
                <p className="text-xs font-semibold text-slate-600">
                  Drag &amp; drop a photo here, or{' '}
                  <span className="font-bold text-blue-600 underline-offset-2 hover:underline">
                    click to upload
                  </span>
                </p>
                <p className="text-[11px] text-slate-400">
                  Best results: a clear, front-facing photo with some space around the head.
                </p>
              </div>

              {missingSourceNote && !selectedPhoto && (
                <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-800">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  The photo from that order is no longer in your library. Upload it again to reuse
                  the order&apos;s size, edits and framing settings.
                </p>
              )}

              {photos.length > 0 ? (
                <div className="thin-scrollbar mt-4 grid max-h-[300px] grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3">
                  {photos.map((photo) => (
                    <PhotoThumb
                      key={photo.id}
                      photo={photo}
                      selected={photo.id === selectedPhotoId}
                      onSelect={(item) => {
                        setSelectedPhotoId(item.id);
                        setMissingSourceNote(false);
                        setAutoMode(true);
                        setAutoFaceState('idle');
                      }}
                      onDelete={requestDeletePhoto}
                    />
                  ))}
                </div>
              ) : (
                <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-500">
                  No photos yet. Upload a JPG or PNG to start your first press sheet.
                </p>
              )}
              {selectedPhoto && (
                <div className="mt-3 space-y-2.5">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Selected: {selectedPhoto.name}
                    {selectedPhoto.width && selectedPhoto.height
                      ? ` · original ${selectedPhoto.width} × ${selectedPhoto.height} px`
                      : ''}
                  </p>
                  <button
                    type="button"
                    onClick={handleEditInEditor}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs font-extrabold text-blue-700 transition hover:border-blue-300 hover:bg-blue-100"
                  >
                    <Brush className="h-4 w-4" aria-hidden="true" />
                    Edit in visual editor
                  </button>
                </div>
              )}
            </section>

            {/* Step 2 — product / custom size */}
            <section className="card p-5 sm:p-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600">
                Step 2 · Size &amp; press sheet
              </p>
              <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">
                Choose a photo product
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Pick a ready-made size or set any custom width × height in millimetres. For custom
                sizes choose the photo paper sheet and the best grid is calculated automatically.
              </p>

              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {[...PHOTO_KEYS, 'custom'].map((key) => {
                  const item =
                    key === 'custom'
                      ? customPreviewProduct
                      : PHOTO_PRODUCTS[key];
                  const active = productKey === key;
                  const rate = Number(pricing.photo?.[item.rateKey]) || 0;
                  const title =
                    key === 'custom'
                      ? item.valid
                        ? `Custom · ${item.sizeLabel}`
                        : 'Custom size (mm)'
                      : item.short;
                  const detail =
                    key === 'custom'
                      ? item.valid
                        ? `${item.cellWidthMm} × ${item.cellHeightMm} mm · up to ${item.maxPerSheet} per ${PHOTO_CUSTOM_SHEETS[sheetKey].label} sheet`
                        : 'Any width × height in mm — adjust to fit the chosen sheet'
                      : item.detail;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => chooseProduct(key)}
                      aria-pressed={active}
                      className={`relative cursor-pointer rounded-2xl border p-3.5 text-left transition-all ${
                        active
                          ? 'border-blue-600 bg-blue-50/70 shadow-[0_12px_28px_-20px_rgba(37,99,235,0.9)] ring-2 ring-blue-600/10'
                          : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/30'
                      }`}
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[13px] font-extrabold leading-tight text-slate-900">
                          {key === 'custom' && (
                            <Ruler className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                          )}
                          {title}
                        </span>
                        {active && (
                          <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-blue-600 text-white">
                            <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block text-[11px] leading-snug text-slate-500">
                        {detail}
                      </span>
                      <span className="mt-2.5 flex items-baseline justify-between gap-2">
                        <span className="text-base font-extrabold tracking-tight text-slate-900">
                          {formatMoney(rate, currency)}
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          {key === 'custom' || item.maxPerSheet > 1 || item.copiesPerSheet > 1 ? 'per sheet' : 'per print'}
                        </span>
                      </span>
                    </button>
                  );
                })}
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
                        id="custom-width-mm"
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
                        id="custom-height-mm"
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
                      id="custom-photo-sheet"
                      value={sheetKey}
                      onChange={(event) => {
                        setSheetKey(event.target.value);
                        setAutoMode(true);
                        setAutoFaceState('idle');
                      }}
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
                      → up to <strong className="font-extrabold">{product.maxPerSheet}</strong> photos
                      of {product.cellWidthMm} × {product.cellHeightMm} mm fit on a{' '}
                      {PHOTO_CUSTOM_SHEETS[product.sheetKey].label} sheet (
                      {formatPhotoMm(product.sheetWidthMm)} × {formatPhotoMm(product.sheetHeightMm)} mm).
                      Billed at {formatMoney(cost.rate, currency)} per {product.sheetKey.toUpperCase()}{' '}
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

            {/* Step 3 — framing, edits & quantity */}
            <section className="card p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600">
                    Step 3 · Editing, framing &amp; quantity
                  </p>
                  <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">
                    Auto frame, edit like a studio &amp; choose pieces
                  </h2>
                </div>
                <button
                  type="button"
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-slate-500 transition hover:bg-slate-100 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                  onClick={resetAllEdits}
                  disabled={!hasEdits || Boolean(busy)}
                  title="Reset rotation, flip and tone adjustments"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset edits
                </button>
              </div>

              <div className="mt-4 space-y-5">
                {/* Auto framing */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                      <ScanFace className="h-4 w-4 text-blue-600" aria-hidden="true" />
                      Auto face framing
                    </p>
                    <button
                      type="button"
                      className="btn btn-secondary h-9 px-3 text-[11px]"
                      onClick={handleAutoFrame}
                      disabled={!previewReady || !productValid || Boolean(busy) || autoBusy}
                      title="Detect the face and fit it for passport or custom size"
                    >
                      {autoBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {autoBusy ? 'Framing…' : 'Auto frame'}
                    </button>
                  </div>
                  <p
                    className={`mt-2 flex items-start gap-1.5 rounded-xl px-3 py-2 text-[11px] leading-relaxed ${
                      autoFaceState === 'detected'
                        ? 'bg-emerald-50 text-emerald-800'
                        : autoFaceState === 'fallback'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-slate-50 text-slate-500'
                    }`}
                    role="status"
                  >
                    {autoBusy ? (
                      <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                    ) : (
                      <ScanFace className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{autoStatusText}</span>
                  </p>

                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold text-slate-500 transition hover:bg-slate-100 hover:text-blue-700"
                        onClick={resetFraming}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Reset framing
                      </button>
                    </div>
                    <SliderField
                      id="photo-zoom"
                      label="Zoom"
                      icon={ZoomIn}
                      value={zoom}
                      min="1"
                      max="4"
                      step="0.01"
                      display={`${Math.round(zoom * 100)}%`}
                      onChange={(value) => {
                        setZoom(clampZoom(value));
                        stopAuto();
                      }}
                    />
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <SliderField
                        id="photo-pos-x"
                        label="Move left / right"
                        icon={Move}
                        value={posX}
                        min="0"
                        max="100"
                        step="1"
                        display={`${posX}%`}
                        onChange={(value) => {
                          setPosX(clampPosition(value));
                          stopAuto();
                        }}
                      />
                      <SliderField
                        id="photo-pos-y"
                        label="Move up / down"
                        icon={Move}
                        value={posY}
                        min="0"
                        max="100"
                        step="1"
                        display={`${posY}%`}
                        onChange={(value) => {
                          setPosY(clampPosition(value));
                          stopAuto();
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-100" />

                {/* Rotate & flip */}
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
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Left 90°
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary h-10 px-3 text-[11px]"
                      onClick={() => rotateBy(90)}
                      aria-label="Rotate right 90 degrees"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Right 90°
                    </button>
                    <button
                      type="button"
                      className={`btn h-10 px-3 text-[11px] ${
                        flipH ? 'border-blue-600 bg-blue-50 text-blue-700' : 'btn-secondary'
                      }`}
                      onClick={() => setFlipH((value) => !value)}
                      aria-pressed={flipH}
                    >
                      <FlipHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      Flip H
                    </button>
                    <button
                      type="button"
                      className={`btn h-10 px-3 text-[11px] ${
                        flipV ? 'border-blue-600 bg-blue-50 text-blue-700' : 'btn-secondary'
                      }`}
                      onClick={() => setFlipV((value) => !value)}
                      aria-pressed={flipV}
                    >
                      <FlipVertical className="h-3.5 w-3.5" aria-hidden="true" />
                      Flip V
                    </button>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400">
                    Rotation: {rotation}° · Edits are baked into the print copy at high resolution;
                    your original photo is untouched.
                  </p>
                </div>

                <div className="border-t border-slate-100" />

                {/* Colour & tone */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                      Colour &amp; tone
                    </p>
                    <button
                      type="button"
                      className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold text-slate-500 transition hover:bg-slate-100 hover:text-blue-700"
                      onClick={resetTone}
                    >
                      Reset tone
                    </button>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-pressed={colorMode === 'color'}
                      onClick={() => setColorMode('color')}
                      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                        colorMode === 'color'
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                      }`}
                    >
                      <Palette className="h-4 w-4" aria-hidden="true" />
                      Colour
                    </button>
                    <button
                      type="button"
                      aria-pressed={colorMode === 'bw'}
                      onClick={() => setColorMode('bw')}
                      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                        colorMode === 'bw'
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                      }`}
                    >
                      <Contrast className="h-4 w-4" aria-hidden="true" />
                      Black &amp; White
                    </button>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-3">
                    <SliderField
                      id="photo-brightness"
                      label="Brightness"
                      icon={SunMedium}
                      value={brightness}
                      min="50"
                      max="150"
                      display={`${brightness}%`}
                      onChange={(value) => setBrightness(Math.round(clampNumber(value, 50, 150, 100)))}
                    />
                    <SliderField
                      id="photo-contrast"
                      label="Contrast"
                      icon={Contrast}
                      value={contrast}
                      min="50"
                      max="150"
                      display={`${contrast}%`}
                      onChange={(value) => setContrast(Math.round(clampNumber(value, 50, 150, 100)))}
                    />
                    <SliderField
                      id="photo-saturation"
                      label="Saturation"
                      icon={Palette}
                      value={saturation}
                      min="0"
                      max="200"
                      display={`${saturation}%`}
                      onChange={(value) => setSaturation(Math.round(clampNumber(value, 0, 200, 100)))}
                    />
                  </div>

                  <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                        <Wand2 className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                        One-tap looks &amp; auto enhance
                      </p>
                      <button
                        type="button"
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-blue-700 transition hover:border-blue-300 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                        onClick={handleAutoEnhance}
                        disabled={!selectedPhoto || enhancing}
                        title="Balance brightness, contrast and colour automatically for this photo"
                      >
                        {enhancing ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {enhancing ? 'Analysing…' : 'Auto enhance'}
                      </button>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {PHOTO_FILTERS.map((preset) => (
                        <button
                          key={preset.key}
                          type="button"
                          onClick={() => setFilterPreset(preset.key)}
                          aria-pressed={filterPreset === preset.key}
                          className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                            filterPreset === preset.key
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
                    <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                      Black &amp; White is applied when printing; saturation has no effect while B&amp;W
                      is selected.
                    </p>
                  )}
                </div>

                <div className="border-t border-slate-100" />

                {/* Quantity */}
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                    <Scissors className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                    Quantity — 1 piece, 2 pieces, 3 pieces… any amount
                  </p>

                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="photo-pieces" className="label mb-1 block">
                        Total photos / pieces
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
                          <button
                            type="button"
                            className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-slate-600 transition hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-35"
                            onClick={() => stepPieces(-1)}
                            disabled={pieces <= 1}
                            aria-label="Decrease total photos"
                          >
                            <Minus className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <input
                            id="photo-pieces"
                            type="text"
                            inputMode="numeric"
                            value={piecesInput}
                            onChange={(event) =>
                              setPiecesInput(event.target.value.replace(/\D/g, '').slice(0, 3))
                            }
                            onBlur={() => setPiecesInput(String(pieces))}
                            className="h-9 w-12 border-0 bg-transparent text-center text-sm font-extrabold text-slate-900 outline-none"
                            aria-label="Total photos or pieces"
                          />
                          <button
                            type="button"
                            className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-slate-600 transition hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-35"
                            onClick={() => stepPieces(1)}
                            disabled={pieces >= 999}
                            aria-label="Increase total photos"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                        <span className="text-xs font-medium text-slate-500">
                          = {totalPhotos} photo{totalPhotos === 1 ? '' : 's'} on {sheets} sheet
                          {sheets === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {PIECE_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setPiecesValue(preset)}
                            aria-pressed={pieces === preset}
                            className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                              pieces === preset
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700'
                            }`}
                          >
                            {`${preset} ${preset === 1 ? 'copy' : 'copies'}`}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label htmlFor="photo-per-sheet" className="label mb-0">
                          Photos on each sheet
                        </label>
                        <button
                          type="button"
                          className="cursor-pointer rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40"
                          onClick={() => setPerSheetValue(maxPerSheet)}
                          disabled={perSheet >= maxPerSheet}
                          title={`Use the full ${maxPerSheet}-photo grid on every sheet`}
                        >
                          Max {maxPerSheet}
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
                          <button
                            type="button"
                            className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-slate-600 transition hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-35"
                            onClick={() => stepPerSheet(-1)}
                            disabled={perSheet <= 1}
                            aria-label="Decrease photos per sheet"
                          >
                            <Minus className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <input
                            id="photo-per-sheet"
                            type="text"
                            inputMode="numeric"
                            value={perSheetInput}
                            onChange={(event) =>
                              setPerSheetInput(event.target.value.replace(/\D/g, '').slice(0, 3))
                            }
                            onBlur={() => setPerSheetInput(String(perSheet))}
                            className="h-9 w-12 border-0 bg-transparent text-center text-sm font-extrabold text-slate-900 outline-none"
                            aria-label="Photos printed on each sheet"
                          />
                          <button
                            type="button"
                            className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-slate-600 transition hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-35"
                            onClick={() => stepPerSheet(1)}
                            disabled={perSheet >= maxPerSheet}
                            aria-label="Increase photos per sheet"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                        <span className="text-xs font-medium text-slate-500">
                          of {maxPerSheet} max on {PHOTO_CUSTOM_SHEETS[product.sheetKey]?.label || 'this sheet'}
                        </span>
                      </div>
                      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                        {pieces} photo{pieces === 1 ? '' : 's'} →{' '}
                        <strong className="font-bold text-slate-700">
                          {sheets} sheet{sheets === 1 ? '' : 's'}
                        </strong>
                        {perSheet > 1
                          ? ` (${perSheet} per sheet${
                              pieces > perSheet && lastSheetCount !== perSheet
                                ? `, last sheet ${lastSheetCount}`
                                : ''
                            })`
                          : ''}
                        .
                      </p>
                    </div>
                  </div>

                  {isMulti && (
                    <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <input
                        type="checkbox"
                        checked={guides}
                        onChange={(event) => setGuides(event.target.checked)}
                        className="mt-0.5 h-4 w-4 cursor-pointer rounded border-slate-300 accent-blue-600"
                      />
                      <span>
                        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                          <Scissors className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          Add cutting guides
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500">
                          Faint border lines around each photo help when cutting by hand. Sheets
                          with only one photo print without guides.
                        </span>
                      </span>
                    </label>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Live preview + cost */}
          <aside className="card overflow-hidden xl:sticky xl:top-24">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                  Live press sheet preview
                </p>
                <h2 className="mt-0.5 text-base font-extrabold tracking-tight text-slate-900">
                  {product.label}
                </h2>
              </div>
              <span className="chip bg-blue-50 text-blue-700">
                {product.cellWidthMm} × {product.cellHeightMm} mm
              </span>
            </div>

            <div className="bg-gradient-to-b from-slate-100 to-slate-50 p-5 sm:p-7">
              <div
                className={`mx-auto w-full ${
                  product.sheetWidthMm > product.sheetHeightMm ? 'max-w-[450px]' : 'max-w-[285px]'
                }`}
              >
                <div className="rounded-[20px] border border-slate-200/80 bg-slate-200/70 p-3 shadow-inner">
                  {productValid && previewReady ? (
                    <div className="relative overflow-hidden rounded-lg shadow-[0_18px_38px_-20px_rgba(15,23,42,0.55)] ring-1 ring-slate-300/70">
                      <PhotoSheet
                        src={previewRender.url}
                        product={product}
                        count={previewSheetCount}
                        zoom={zoom}
                        posX={posX}
                        posY={posY}
                        colorMode={colorMode}
                        guides={Boolean(guides && isMulti)}
                        imageFilter={previewFilter}
                        mode="preview"
                      />
                      {hasEdits && (
                        <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-slate-900/75 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur">
                          Edited
                        </span>
                      )}
                    </div>
                  ) : (
                    <div
                      className="grid place-items-center rounded-lg border-2 border-dashed border-slate-300 bg-white p-6 text-center"
                      style={{
                        aspectRatio: `${product.sheetWidthMm || 152} / ${product.sheetHeightMm || 102}`,
                      }}
                    >
                      <div>
                        {selectedPhoto && !productValid ? (
                          <Ruler className="mx-auto h-7 w-7 text-rose-300" aria-hidden="true" />
                        ) : selectedPhoto ? (
                          <Loader2 className="mx-auto h-7 w-7 animate-spin text-blue-300" aria-hidden="true" />
                        ) : (
                          <Camera className="mx-auto h-7 w-7 text-slate-300" aria-hidden="true" />
                        )}
                        <p className="mt-2 text-xs font-bold text-slate-600">
                          {selectedPhoto && !productValid
                            ? 'Adjust the custom size to see the press sheet'
                            : selectedPhoto
                              ? 'Preparing high-resolution preview…'
                              : 'Choose a photo to see this press sheet'}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400">
                          {product.detail}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
                <p className="mt-3 text-center text-[11px] font-medium leading-relaxed text-slate-500">
                  {product.paperLabel} ·{' '}
                  {isMulti
                    ? `${product.cols} × ${product.rows} grid · ${perSheet} photos on this sheet`
                    : 'Full-sheet photo print'}
                  {sheets > 1 ? ` · showing sheet 1 of ${sheets}` : ''}
                </p>
              </div>
            </div>

            <div className="p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-800">Cost estimate</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                    {product.pressNote}
                  </p>
                </div>
                <span className="chip shrink-0 bg-blue-50 text-blue-700">
                  {isMulti || product.isCustom ? `${perSheet} / sheet` : 'Per print'}
                </span>
              </div>

              <dl className="mt-3 space-y-2 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50/90 to-sky-50/70 p-4 text-[13px]">
                <div className="flex items-start justify-between gap-3 text-slate-600">
                  <dt>
                    {formatMoney(cost.rate, currency)} × {sheets}{' '}
                    {paperUnit}
                    {sheets === 1 ? '' : 's'}
                  </dt>
                  <dd className="shrink-0 font-semibold text-slate-800">
                    {formatMoney(cost.subtotal, currency)}
                  </dd>
                </div>
                <div className="flex items-end justify-between gap-3 border-t border-blue-200/70 pt-3">
                  <dt>
                    <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                      Total cost
                    </span>
                    <span className="mt-1 block text-[11px] text-slate-500">
                      {formatMoney(cost.rate, currency)} per {paperUnit} · single-sided
                    </span>
                  </dt>
                  <dd className="text-2xl font-extrabold tracking-tight text-blue-700 sm:text-[28px]">
                    {formatMoney(cost.total, currency)}
                  </dd>
                </div>
              </dl>

              <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500">
                {productValid
                  ? `${totalPhotos} photo${totalPhotos === 1 ? '' : 's'} total → ${sheets} ${paperUnit}${
                      sheets === 1 ? '' : 's'
                    }${
                      perSheet > 1
                        ? ` (${perSheet} per sheet${
                            totalPhotos > perSheet && lastSheetCount !== perSheet
                              ? `, last sheet ${lastSheetCount}`
                              : ''
                          })`
                        : ''
                    }. Photo ${paperUnit}s are single-sided.`
                  : product.invalidReason}
              </p>

              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  className="btn btn-primary h-12 text-[15px]"
                  onClick={handlePrintNow}
                  disabled={!selectedPhoto || !productValid || !previewReady || Boolean(busy)}
                  title={
                    selectedPhoto
                      ? 'Save this order and open the print dialog or phone print sheet'
                      : 'Choose a photo first'
                  }
                >
                  {busy === 'print' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Preparing…
                    </>
                  ) : (
                    <>
                      <Printer className="h-4 w-4" aria-hidden="true" />
                      Print now
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary h-12 text-[15px]"
                  onClick={handleSaveOrder}
                  disabled={!selectedPhoto || !productValid || Boolean(busy)}
                >
                  {busy === 'save' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Saving…
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" aria-hidden="true" />
                      Save order
                    </>
                  )}
                </button>
              </div>

              {!selectedPhoto && (
                <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-center text-[11px] font-semibold text-amber-800">
                  Upload or select a photo above to print or save.
                </p>
              )}
              {selectedPhoto && !productValid && (
                <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-center text-[11px] font-semibold text-rose-700">
                  This custom size does not fit the chosen sheet. Make the photo smaller or pick a
                  bigger sheet.
                </p>
              )}

              <p className="mt-3 flex items-start justify-center gap-1.5 text-center text-[11px] leading-relaxed text-slate-400">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Print now saves the order and opens the print sheet / browser dialog at{' '}
                {formatPhotoMm(product.sheetWidthMm)} × {formatPhotoMm(product.sheetHeightMm)} mm
                with zero margins. On a phone, choose a printer installed on your computer by name.
              </p>
            </div>
          </aside>
        </div>
      </section>

      {deleteTarget && (
        <ConfirmDialog
          title="Delete this photo?"
          message={
            <>
              “<strong className="font-semibold text-slate-700">{deleteTarget.name}</strong>” will be
              removed from your photo library on this device. Orders already saved keep their cost
              but will no longer be able to reprint from this photo.
            </>
          }
          confirmLabel="Delete photo"
          loading={deleting}
          onConfirm={confirmDeletePhoto}
          onClose={() => !deleting && setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
