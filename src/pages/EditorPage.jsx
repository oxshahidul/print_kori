import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Blend,
  Brush,
  Check,
  Circle,
  Crop,
  Diamond,
  Download,
  Eraser,
  EyeOff,
  FileDown,
  FlipHorizontal,
  FlipVertical,
  FolderOpen,
  Hand,
  Highlighter,
  Loader2,
  Lock,
  Minus,
  Monitor,
  MousePointer2,
  PaintBucket,
  PenTool,
  Pipette,
  Printer,
  Redo2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  SlidersHorizontal,
  Square,
  Stamp,
  Star,
  SunMedium,
  Triangle,
  Type,
  Undo2,
  Unlock,
  Wand2,
  Waves,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import EditorStartScreen from '../components/editor/EditorStartScreen';
import { useApp } from '../context/AppContext';
import { usePrint } from '../context/PrintContext';
import { useToast } from '../context/ToastContext';
import { blobToDataUrl, downloadBlob } from '../lib/format';
import { renderPdfPageToBlob } from '../lib/pdf';
import { suggestAutoEnhance } from '../lib/photoEditor';
import { fetchInstalledPrinters, sendPdfToPrinter } from '../lib/printBridge';
import { PAPER_SIZES } from '../lib/print';
import { stageDocumentDraft, takeEditorSource } from '../lib/editorSession';
import { prepareDocumentFile } from '../lib/documentConverter';
import {
  DEFAULT_EDITOR_ADJUST,
  EDITOR_COLOR_SWATCHES,
  EDITOR_FONTS,
  EDITOR_LOOKS,
  EDITOR_MAX_RESIZE,
  EDITOR_MIN_DIMENSION,
  EDITOR_PAPER_PRESETS,
  SIGNATURE_FONT,
  bakeEditorAdjustments,
  buildPdfFromCanvas,
  canvasToBlob,
  copyCanvas,
  createBlankCanvas,
  cropCanvasRegion,
  drawGradientOnCanvas,
  drawShape,
  drawTextOnCanvas,
  editorAdjustCss,
  flattenCanvas,
  flipCanvas,
  floodFillCanvas,
  hasEditorAdjust,
  loadBlobToCanvas,
  loadImageUrl,
  normalizeHex,
  placeCanvasOnPage,
  replaceCanvasContent,
  resolveEditorPage,
  resizeCanvasTo,
  rgbToHex,
  rotateCanvas,
  stampBrush,
  strokeBrushSegment,
} from '../lib/visualEditor';

const TOOL_GROUPS = [
  ['hand', 'select', 'crop'],
  ['brush', 'eraser', 'highlighter', 'clone', 'blur'],
  ['eyedropper', 'bucket', 'gradient'],
  ['line', 'arrow', 'rect', 'ellipse', 'triangle', 'diamond', 'star', 'text'],
];

const TOOLS = [
  {
    key: 'hand',
    label: 'Pan',
    icon: Hand,
    shortcut: 'H',
    hint: 'Drag to move around the canvas. Hold Space with any tool to pan temporarily.',
  },
  {
    key: 'select',
    label: 'Select',
    icon: MousePointer2,
    shortcut: 'V',
    hint: 'Drag on the canvas to select an area. Then fill, erase or crop it.',
  },
  {
    key: 'crop',
    label: 'Crop',
    icon: Crop,
    shortcut: 'C',
    hint: 'Drag over the area to keep, then press Apply crop.',
  },
  {
    key: 'brush',
    label: 'Brush',
    icon: Brush,
    shortcut: 'B',
    hint: 'Paint freehand with your chosen colour, size and softness.',
  },
  {
    key: 'eraser',
    label: 'Eraser',
    icon: Eraser,
    shortcut: 'E',
    hint: 'Rub out pixels to transparency. Softness controls the edge.',
  },
  {
    key: 'highlighter',
    label: 'Marker',
    icon: Highlighter,
    shortcut: 'Y',
    hint: 'Draw translucent highlighter strokes. Great for marking documents.',
  },
  {
    key: 'clone',
    label: 'Clone',
    icon: Stamp,
    shortcut: 'S',
    hint: 'Alt+click (or Option+click) to set the source point, then paint to copy pixels from there.',
  },
  {
    key: 'blur',
    label: 'Blur',
    icon: Waves,
    shortcut: 'R',
    hint: 'Brush over an area to blur it. Use Size and Blur strength to control the effect.',
  },
  {
    key: 'eyedropper',
    label: 'Pick',
    icon: Pipette,
    shortcut: 'I',
    hint: 'Click any colour on the canvas to pick it.',
  },
  {
    key: 'bucket',
    label: 'Fill',
    icon: PaintBucket,
    shortcut: 'G',
    hint: 'Click a region to flood fill it with the primary colour.',
  },
  {
    key: 'gradient',
    label: 'Gradient',
    icon: Blend,
    shortcut: 'D',
    hint: 'Drag from start to end to fill the canvas with a linear gradient.',
  },
  {
    key: 'line',
    label: 'Line',
    icon: Minus,
    shortcut: 'L',
    hint: 'Drag to draw a straight line. Hold Shift to snap to 45°.',
  },
  {
    key: 'arrow',
    label: 'Arrow',
    icon: ArrowUpRight,
    shortcut: 'A',
    hint: 'Drag to draw an arrow. Hold Shift to snap to 45°.',
  },
  {
    key: 'rect',
    label: 'Rectangle',
    icon: Square,
    shortcut: 'U',
    hint: 'Drag to draw a rectangle. Hold Shift for a square.',
  },
  {
    key: 'ellipse',
    label: 'Ellipse',
    icon: Circle,
    shortcut: 'O',
    hint: 'Drag to draw an ellipse. Hold Shift for a circle.',
  },
  {
    key: 'triangle',
    label: 'Triangle',
    icon: Triangle,
    shortcut: '',
    hint: 'Drag to draw a triangle. Hold Shift to keep equal sides.',
  },
  {
    key: 'diamond',
    label: 'Diamond',
    icon: Diamond,
    shortcut: '',
    hint: 'Drag to draw a diamond shape.',
  },
  {
    key: 'star',
    label: 'Star',
    icon: Star,
    shortcut: '',
    hint: 'Drag to draw a star shape.',
  },
  {
    key: 'text',
    label: 'Text',
    icon: Type,
    shortcut: 'T',
    hint: 'Click on the canvas to add text. Choose a preset or custom font below.',
  },
];

const TOOL_BY_KEY = Object.fromEntries(TOOLS.map((item) => [item.key, item]));
const PANEL_TABS = [
  { key: 'tool', label: 'Tool', icon: SlidersHorizontal },
  { key: 'adjust', label: 'Adjust', icon: SunMedium },
  { key: 'canvas', label: 'Canvas', icon: Crop },
  { key: 'export', label: 'Export', icon: FileDown },
];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function stripExtension(name) {
  return String(name || 'Untitled').replace(/\.[^.]+$/, '');
}

function makeExportName(name) {
  const base = stripExtension(name)
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  return `${base || 'edited-image'}-edited`;
}

function snapshotCanvas(canvas) {
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: canvas.width,
    height: canvas.height,
  };
}

function rectFromPoints(start, end, canvas, shift = false) {
  let dx = end.x - start.x;
  let dy = end.y - start.y;
  if (shift) {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    dx = (dx < 0 ? -1 : 1) * side;
    dy = (dy < 0 ? -1 : 1) * side;
  }
  const left = Math.min(start.x, start.x + dx);
  const top = Math.min(start.y, start.y + dy);
  const width = Math.min(Math.abs(dx), canvas.width - Math.max(0, left));
  const height = Math.min(Math.abs(dy), canvas.height - Math.max(0, top));
  return {
    x: Math.max(0, Math.min(canvas.width, left)),
    y: Math.max(0, Math.min(canvas.height, top)),
    width: Math.max(0, width),
    height: Math.max(0, height),
  };
}

function stampClone(ctx, source, point, offset, options) {
  const radius = Math.max(0.5, Number(options.size) / 2);
  const alpha = Math.max(0, Math.min(1, Number(options.opacity)));
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(source, offset.x, offset.y);
  ctx.restore();
}

function stampCloneSegment(ctx, source, from, to, offset, options) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  const step = Math.max(2, Number(options.size) * 0.2);
  const steps = Math.max(1, Math.ceil(distance / step));
  for (let index = 0; index <= steps; index += 1) {
    const t = steps ? index / steps : 0;
    stampClone(ctx, source, { x: from.x + dx * t, y: from.y + dy * t }, offset, options);
  }
}

function stampBlur(ctx, source, point, options) {
  const radius = Math.max(2, Number(options.size) / 2);
  const strength = Math.max(1, Number(options.strength) || 8);
  const margin = Math.ceil(strength * 2.5) + 2;
  const sx = Math.max(0, Math.floor(point.x - radius - margin));
  const sy = Math.max(0, Math.floor(point.y - radius - margin));
  const sw = Math.min(source.width - sx, Math.ceil(radius * 2 + margin * 2));
  const sh = Math.min(source.height - sy, Math.ceil(radius * 2 + margin * 2));
  if (sw <= 0 || sh <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
  ctx.clip();
  if ('filter' in ctx) ctx.filter = `blur(${strength}px)`;
  ctx.drawImage(source, sx, sy, sw, sh, sx, sy, sw, sh);
  ctx.restore();
}

function stampBlurSegment(ctx, source, from, to, options) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  const step = Math.max(2, Number(options.size) * 0.28);
  const steps = Math.max(1, Math.ceil(distance / step));
  for (let index = 0; index <= steps; index += 1) {
    const t = steps ? index / steps : 0;
    stampBlur(ctx, source, { x: from.x + dx * t, y: from.y + dy * t }, options);
  }
}

function RangeField({ label, value, min, max, step = 1, unit = '', onChange, disabled = false }) {
  const display = step < 1 ? Number(value).toFixed(1) : Math.round(Number(value));
  return (
    <label className="block">
      <span className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-600">
        <span>{label}</span>
        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
          {display}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1.5 w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
      />
    </label>
  );
}

function QuickActionButton({ icon: Icon, label, onClick, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-left text-[11px] font-bold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 truncate">{label}</span>
    </button>
  );
}

export default function EditorPage() {
  const { uploadDocuments, uploadPhoto } = useApp();
  const { printJob } = usePrint();
  const toast = useToast();
  const navigate = useNavigate();

  const canvasRef = useRef(null);
  const overlayRef = useRef(null);
  const workspaceRef = useRef(null);
  const undoRef = useRef([]);
  const redoRef = useRef([]);
  const pointerRef = useRef(null);
  const loadingRef = useRef(false);
  const draftTriedRef = useRef(false);
  const previousToolRef = useRef('brush');

  const [hasCanvas, setHasCanvas] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(null);
  const [sourceMeta, setSourceMeta] = useState(null);
  const [canvasMeta, setCanvasMeta] = useState({ width: 0, height: 0 });
  const [historyVersion, setHistoryVersion] = useState(0);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });

  const [tool, setTool] = useState('brush');
  const [primary, setPrimary] = useState('#111827');
  const [secondary, setSecondary] = useState('#ffffff');
  const [size, setSize] = useState(24);
  const [opacity, setOpacity] = useState(100);
  const [softness, setSoftness] = useState(75);
  const [tolerance, setTolerance] = useState(32);
  const [cornerRadius, setCornerRadius] = useState(0);
  const [shapeStyle, setShapeStyle] = useState('outline');
  const [gradientMode, setGradientMode] = useState('secondary');
  const [blurRadius, setBlurRadius] = useState(12);

  const [fontFamily, setFontFamily] = useState(EDITOR_FONTS[0].value);
  const [fontSize, setFontSize] = useState(48);
  const [fontBold, setFontBold] = useState(false);
  const [fontItalic, setFontItalic] = useState(false);
  const [textAlign, setTextAlign] = useState('left');
  const [textDraft, setTextDraft] = useState(null);

  const [adjust, setAdjust] = useState(DEFAULT_EDITOR_ADJUST);
  const [selection, setSelection] = useState(null);
  const [cropRect, setCropRect] = useState(null);
  const [liveRect, setLiveRect] = useState(null);
  const [liveKind, setLiveKind] = useState(null);
  const [cloneSource, setCloneSource] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [activeTab, setActiveTab] = useState('tool');

  const [resizeW, setResizeW] = useState('');
  const [resizeH, setResizeH] = useState('');
  const [lockAspect, setLockAspect] = useState(true);

  const [exportName, setExportName] = useState('edited-image');
  const [exportFormat, setExportFormat] = useState('png');
  const [exportQuality, setExportQuality] = useState(0.92);
  const [paperKey, setPaperKey] = useState('A4');
  const [orientation, setOrientation] = useState('auto');

  const [printers, setPrinters] = useState([]);
  const [printerError, setPrinterError] = useState('');
  const [loadingPrinters, setLoadingPrinters] = useState(false);
  const [selectedPrinter, setSelectedPrinter] = useState('');

  const activeTool = TOOL_BY_KEY[tool] || TOOL_BY_KEY.brush;
  const activeToolIcon = activeTool.icon;
  const isPaintTool = ['brush', 'eraser', 'highlighter'].includes(tool);
  const isShapeTool = ['line', 'arrow', 'rect', 'ellipse', 'triangle', 'diamond', 'star'].includes(
    tool,
  );
  const isFillableShape = ['rect', 'ellipse', 'triangle', 'diamond', 'star'].includes(tool);
  const adjustmentsActive = hasEditorAdjust(adjust);

  const fitScale = useMemo(() => {
    if (!hasCanvas || !canvasMeta.width || !canvasMeta.height) return 1;
    const availW = Math.max(120, (viewport.width || 800) - 48);
    const availH = Math.max(120, (viewport.height || 600) - 48);
    return Math.max(
      0.02,
      Math.min(availW / canvasMeta.width, availH / canvasMeta.height, 1.5),
    );
  }, [hasCanvas, canvasMeta, viewport]);

  const displayScale = Math.max(0.01, fitScale * zoom);
  const displayW = Math.max(1, Math.round(canvasMeta.width * displayScale));
  const displayH = Math.max(1, Math.round(canvasMeta.height * displayScale));
  const previewFilter = editorAdjustCss(adjust, displayScale);

  const overlayRect = liveRect || cropRect || selection;
  const overlayIsCrop = Boolean(cropRect) || liveKind === 'crop';
  const undoAvailable = historyVersion >= 0 && undoRef.current.length > 0;
  const redoAvailable = historyVersion >= 0 && redoRef.current.length > 0;

  const loadPrinters = useCallback(async (refresh = false) => {
    setLoadingPrinters(true);
    try {
      const result = await fetchInstalledPrinters({ refresh });
      const list = Array.isArray(result.printers) ? result.printers : [];
      setPrinters(list);
      setPrinterError(result.ok ? '' : result.error || 'No local printers found.');
      setSelectedPrinter((current) => {
        let saved = current;
        if (!saved) {
          try {
            saved = window.localStorage.getItem('msp_local_printer') || '';
          } catch {
            saved = '';
          }
        }
        if (saved && list.some((printer) => printer.name === saved)) return saved;
        return result.defaultPrinter || list[0]?.name || '';
      });
    } catch (error) {
      setPrinterError(error?.message || 'No local printers found.');
    } finally {
      setLoadingPrinters(false);
    }
  }, []);

  useEffect(() => {
    loadPrinters(false);
  }, [loadPrinters]);

  useEffect(() => {
    const element = workspaceRef.current;
    if (!element) return undefined;
    const update = () =>
      setViewport({ width: element.clientWidth, height: element.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasCanvas]);

  const clearOverlay = useCallback(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, overlay.width, overlay.height);
  }, []);

  const syncOverlay = useCallback(() => {
    const main = canvasRef.current;
    const overlay = overlayRef.current;
    if (!main || !overlay) return;
    overlay.width = main.width;
    overlay.height = main.height;
    const ctx = overlay.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, overlay.width, overlay.height);
  }, []);

  const pushHistory = useCallback(() => {
    const main = canvasRef.current;
    if (!main || !main.width || !main.height) return;
    try {
      undoRef.current.push(snapshotCanvas(main));
      if (undoRef.current.length > 15) undoRef.current.shift();
      redoRef.current = [];
      setHistoryVersion((value) => value + 1);
    } catch {
      // Very large canvases can fail to snapshot; keep editing without an undo step.
    }
  }, []);

  const installCanvas = useCallback(
    (nextCanvas) => {
      const main = canvasRef.current;
      if (!main || !nextCanvas) return;
      replaceCanvasContent(main, nextCanvas);
      const overlay = overlayRef.current;
      if (overlay) {
        overlay.width = nextCanvas.width;
        overlay.height = nextCanvas.height;
        const ctx = overlay.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, overlay.width, overlay.height);
      }
      setCanvasMeta({ width: nextCanvas.width, height: nextCanvas.height });
      setResizeW(String(nextCanvas.width));
      setResizeH(String(nextCanvas.height));
      setSelection(null);
      setCropRect(null);
      setLiveRect(null);
      setLiveKind(null);
      setTextDraft(null);
      setCloneSource(null);
      setAdjust(DEFAULT_EDITOR_ADJUST);
      undoRef.current = [];
      redoRef.current = [];
      setHistoryVersion((value) => value + 1);
      setZoom(1);
      setActiveTab('tool');
      setHasCanvas(true);
    },
    [],
  );

  const openImageBlob = useCallback(
    async (blob, meta) => {
      if (!blob || loadingRef.current) return;
      loadingRef.current = true;
      setLoading(true);
      try {
        const sourceBlob = meta?.pdf
          ? await renderPdfPageToBlob(blob, meta.page || 1, { targetWidth: 2000, quality: 0.95 })
          : blob;
        const loaded = await loadBlobToCanvas(sourceBlob);
        installCanvas(loaded.canvas);
        setSourceMeta({
          name: meta?.name || 'Untitled',
          kind: meta?.kind || 'photo',
          source: meta?.source || 'upload',
          sourceId: meta?.sourceId || null,
          returnTo: meta?.returnTo || '/editor',
          width: loaded.width,
          height: loaded.height,
          scaled: loaded.scaled,
        });
        setExportName(makeExportName(meta?.name || 'Untitled'));
        toast.success(meta?.toast || 'Image opened in the visual editor.');
        if (loaded.scaled) {
          toast.info(
            `Image resized to ${loaded.width} × ${loaded.height} px for smooth editing.`,
          );
        }
      } catch (error) {
        toast.error(error?.message || 'Could not open this file for editing.');
      } finally {
        loadingRef.current = false;
        setLoading(false);
      }
    },
    [installCanvas, toast],
  );

  useEffect(() => {
    if (draftTriedRef.current) return;
    draftTriedRef.current = true;
    (async () => {
      try {
        const draft = await takeEditorSource();
        if (!draft?.blob) return;
        await openImageBlob(draft.blob, {
          name: draft.name,
          kind: draft.kind,
          source: draft.source,
          sourceId: draft.sourceId,
          returnTo: draft.returnTo,
          toast:
            draft.kind === 'certificate'
              ? 'Certificate opened in the visual editor.'
              : 'Image opened in the visual editor.',
        });
      } catch {
        // No staged draft is fine; the start screen is shown instead.
      }
    })();
  }, [openImageBlob]);

  const handleFile = useCallback(
    async (file) => {
      if (!file || loadingRef.current) return;
      loadingRef.current = true;
      setLoading(true);
      try {
        const prepared = await prepareDocumentFile(file);
        if (prepared.editableHtml) {
          await stageDocumentDraft({
            html: prepared.editableHtml,
            name: prepared.originalName || file.name || 'Untitled Document',
            orientation: prepared.editableOrientation || 'portrait',
            sourceId: null,
            convertedFrom: prepared.convertedFrom || '',
            originalName: prepared.originalName || file.name || 'Untitled Document',
          });
          toast.success('Document opened in the text editor.');
          navigate('/document-editor');
          return;
        }
        loadingRef.current = false;
        setLoading(false);
        if (prepared.kind === 'pdf') {
          await openImageBlob(prepared.blob, {
            name: `${stripExtension(file.name || 'Document')}-page-1.png`,
            kind: 'document',
            source: 'upload',
            returnTo: '/editor',
            pdf: true,
            page: 1,
            toast: 'PDF page 1 opened in the visual editor.',
          });
          return;
        }
        await openImageBlob(prepared.blob, {
          name: prepared.originalName || file.name || 'Image',
          kind: 'photo',
          source: 'upload',
          returnTo: '/editor',
        });
      } catch (error) {
        toast.error(error?.message || 'Could not open this file.');
      } finally {
        loadingRef.current = false;
        setLoading(false);
      }
    },
    [navigate, openImageBlob, toast],
  );

  const handlePickPhoto = useCallback(
    (photo) => {
      if (!photo?.blob) return;
      openImageBlob(photo.blob, {
        name: photo.name,
        kind: 'photo',
        source: 'photo',
        sourceId: photo.id,
        returnTo: '/photos',
      });
    },
    [openImageBlob],
  );

  const handlePickDocument = useCallback(
    (doc) => {
      if (!doc?.blob) return;
      if (doc.kind === 'pdf') {
        openImageBlob(doc.blob, {
          name: `${stripExtension(doc.name)}-page-1.png`,
          kind: 'document',
          source: 'document',
          sourceId: doc.id,
          returnTo: '/documents',
          pdf: true,
          page: 1,
          toast: 'PDF page 1 opened in the visual editor.',
        });
        return;
      }
      openImageBlob(doc.blob, {
        name: doc.name,
        kind: 'document',
        source: 'document',
        sourceId: doc.id,
        returnTo: '/documents',
      });
    },
    [openImageBlob],
  );

  const handleBlank = useCallback(
    (preset) => {
      if (loadingRef.current) return;
      const blank = createBlankCanvas(preset.width, preset.height, '#ffffff');
      installCanvas(blank);
      const baseName = preset.label.split(' · ')[0].replace(/\s+/g, '-').toLowerCase();
      setSourceMeta({
        name: `${baseName}.png`,
        kind: 'document',
        source: 'blank',
        sourceId: null,
        returnTo: '/editor',
        width: blank.width,
        height: blank.height,
        scaled: false,
      });
      setExportName(makeExportName(baseName));
      toast.success('Blank page ready.');
    },
    [installCanvas, toast],
  );

  const replaceWorkingCanvas = useCallback(
    (nextCanvas, options = {}) => {
      const main = canvasRef.current;
      if (!main || !nextCanvas) return;
      if (options.history !== false) pushHistory();
      replaceCanvasContent(main, nextCanvas);
      const overlay = overlayRef.current;
      if (overlay) {
        overlay.width = main.width;
        overlay.height = main.height;
        const ctx = overlay.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, overlay.width, overlay.height);
      }
      setCanvasMeta({ width: main.width, height: main.height });
      setResizeW(String(main.width));
      setResizeH(String(main.height));
      setSelection(null);
      setCropRect(null);
      setLiveRect(null);
      setLiveKind(null);
      setTextDraft(null);
      setHistoryVersion((value) => value + 1);
    },
    [pushHistory],
  );

  const restoreSnapshot = useCallback(
    async (snapshot) => {
      const image = await loadImageUrl(snapshot.dataUrl);
      const main = canvasRef.current;
      if (!main) return;
      main.width = snapshot.width;
      main.height = snapshot.height;
      const ctx = main.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, main.width, main.height);
      ctx.drawImage(image, 0, 0);
      const overlay = overlayRef.current;
      if (overlay) {
        overlay.width = main.width;
        overlay.height = main.height;
        const octx = overlay.getContext('2d');
        if (octx) octx.clearRect(0, 0, overlay.width, overlay.height);
      }
      setCanvasMeta({ width: main.width, height: main.height });
      setResizeW(String(main.width));
      setResizeH(String(main.height));
      setSelection(null);
      setCropRect(null);
      setLiveRect(null);
      setLiveKind(null);
      setTextDraft(null);
    },
    [],
  );

  const handleUndo = useCallback(async () => {
    if (busy || loading || pointerRef.current || undoRef.current.length === 0) return;
    const main = canvasRef.current;
    if (!main) return;
    try {
      const current = snapshotCanvas(main);
      const previous = undoRef.current.pop();
      redoRef.current.push(current);
      await restoreSnapshot(previous);
      setHistoryVersion((value) => value + 1);
    } catch (error) {
      toast.error(error?.message || 'Could not undo the last change.');
    }
  }, [busy, loading, restoreSnapshot, toast]);

  const handleRedo = useCallback(async () => {
    if (busy || loading || pointerRef.current || redoRef.current.length === 0) return;
    const main = canvasRef.current;
    if (!main) return;
    try {
      const current = snapshotCanvas(main);
      const next = redoRef.current.pop();
      undoRef.current.push(current);
      await restoreSnapshot(next);
      setHistoryVersion((value) => value + 1);
    } catch (error) {
      toast.error(error?.message || 'Could not redo the last change.');
    }
  }, [busy, loading, restoreSnapshot, toast]);

  const selectTool = useCallback(
    (key) => {
      if (key === tool) return;
      if (key === 'eyedropper' && tool !== 'eyedropper') previousToolRef.current = tool;
      if (tool !== key) {
        pointerRef.current = null;
        clearOverlay();
        setLiveRect(null);
        setLiveKind(null);
      }
      if (key !== 'text') setTextDraft(null);
      setTool(key);
      setActiveTab('tool');
    },
    [clearOverlay, tool],
  );

  useEffect(() => {
    const isTyping = (target) =>
      target instanceof HTMLElement &&
      (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);

    const onKeyDown = (event) => {
      if (!hasCanvas) return;
      if (event.code === 'Space' && !isTyping(event.target)) {
        event.preventDefault();
        setSpaceHeld(true);
        return;
      }
      if (isTyping(event.target)) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        handleRedo();
        return;
      }
      if (event.key === 'Escape') {
        setTextDraft(null);
        setLiveRect(null);
        setLiveKind(null);
        pointerRef.current = null;
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toUpperCase();
      const found = TOOLS.find((item) => item.shortcut === key);
      if (found) {
        event.preventDefault();
        selectTool(found.key);
      }
    };
    const onKeyUp = (event) => {
      if (event.code === 'Space') setSpaceHeld(false);
    };
    const onBlur = () => setSpaceHeld(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  });

  const getPoint = useCallback((event) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    return {
      x: clamp(x, 0, canvas.width),
      y: clamp(y, 0, canvas.height),
    };
  }, []);

  const commitTextDraft = useCallback(() => {
    const main = canvasRef.current;
    const draft = textDraft;
    if (!main || !draft) return;
    if (!draft.value.trim()) {
      setTextDraft(null);
      return;
    }
    const ctx = main.getContext('2d');
    if (!ctx) return;
    pushHistory();
    drawTextOnCanvas(ctx, draft.value, draft.x, draft.y, {
      fontFamily,
      fontSize: Math.max(8, Number(fontSize) || 48),
      color: primary,
      bold: fontBold,
      italic: fontItalic,
      align: textAlign,
      opacity: opacity / 100,
    });
    setTextDraft(null);
    setHistoryVersion((value) => value + 1);
  }, [
    fontBold,
    fontFamily,
    fontItalic,
    fontSize,
    opacity,
    primary,
    pushHistory,
    textAlign,
    textDraft,
  ]);

  const handlePointerDown = useCallback(
    (event) => {
      if (loading || busy) return;
      if (event.button !== 0 && event.button !== 1) return;
      const main = canvasRef.current;
      if (!main) return;
      const active = spaceHeld || event.button === 1 ? 'hand' : tool;
      const point = getPoint(event);
      event.preventDefault();
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is best-effort.
      }

      if (active === 'hand') {
        pointerRef.current = {
          type: 'pan',
          pointerId: event.pointerId,
          lastClientX: event.clientX,
          lastClientY: event.clientY,
        };
        return;
      }

      const ctx = main.getContext('2d');
      if (!ctx) return;
      const base = {
        pointerId: event.pointerId,
        tool: active,
        start: point,
        last: point,
        shift: event.shiftKey,
      };

      if (active === 'brush' || active === 'eraser' || active === 'highlighter') {
        pushHistory();
        const opts = {
          color: primary,
          size: Math.max(1, size),
          opacity: (opacity / 100) * (active === 'highlighter' ? 0.45 : 1),
          hardness: softness,
          erase: active === 'eraser',
          composite: active === 'highlighter' ? 'multiply' : 'source-over',
        };
        pointerRef.current = { ...base, type: 'paint', opts };
        stampBrush(ctx, point.x, point.y, opts);
        return;
      }

      if (active === 'clone') {
        if (event.altKey) {
          setCloneSource(point);
          toast.info('Clone source set. Drag on the canvas to copy from that point.');
          pointerRef.current = null;
          return;
        }
        if (!cloneSource) {
          setCloneSource(point);
          toast.info('Clone source set. Drag on the canvas to copy from that point.');
          pointerRef.current = null;
          return;
        }
        pushHistory();
        const source = copyCanvas(main);
        const offset = { x: point.x - cloneSource.x, y: point.y - cloneSource.y };
        const opts = { size: Math.max(1, size), opacity: opacity / 100 };
        pointerRef.current = { ...base, type: 'clone', source, offset, opts };
        stampClone(ctx, source, point, offset, opts);
        return;
      }

      if (active === 'blur') {
        pushHistory();
        const source = copyCanvas(main);
        const opts = { size: Math.max(4, size), strength: Math.max(1, blurRadius) };
        pointerRef.current = { ...base, type: 'blur', source, opts };
        stampBlur(ctx, source, point, opts);
        return;
      }

      if (active === 'bucket') {
        pushHistory();
        const filled = floodFillCanvas(main, point.x, point.y, {
          color: primary,
          tolerance,
          opacity,
        });
        if (!filled) {
          undoRef.current.pop();
          setHistoryVersion((value) => value + 1);
        }
        pointerRef.current = null;
        return;
      }

      if (active === 'gradient') {
        clearOverlay();
        pointerRef.current = { ...base, type: 'gradient' };
        return;
      }

      if (isShapeToolKey(active)) {
        clearOverlay();
        pointerRef.current = { ...base, type: 'shape' };
        return;
      }

      if (active === 'select') {
        setCropRect(null);
        setSelection(null);
        setLiveKind('select');
        setLiveRect({ x: point.x, y: point.y, width: 0, height: 0 });
        pointerRef.current = { ...base, type: 'select' };
        return;
      }

      if (active === 'crop') {
        setSelection(null);
        setCropRect(null);
        setLiveKind('crop');
        setLiveRect({ x: point.x, y: point.y, width: 0, height: 0 });
        pointerRef.current = { ...base, type: 'crop' };
        return;
      }

      if (active === 'eyedropper') {
        const px = Math.min(main.width - 1, Math.max(0, Math.floor(point.x)));
        const py = Math.min(main.height - 1, Math.max(0, Math.floor(point.y)));
        const pixel = ctx.getImageData(px, py, 1, 1).data;
        setPrimary(rgbToHex(pixel[0], pixel[1], pixel[2]));
        const previous =
          previousToolRef.current && previousToolRef.current !== 'eyedropper'
            ? previousToolRef.current
            : 'brush';
        setTool(previous);
        pointerRef.current = null;
        return;
      }

      if (active === 'text') {
        if (textDraft?.value?.trim()) commitTextDraft();
        setTextDraft({
          x: Math.min(main.width - 20, Math.max(8, point.x)),
          y: Math.min(main.height - 20, Math.max(8, point.y)),
          value: '',
        });
        pointerRef.current = null;
        return;
      }

      pointerRef.current = null;
    },
    [
      blurRadius,
      busy,
      clearOverlay,
      cloneSource,
      commitTextDraft,
      getPoint,
      loading,
      opacity,
      primary,
      pushHistory,
      size,
      softness,
      spaceHeld,
      textDraft,
      toast,
      tolerance,
      tool,
    ],
  );

  const handlePointerMove = useCallback(
    (event) => {
      const state = pointerRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      const main = canvasRef.current;
      if (!main) return;

      if (state.type === 'pan') {
        const dx = event.clientX - state.lastClientX;
        const dy = event.clientY - state.lastClientY;
        state.lastClientX = event.clientX;
        state.lastClientY = event.clientY;
        const workspace = workspaceRef.current;
        if (workspace) {
          workspace.scrollLeft -= dx;
          workspace.scrollTop -= dy;
        }
        return;
      }

      const point = getPoint(event);
      const overlay = overlayRef.current;
      const octx = overlay?.getContext('2d') || null;
      const ctx = main.getContext('2d');

      if (state.type === 'paint' && ctx) {
        strokeBrushSegment(ctx, state.last, point, state.opts);
        state.last = point;
        return;
      }

      if (state.type === 'clone' && ctx) {
        stampCloneSegment(ctx, state.source, state.last, point, state.offset, state.opts);
        state.last = point;
        return;
      }

      if (state.type === 'blur' && ctx) {
        stampBlurSegment(ctx, state.source, state.last, point, state.opts);
        state.last = point;
        return;
      }

      if (state.type === 'gradient') {
        if (octx && overlay) {
          octx.clearRect(0, 0, overlay.width, overlay.height);
          drawGradientOnCanvas(octx, state.start, point, {
            color: primary,
            secondary,
            opacity: opacity / 100,
            mode: gradientMode,
          });
        }
        state.last = point;
        return;
      }

      if (state.type === 'shape') {
        if (octx && overlay) {
          octx.clearRect(0, 0, overlay.width, overlay.height);
          drawShape(octx, state.tool, state.start, point, {
            color: primary,
            secondary,
            size,
            opacity: opacity / 100,
            style: shapeStyle,
            cornerRadius,
            shift: event.shiftKey,
          });
        }
        state.last = point;
        state.shift = event.shiftKey;
        return;
      }

      if (state.type === 'select' || state.type === 'crop') {
        const rect = rectFromPoints(state.start, point, main, event.shiftKey);
        setLiveRect(rect);
        state.last = point;
        state.shift = event.shiftKey;
      }
    },
    [
      cornerRadius,
      getPoint,
      gradientMode,
      opacity,
      primary,
      secondary,
      shapeStyle,
      size,
    ],
  );

  const handlePointerUp = useCallback(
    (event) => {
      const state = pointerRef.current;
      try {
        if (event.currentTarget?.hasPointerCapture?.(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Pointer capture may already be released.
      }
      if (!state || state.pointerId !== event.pointerId) return;
      pointerRef.current = null;
      const main = canvasRef.current;
      if (!main) return;
      const overlay = overlayRef.current;
      const octx = overlay?.getContext('2d') || null;
      const ctx = main.getContext('2d');
      const point =
        event.type === 'pointercancel' ? state.last || state.start : getPoint(event);

      if (state.type === 'gradient') {
        if (octx && overlay) octx.clearRect(0, 0, overlay.width, overlay.height);
        const distance = Math.hypot(point.x - state.start.x, point.y - state.start.y);
        if (ctx && distance >= 2) {
          pushHistory();
          drawGradientOnCanvas(ctx, state.start, point, {
            color: primary,
            secondary,
            opacity: opacity / 100,
            mode: gradientMode,
          });
          setHistoryVersion((value) => value + 1);
        }
        return;
      }

      if (state.type === 'shape') {
        if (octx && overlay) octx.clearRect(0, 0, overlay.width, overlay.height);
        if (ctx) {
          pushHistory();
          drawShape(ctx, state.tool, state.start, point, {
            color: primary,
            secondary,
            size,
            opacity: opacity / 100,
            style: shapeStyle,
            cornerRadius,
            shift: event.shiftKey,
          });
          setHistoryVersion((value) => value + 1);
        }
        return;
      }

      if (state.type === 'select') {
        const rect = rectFromPoints(state.start, point, main, event.shiftKey);
        setLiveRect(null);
        setLiveKind(null);
        setSelection(rect.width >= 2 && rect.height >= 2 ? rect : null);
        setActiveTab('tool');
        return;
      }

      if (state.type === 'crop') {
        const rect = rectFromPoints(state.start, point, main, event.shiftKey);
        setLiveRect(null);
        setLiveKind(null);
        setCropRect(rect.width >= 2 && rect.height >= 2 ? rect : null);
        setActiveTab('tool');
        return;
      }

      if (state.type === 'paint' || state.type === 'clone' || state.type === 'blur') {
        setHistoryVersion((value) => value + 1);
      }
    },
    [
      cornerRadius,
      getPoint,
      gradientMode,
      opacity,
      primary,
      pushHistory,
      secondary,
      shapeStyle,
      size,
    ],
  );

  const applyQuickTool = useCallback(
    (kind) => {
      if (!hasCanvas || busy || loading) return;
      setActiveTab('tool');
      setTextDraft(null);
      if (kind === 'whiteout') {
        setTool('rect');
        setPrimary('#ffffff');
        setShapeStyle('fill');
        toast.info('Whiteout ready — drag over the area to hide.');
        return;
      }
      if (kind === 'redact') {
        setTool('rect');
        setPrimary('#111827');
        setShapeStyle('fill');
        toast.info('Redaction ready — drag over the area to hide.');
        return;
      }
      if (kind === 'marker') {
        setTool('highlighter');
        setPrimary('#fde047');
        setSize((value) => Math.max(28, value));
        setOpacity(100);
        return;
      }
      if (kind === 'signature') {
        setTool('text');
        setFontFamily(SIGNATURE_FONT);
        setFontBold(false);
        setFontItalic(true);
        setFontSize(Math.max(36, Math.round(canvasMeta.width * 0.035)));
        setTextAlign('left');
        setPrimary('#1e3a8a');
        toast.info('Signature ready — click on the canvas to place it.');
        return;
      }
      if (kind === 'text') {
        setTool('text');
        setFontFamily(EDITOR_FONTS[0].value);
        setFontBold(false);
        setFontItalic(false);
        setFontSize(Math.max(32, Math.round(canvasMeta.width * 0.022)));
        setTextAlign('left');
        setPrimary('#111827');
        return;
      }
      if (kind === 'crop') selectTool('crop');
    },
    [busy, canvasMeta.width, hasCanvas, loading, selectTool, toast],
  );

  const applyTextPreset = useCallback(
    (kind) => {
      setTool('text');
      setTextDraft(null);
      if (kind === 'heading') {
        setFontFamily(EDITOR_FONTS[1].value);
        setFontSize(Math.max(48, Math.round(canvasMeta.width * 0.055)));
        setFontBold(true);
        setFontItalic(false);
        setTextAlign('center');
        return;
      }
      if (kind === 'body') {
        setFontFamily(EDITOR_FONTS[0].value);
        setFontSize(Math.max(22, Math.round(canvasMeta.width * 0.018)));
        setFontBold(false);
        setFontItalic(false);
        setTextAlign('left');
        return;
      }
      if (kind === 'signature') {
        setFontFamily(SIGNATURE_FONT);
        setFontSize(Math.max(36, Math.round(canvasMeta.width * 0.035)));
        setFontBold(false);
        setFontItalic(true);
        setTextAlign('left');
        setPrimary('#1e3a8a');
        return;
      }
      if (kind === 'stamp') {
        setFontFamily(EDITOR_FONTS[0].value);
        setFontSize(Math.max(28, Math.round(canvasMeta.width * 0.024)));
        setFontBold(true);
        setFontItalic(false);
        setTextAlign('center');
        setPrimary('#dc2626');
      }
    },
    [canvasMeta.width],
  );

  const handleApplyCrop = useCallback(() => {
    const main = canvasRef.current;
    if (!main || !cropRect) return;
    const cropped = cropCanvasRegion(main, cropRect);
    replaceWorkingCanvas(cropped);
    toast.success('Crop applied.');
  }, [cropRect, replaceWorkingCanvas, toast]);

  const handleCropSelection = useCallback(() => {
    const main = canvasRef.current;
    if (!main || !selection) return;
    const cropped = cropCanvasRegion(main, selection);
    replaceWorkingCanvas(cropped);
    toast.success('Cropped to selection.');
  }, [replaceWorkingCanvas, selection, toast]);

  const handleFillSelection = useCallback(() => {
    const main = canvasRef.current;
    if (!main || !selection) return;
    const ctx = main.getContext('2d');
    if (!ctx) return;
    pushHistory();
    ctx.save();
    ctx.globalAlpha = opacity / 100;
    ctx.fillStyle = primary;
    ctx.fillRect(selection.x, selection.y, selection.width, selection.height);
    ctx.restore();
    setHistoryVersion((value) => value + 1);
    toast.success('Selection filled.');
  }, [opacity, primary, pushHistory, selection, toast]);

  const handleEraseSelection = useCallback(() => {
    const main = canvasRef.current;
    if (!main || !selection) return;
    const ctx = main.getContext('2d');
    if (!ctx) return;
    pushHistory();
    ctx.clearRect(selection.x, selection.y, selection.width, selection.height);
    setHistoryVersion((value) => value + 1);
    toast.success('Selection erased.');
  }, [pushHistory, selection, toast]);

  const handleRotate = useCallback(
    (degrees) => {
      const main = canvasRef.current;
      if (!main) return;
      const rotated = rotateCanvas(main, degrees);
      replaceWorkingCanvas(rotated);
      toast.success(degrees > 0 ? 'Rotated right.' : 'Rotated left.');
    },
    [replaceWorkingCanvas, toast],
  );

  const handleFlip = useCallback(
    (axis) => {
      const main = canvasRef.current;
      if (!main) return;
      const flipped = flipCanvas(main, axis);
      replaceWorkingCanvas(flipped);
      toast.success(axis === 'h' ? 'Flipped horizontally.' : 'Flipped vertically.');
    },
    [replaceWorkingCanvas, toast],
  );

  const handleResizeWidthChange = useCallback(
    (value) => {
      setResizeW(value);
      if (lockAspect && canvasMeta.width && canvasMeta.height) {
        const number = Number(value);
        if (Number.isFinite(number) && number > 0) {
          setResizeH(String(Math.round((number * canvasMeta.height) / canvasMeta.width)));
        }
      }
    },
    [canvasMeta.height, canvasMeta.width, lockAspect],
  );

  const handleResizeHeightChange = useCallback(
    (value) => {
      setResizeH(value);
      if (lockAspect && canvasMeta.width && canvasMeta.height) {
        const number = Number(value);
        if (Number.isFinite(number) && number > 0) {
          setResizeW(String(Math.round((number * canvasMeta.width) / canvasMeta.height)));
        }
      }
    },
    [canvasMeta.height, canvasMeta.width, lockAspect],
  );

  const handleResize = useCallback(() => {
    const main = canvasRef.current;
    if (!main) return;
    const width = Math.round(Number(resizeW));
    const height = Math.round(Number(resizeH));
    if (
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width < EDITOR_MIN_DIMENSION ||
      height < EDITOR_MIN_DIMENSION ||
      width > EDITOR_MAX_RESIZE ||
      height > EDITOR_MAX_RESIZE
    ) {
      toast.error(
        `Width and height must be between ${EDITOR_MIN_DIMENSION} and ${EDITOR_MAX_RESIZE} px.`,
      );
      return;
    }
    const resized = resizeCanvasTo(main, width, height);
    replaceWorkingCanvas(resized);
    toast.success(`Resized to ${resized.width} × ${resized.height} px.`);
  }, [replaceWorkingCanvas, resizeH, resizeW, toast]);

  const handlePagePreset = useCallback(
    (preset) => {
      const main = canvasRef.current;
      if (!main) return;
      const next = placeCanvasOnPage(main, preset.width, preset.height, '#ffffff');
      replaceWorkingCanvas(next);
      toast.success(`Resized to ${next.width} × ${next.height} px.`);
    },
    [replaceWorkingCanvas, toast],
  );

  const handleFillWhite = useCallback(() => {
    const main = canvasRef.current;
    if (!main) return;
    const ctx = main.getContext('2d');
    if (!ctx) return;
    pushHistory();
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, main.width, main.height);
    ctx.restore();
    setHistoryVersion((value) => value + 1);
    toast.success('Background filled white.');
  }, [pushHistory, toast]);

  const handleClearTransparent = useCallback(() => {
    const main = canvasRef.current;
    if (!main) return;
    const ctx = main.getContext('2d');
    if (!ctx) return;
    pushHistory();
    ctx.clearRect(0, 0, main.width, main.height);
    setHistoryVersion((value) => value + 1);
    toast.success('Canvas cleared to transparent.');
  }, [pushHistory, toast]);

  const handleApplyAdjust = useCallback(() => {
    const main = canvasRef.current;
    if (!main || !hasEditorAdjust(adjust)) return;
    const baked = bakeEditorAdjustments(main, adjust);
    pushHistory();
    replaceCanvasContent(main, baked);
    clearOverlay();
    setAdjust(DEFAULT_EDITOR_ADJUST);
    setHistoryVersion((value) => value + 1);
    toast.success('Adjustments applied to the image.');
  }, [adjust, clearOverlay, pushHistory, toast]);

  const runBusy = useCallback(
    async (key, task) => {
      if (busy || loading || loadingRef.current) return;
      setBusy(key);
      try {
        await task();
      } catch (error) {
        toast.error(error?.message || 'Something went wrong. Please try again.');
      } finally {
        setBusy(null);
      }
    },
    [busy, loading, toast],
  );

  const handleAutoEnhance = useCallback(() => {
    runBusy('enhance', async () => {
      const main = canvasRef.current;
      if (!main) return;
      const flat = flattenCanvas(main, '#ffffff');
      const blob = await canvasToBlob(flat, 'image/jpeg', 0.85);
      const suggestion = await suggestAutoEnhance(blob);
      setAdjust({
        ...DEFAULT_EDITOR_ADJUST,
        look: 'original',
        brightness: suggestion.brightness ?? 100,
        contrast: suggestion.contrast ?? 100,
        saturation: suggestion.saturation ?? 100,
      });
      toast.success('Auto enhance applied.');
    });
  }, [runBusy, toast]);

  const prepareExportCanvas = useCallback(
    (flatten = false) => {
      const main = canvasRef.current;
      if (!main || !main.width) throw new Error('Nothing to export yet.');
      let out = bakeEditorAdjustments(main, adjust);
      if (flatten) out = flattenCanvas(out, '#ffffff');
      return out;
    },
    [adjust],
  );

  const getBaseName = useCallback(() => {
    const base = String(exportName || 'edited-image')
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/^\.+|\.+$/g, '');
    return (base || 'edited-image').replace(/\.(png|jpe?g|pdf)$/i, '');
  }, [exportName]);

  const handleDownload = useCallback(() => {
    runBusy('download', async () => {
      const base = getBaseName();
      if (exportFormat === 'pdf') {
        const out = prepareExportCanvas(false);
        const { blob } = await buildPdfFromCanvas(out, {
          paperKey,
          orientation,
          quality: exportQuality,
        });
        downloadBlob(blob, `${base}.pdf`, 'application/pdf');
      } else if (exportFormat === 'jpg') {
        const out = prepareExportCanvas(true);
        const blob = await canvasToBlob(out, 'image/jpeg', exportQuality);
        downloadBlob(blob, `${base}.jpg`, 'image/jpeg');
      } else {
        const out = prepareExportCanvas(false);
        const blob = await canvasToBlob(out, 'image/png');
        downloadBlob(blob, `${base}.png`, 'image/png');
      }
      toast.success('Downloaded edited file.');
    });
  }, [
    exportFormat,
    exportQuality,
    getBaseName,
    orientation,
    paperKey,
    prepareExportCanvas,
    runBusy,
    toast,
  ]);

  const handleSaveDocuments = useCallback(() => {
    runBusy('save-doc', async () => {
      const base = getBaseName();
      let file;
      if (exportFormat === 'pdf') {
        const out = prepareExportCanvas(false);
        const { blob } = await buildPdfFromCanvas(out, {
          paperKey,
          orientation,
          quality: exportQuality,
        });
        file = new File([blob], `${base}.pdf`, { type: 'application/pdf' });
      } else if (exportFormat === 'jpg') {
        const out = prepareExportCanvas(true);
        const blob = await canvasToBlob(out, 'image/jpeg', exportQuality);
        file = new File([blob], `${base}.jpg`, { type: 'image/jpeg' });
      } else {
        const out = prepareExportCanvas(false);
        const blob = await canvasToBlob(out, 'image/png');
        file = new File([blob], `${base}.png`, { type: 'image/png' });
      }
      const result = await uploadDocuments([file]);
      if (!result.added?.length) {
        throw new Error(result.errors?.[0]?.message || 'Could not save this document.');
      }
      toast.success('Saved as a new document in your library.');
    });
  }, [
    exportFormat,
    exportQuality,
    getBaseName,
    orientation,
    paperKey,
    prepareExportCanvas,
    runBusy,
    toast,
    uploadDocuments,
  ]);

  const handleSavePhotos = useCallback(() => {
    runBusy('save-photo', async () => {
      const base = getBaseName();
      const useJpg = exportFormat === 'jpg';
      const out = prepareExportCanvas(useJpg);
      const blob = await canvasToBlob(
        out,
        useJpg ? 'image/jpeg' : 'image/png',
        useJpg ? exportQuality : undefined,
      );
      const file = new File([blob], `${base}.${useJpg ? 'jpg' : 'png'}`, {
        type: useJpg ? 'image/jpeg' : 'image/png',
      });
      await uploadPhoto(file);
      toast.success('Saved as a new photo in your library.');
    });
  }, [exportFormat, exportQuality, getBaseName, prepareExportCanvas, runBusy, toast, uploadPhoto]);

  const handleSaveCopy = useCallback(() => {
    if (sourceMeta?.kind === 'photo') handleSavePhotos();
    else handleSaveDocuments();
  }, [handleSaveDocuments, handleSavePhotos, sourceMeta]);

  const handleBrowserPrint = useCallback(() => {
    runBusy('print', async () => {
      const out = prepareExportCanvas(true);
      const blob = await canvasToBlob(out, 'image/jpeg', exportQuality);
      const dataUrl = await blobToDataUrl(blob);
      const page = resolveEditorPage(out, paperKey, orientation);
      const element = (
        <div
          className="print-page"
          style={{
            width: `${page.widthMm}mm`,
            height: `${page.heightMm}mm`,
            overflow: 'hidden',
            backgroundColor: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <img
            src={dataUrl}
            alt=""
            style={{
              maxWidth: '100%',
              maxHeight: '100%',
              width: 'auto',
              height: 'auto',
              display: 'block',
            }}
          />
        </div>
      );
      await printJob(element, { pageCss: page.pageCss });
      toast.success('Print dialog opened. Choose your printer and paper size.');
    });
  }, [exportQuality, orientation, paperKey, prepareExportCanvas, printJob, runBusy, toast]);

  const handleBridgePrint = useCallback(() => {
    if (!selectedPrinter) {
      toast.info('Choose a local printer first.');
      return;
    }
    runBusy('bridge', async () => {
      const out = prepareExportCanvas(false);
      const { blob, page } = await buildPdfFromCanvas(out, {
        paperKey,
        orientation,
        quality: exportQuality,
      });
      await sendPdfToPrinter({
        printer: selectedPrinter,
        blob,
        options: {
          copies: 1,
          monochrome: false,
          side: 'simplex',
          scale: 'noscale',
          paperTarget: page.paperKey.toLowerCase(),
          paper: {
            widthMm: page.widthMm,
            heightMm: page.heightMm,
            label: page.label,
          },
        },
      });
      toast.success(`Sent to ${selectedPrinter}.`);
    });
  }, [
    exportQuality,
    orientation,
    paperKey,
    prepareExportCanvas,
    runBusy,
    selectedPrinter,
    toast,
  ]);

  const handleOpenNew = useCallback(() => {
    if (busy || loading) return;
    setHasCanvas(false);
    setSourceMeta(null);
    setSelection(null);
    setCropRect(null);
    setLiveRect(null);
    setLiveKind(null);
    setTextDraft(null);
    setCloneSource(null);
    pointerRef.current = null;
    undoRef.current = [];
    redoRef.current = [];
    setHistoryVersion((value) => value + 1);
  }, [busy, loading]);

  const handlePrinterChange = useCallback((value) => {
    setSelectedPrinter(value);
    try {
      window.localStorage.setItem('msp_local_printer', value);
    } catch {
      // Private browsing can block localStorage.
    }
  }, []);

  const zoomBy = useCallback((factor) => {
    setZoom((value) => clamp(value * factor, 0.2, 8));
  }, []);
  const zoomFit = useCallback(() => setZoom(1), []);
  const zoomActual = useCallback(() => setZoom(clamp(1 / fitScale, 0.2, 8)), [fitScale]);

  const cursorStyle =
    spaceHeld || tool === 'hand'
      ? 'grab'
      : tool === 'text'
        ? 'text'
        : tool === 'eyedropper'
          ? 'copy'
          : 'crosshair';

  const selectedPrinterInfo = printers.find((printer) => printer.name === selectedPrinter);

  const textDraftLeft = textDraft
    ? clamp((textDraft.x / Math.max(1, canvasMeta.width)) * 100, 0, 82)
    : 0;
  const textDraftTop = textDraft
    ? clamp((textDraft.y / Math.max(1, canvasMeta.height)) * 100, 0, 76)
    : 0;

  return (
    <div className="relative bg-slate-100">
      {!hasCanvas && (
        <EditorStartScreen
          onFile={handleFile}
          onPickPhoto={handlePickPhoto}
          onPickDocument={handlePickDocument}
          onBlank={handleBlank}
          busy={loading || Boolean(busy)}
        />
      )}

      <div className={hasCanvas ? 'block' : 'hidden'}>
        {/* Top toolbar */}
        <div className="sticky top-[68px] z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl">
          <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:px-5">
            <Link
              to={sourceMeta?.returnTo || '/'}
              className="icon-btn h-9 w-9 shrink-0"
              title="Back"
              aria-label="Back"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>

            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="hidden h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-[0_12px_24px_-14px_rgba(37,99,235,0.9)] sm:grid">
                <Brush className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold tracking-tight text-slate-900">
                  Visual Editor Studio
                </p>
                <p className="truncate text-[10px] font-medium text-slate-500">
                  {sourceMeta?.name || 'Untitled'} · {canvasMeta.width} × {canvasMeta.height} px
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={!undoAvailable || Boolean(busy) || loading}
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
                className="icon-btn h-8 w-8 border-0 shadow-none"
              >
                <Undo2 className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={!redoAvailable || Boolean(busy) || loading}
                title="Redo (Ctrl+Shift+Z)"
                aria-label="Redo"
                className="icon-btn h-8 w-8 border-0 shadow-none"
              >
                <Redo2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => zoomBy(1 / 1.25)}
                title="Zoom out"
                aria-label="Zoom out"
                className="icon-btn h-8 w-8 border-0 shadow-none"
              >
                <ZoomOut className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={zoomFit}
                title="Fit"
                className="h-8 min-w-[58px] cursor-pointer rounded-lg px-2 text-[11px] font-extrabold text-slate-600 transition hover:bg-slate-100"
              >
                {Math.round(displayScale * 100)}%
              </button>
              <button
                type="button"
                onClick={() => zoomBy(1.25)}
                title="Zoom in"
                aria-label="Zoom in"
                className="icon-btn h-8 w-8 border-0 shadow-none"
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={zoomActual}
                title="100%"
                className="hidden h-8 cursor-pointer rounded-lg px-2 text-[11px] font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 sm:block"
              >
                100%
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleOpenNew}
                disabled={Boolean(busy) || loading}
                title="Open another file"
                aria-label="Open another file"
                className="icon-btn h-9 w-9"
              >
                <FolderOpen className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={Boolean(busy) || loading}
                className="btn btn-secondary h-9 px-2.5 text-xs sm:px-3"
              >
                {busy === 'download' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">Download</span>
              </button>
              <button
                type="button"
                onClick={handleSaveCopy}
                disabled={Boolean(busy) || loading}
                className="btn btn-primary h-9 px-2.5 text-xs sm:px-3"
              >
                {busy === 'save-doc' || busy === 'save-photo' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">Save copy</span>
              </button>
              <button
                type="button"
                onClick={handleBrowserPrint}
                disabled={Boolean(busy) || loading}
                className="btn btn-secondary h-9 px-2.5 text-xs sm:px-3"
              >
                {busy === 'print' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="hidden md:inline">Print</span>
              </button>
            </div>
          </div>
        </div>

        {/* Editor body */}
        <div className="flex flex-col lg:h-[calc(100dvh-126px)] lg:flex-row lg:overflow-hidden">
          {/* Left tool palette */}
          <aside className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-200/80 bg-white p-2 lg:w-[78px] lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r lg:p-2.5">
            {TOOL_GROUPS.map((group, groupIndex) => (
              <div
                key={groupIndex}
                className={`flex shrink-0 gap-1 lg:flex-col ${
                  groupIndex > 0
                    ? 'border-l border-slate-200 pl-1 lg:border-l-0 lg:border-t lg:pl-0 lg:pt-1'
                    : ''
                }`}
              >
                {group.map((toolKey) => {
                  const item = TOOL_BY_KEY[toolKey];
                  const Icon = item.icon;
                  const active = tool === toolKey;
                  return (
                    <button
                      key={toolKey}
                      type="button"
                      onClick={() => selectTool(toolKey)}
                      aria-pressed={active}
                      title={`${item.label}${item.shortcut ? ` (${item.shortcut})` : ''}`}
                      className={`flex h-[52px] w-[52px] shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl text-[9px] font-bold leading-none transition ${
                        active
                          ? 'bg-blue-600 text-white shadow-[0_14px_26px_-16px_rgba(37,99,235,0.95)]'
                          : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                      <span className="max-w-[48px] truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </aside>

          {/* Canvas workspace */}
          <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {selection && !liveRect && (
              <div className="flex flex-wrap items-center gap-2 border-b border-blue-100 bg-blue-50/70 px-3 py-2 sm:px-4">
                <span className="text-[11px] font-extrabold text-blue-800">
                  Selection · {Math.round(selection.width)} × {Math.round(selection.height)} px
                </span>
                <button
                  type="button"
                  onClick={handleFillSelection}
                  className="btn btn-secondary h-8 px-2.5 text-[11px]"
                >
                  Fill selection
                </button>
                <button
                  type="button"
                  onClick={handleEraseSelection}
                  className="btn btn-secondary h-8 px-2.5 text-[11px]"
                >
                  Erase selection
                </button>
                <button
                  type="button"
                  onClick={handleCropSelection}
                  className="btn btn-primary h-8 px-2.5 text-[11px]"
                >
                  <Crop className="h-3.5 w-3.5" aria-hidden="true" />
                  Crop to selection
                </button>
                <button
                  type="button"
                  onClick={() => setSelection(null)}
                  className="btn btn-secondary h-8 px-2.5 text-[11px]"
                >
                  Deselect
                </button>
              </div>
            )}
            {cropRect && !liveRect && (
              <div className="flex flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50/80 px-3 py-2 sm:px-4">
                <span className="text-[11px] font-extrabold text-amber-800">
                  Crop · {Math.round(cropRect.width)} × {Math.round(cropRect.height)} px
                </span>
                <button
                  type="button"
                  onClick={handleApplyCrop}
                  className="btn btn-primary h-8 px-2.5 text-[11px]"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Apply crop
                </button>
                <button
                  type="button"
                  onClick={() => setCropRect(null)}
                  className="btn btn-secondary h-8 px-2.5 text-[11px]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancel crop
                </button>
              </div>
            )}

            <div
              ref={workspaceRef}
              className="editor-workspace relative h-[58dvh] min-h-[360px] flex-1 overflow-auto lg:h-auto lg:min-h-0"
            >
              <div
                className="flex items-center justify-center p-6"
                style={{
                  minWidth: '100%',
                  minHeight: '100%',
                  width: displayW + 48,
                  height: displayH + 48,
                }}
              >
                <div
                  className="relative shrink-0"
                  style={{ width: displayW, height: displayH }}
                >
                  <div
                    className="editor-checker absolute inset-0 overflow-hidden rounded-[3px] shadow-[0_26px_70px_-32px_rgba(15,23,42,0.55)] ring-1 ring-slate-300/80"
                    style={{ filter: previewFilter }}
                  >
                    <canvas
                      ref={canvasRef}
                      className="editor-canvas block h-full w-full"
                      style={{ cursor: cursorStyle, touchAction: 'none' }}
                      onPointerDown={handlePointerDown}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerCancel={handlePointerUp}
                      onContextMenu={(event) => event.preventDefault()}
                    />
                    <canvas
                      ref={overlayRef}
                      className="pointer-events-none absolute inset-0 block h-full w-full"
                    />
                  </div>

                  {overlayRect && (
                    <svg
                      className="pointer-events-none absolute inset-0 h-full w-full"
                      viewBox={`0 0 ${Math.max(1, canvasMeta.width)} ${Math.max(1, canvasMeta.height)}`}
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <rect
                        x={overlayRect.x}
                        y={overlayRect.y}
                        width={overlayRect.width}
                        height={overlayRect.height}
                        fill={overlayIsCrop ? 'rgba(245,158,11,0.14)' : 'rgba(37,99,235,0.14)'}
                        stroke={overlayIsCrop ? '#f59e0b' : '#2563eb'}
                        strokeWidth="1.6"
                        strokeDasharray="7 5"
                        vectorEffect="non-scaling-stroke"
                      />
                      {overlayIsCrop && (
                        <>
                          <line
                            x1={overlayRect.x + overlayRect.width / 3}
                            y1={overlayRect.y}
                            x2={overlayRect.x + overlayRect.width / 3}
                            y2={overlayRect.y + overlayRect.height}
                            stroke="rgba(245,158,11,0.65)"
                            strokeWidth="1"
                            vectorEffect="non-scaling-stroke"
                          />
                          <line
                            x1={overlayRect.x + (overlayRect.width * 2) / 3}
                            y1={overlayRect.y}
                            x2={overlayRect.x + (overlayRect.width * 2) / 3}
                            y2={overlayRect.y + overlayRect.height}
                            stroke="rgba(245,158,11,0.65)"
                            strokeWidth="1"
                            vectorEffect="non-scaling-stroke"
                          />
                          <line
                            x1={overlayRect.x}
                            y1={overlayRect.y + overlayRect.height / 3}
                            x2={overlayRect.x + overlayRect.width}
                            y2={overlayRect.y + overlayRect.height / 3}
                            stroke="rgba(245,158,11,0.65)"
                            strokeWidth="1"
                            vectorEffect="non-scaling-stroke"
                          />
                          <line
                            x1={overlayRect.x}
                            y1={overlayRect.y + (overlayRect.height * 2) / 3}
                            x2={overlayRect.x + overlayRect.width}
                            y2={overlayRect.y + (overlayRect.height * 2) / 3}
                            stroke="rgba(245,158,11,0.65)"
                            strokeWidth="1"
                            vectorEffect="non-scaling-stroke"
                          />
                        </>
                      )}
                    </svg>
                  )}

                  {cloneSource && tool === 'clone' && !liveRect && (
                    <span
                      className="pointer-events-none absolute z-20 grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-emerald-500 bg-white/90 text-[9px] font-extrabold text-emerald-700 shadow"
                      style={{
                        left: `${(cloneSource.x / Math.max(1, canvasMeta.width)) * 100}%`,
                        top: `${(cloneSource.y / Math.max(1, canvasMeta.height)) * 100}%`,
                      }}
                    >
                      +
                    </span>
                  )}

                  {textDraft && (
                    <div
                      className="absolute z-30 w-[min(290px,85%)] rounded-2xl border border-blue-200 bg-white p-2.5 shadow-[0_22px_54px_-20px_rgba(15,23,42,0.55)]"
                      style={{ left: `${textDraftLeft}%`, top: `${textDraftTop}%` }}
                    >
                      <textarea
                        autoFocus
                        rows={2}
                        value={textDraft.value}
                        onChange={(event) =>
                          setTextDraft((current) =>
                            current ? { ...current, value: event.target.value } : current,
                          )
                        }
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && !event.shiftKey) {
                            event.preventDefault();
                            commitTextDraft();
                          } else if (event.key === 'Escape') {
                            event.preventDefault();
                            setTextDraft(null);
                          }
                        }}
                        placeholder="Type your text…"
                        className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm text-slate-800 outline-none focus:border-blue-400 focus:bg-white"
                        style={{
                          fontFamily,
                          color: primary,
                          fontWeight: fontBold ? 700 : 400,
                          fontStyle: fontItalic ? 'italic' : 'normal',
                          textAlign,
                        }}
                      />
                      <div className="mt-2 flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setTextDraft(null)}
                          className="btn btn-secondary h-8 px-2.5 text-[11px]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={commitTextDraft}
                          className="btn btn-primary h-8 px-2.5 text-[11px]"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Add text
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </main>

          {/* Right panel */}
          <aside className="flex w-full shrink-0 flex-col border-t border-slate-200/80 bg-white lg:w-[350px] lg:overflow-y-auto lg:border-l lg:border-t-0 xl:w-[380px]">
            <div className="sticky top-0 z-10 flex border-b border-slate-200 bg-white/95 backdrop-blur">
              {PANEL_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    aria-pressed={active}
                    className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 border-b-2 px-2 py-3 text-[11px] font-extrabold transition ${
                      active
                        ? 'border-blue-600 text-blue-700'
                        : 'border-transparent text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Tool tab */}
            {activeTab === 'tool' && (
              <div className="space-y-5 p-4">
                <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50/90 to-sky-50/60 p-3.5">
                  <div className="flex items-start gap-2.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-blue-600 shadow-sm ring-1 ring-blue-100">
                      {(() => {
                        const Icon = activeToolIcon;
                        return <Icon className="h-4 w-4" aria-hidden="true" />;
                      })()}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-slate-900">{activeTool.label}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                        {activeTool.hint}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-400">
                    Quick document tools
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <QuickActionButton
                      icon={Square}
                      label="Whiteout"
                      onClick={() => applyQuickTool('whiteout')}
                      disabled={Boolean(busy) || loading}
                    />
                    <QuickActionButton
                      icon={EyeOff}
                      label="Redact"
                      onClick={() => applyQuickTool('redact')}
                      disabled={Boolean(busy) || loading}
                    />
                    <QuickActionButton
                      icon={Highlighter}
                      label="Marker"
                      onClick={() => applyQuickTool('marker')}
                      disabled={Boolean(busy) || loading}
                    />
                    <QuickActionButton
                      icon={PenTool}
                      label="Signature"
                      onClick={() => applyQuickTool('signature')}
                      disabled={Boolean(busy) || loading}
                    />
                    <QuickActionButton
                      icon={Type}
                      label="Add text"
                      onClick={() => applyQuickTool('text')}
                      disabled={Boolean(busy) || loading}
                    />
                    <QuickActionButton
                      icon={Crop}
                      label="Crop"
                      onClick={() => applyQuickTool('crop')}
                      disabled={Boolean(busy) || loading}
                    />
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-400">
                    Colour
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2.5">
                    <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 transition hover:border-blue-300">
                      <input
                        type="color"
                        value={normalizeHex(primary, '#111827')}
                        onChange={(event) => setPrimary(event.target.value)}
                        className="h-8 w-8 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0"
                        aria-label="Primary colour"
                      />
                      <span className="min-w-0">
                        <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          Primary colour
                        </span>
                        <span className="block font-mono text-[11px] font-bold text-slate-700">
                          {primary}
                        </span>
                      </span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 transition hover:border-blue-300">
                      <input
                        type="color"
                        value={normalizeHex(secondary, '#ffffff')}
                        onChange={(event) => setSecondary(event.target.value)}
                        className="h-8 w-8 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0"
                        aria-label="Secondary colour"
                      />
                      <span className="min-w-0">
                        <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          Secondary colour
                        </span>
                        <span className="block font-mono text-[11px] font-bold text-slate-700">
                          {secondary}
                        </span>
                      </span>
                    </label>
                  </div>
                  <div className="mt-2 grid grid-cols-6 gap-1.5">
                    {EDITOR_COLOR_SWATCHES.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setPrimary(color)}
                        title={color}
                        aria-label={`Use ${color}`}
                        className={`h-7 cursor-pointer rounded-lg border transition hover:scale-105 ${
                          primary.toLowerCase() === color
                            ? 'border-blue-500 ring-2 ring-blue-500/30 ring-offset-1'
                            : 'border-slate-200'
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-400">
                    Tool options
                  </p>
                  <div className="mt-2.5 space-y-3.5">
                    {isPaintTool && (
                      <>
                        <RangeField
                          label="Size"
                          value={size}
                          min={1}
                          max={300}
                          unit=" px"
                          onChange={setSize}
                        />
                        <RangeField
                          label="Opacity"
                          value={opacity}
                          min={5}
                          max={100}
                          unit="%"
                          onChange={setOpacity}
                        />
                        <RangeField
                          label="Softness"
                          value={softness}
                          min={0}
                          max={100}
                          unit="%"
                          onChange={setSoftness}
                        />
                      </>
                    )}

                    {tool === 'clone' && (
                      <>
                        <RangeField
                          label="Size"
                          value={size}
                          min={1}
                          max={300}
                          unit=" px"
                          onChange={setSize}
                        />
                        <RangeField
                          label="Opacity"
                          value={opacity}
                          min={5}
                          max={100}
                          unit="%"
                          onChange={setOpacity}
                        />
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
                          {cloneSource ? (
                            <>
                              <p className="font-bold text-emerald-700">Clone source ready</p>
                              <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                                {Math.round(cloneSource.x)}, {Math.round(cloneSource.y)}
                              </p>
                              <button
                                type="button"
                                onClick={() => setCloneSource(null)}
                                className="btn btn-secondary mt-2 h-8 px-2.5 text-[11px]"
                              >
                                Clear clone source
                              </button>
                            </>
                          ) : (
                            <p>
                              Alt+click (or Option+click) to set the source point, then paint to
                              copy pixels from there.
                            </p>
                          )}
                        </div>
                      </>
                    )}

                    {tool === 'blur' && (
                      <>
                        <RangeField
                          label="Size"
                          value={size}
                          min={8}
                          max={240}
                          unit=" px"
                          onChange={setSize}
                        />
                        <RangeField
                          label="Blur strength"
                          value={blurRadius}
                          min={2}
                          max={40}
                          unit=" px"
                          onChange={setBlurRadius}
                        />
                      </>
                    )}

                    {tool === 'bucket' && (
                      <>
                        <RangeField
                          label="Tolerance"
                          value={tolerance}
                          min={0}
                          max={150}
                          onChange={setTolerance}
                        />
                        <RangeField
                          label="Opacity"
                          value={opacity}
                          min={10}
                          max={100}
                          unit="%"
                          onChange={setOpacity}
                        />
                      </>
                    )}

                    {tool === 'gradient' && (
                      <>
                        <RangeField
                          label="Opacity"
                          value={opacity}
                          min={5}
                          max={100}
                          unit="%"
                          onChange={setOpacity}
                        />
                        <label className="block">
                          <span className="text-[11px] font-bold text-slate-600">
                            Gradient style
                          </span>
                          <select
                            value={gradientMode}
                            onChange={(event) => setGradientMode(event.target.value)}
                            className="input mt-1.5 h-10 w-full py-2 text-xs"
                          >
                            <option value="secondary">To secondary colour</option>
                            <option value="transparent">To transparent</option>
                            <option value="white">To white</option>
                            <option value="black">To black</option>
                          </select>
                        </label>
                      </>
                    )}

                    {isShapeTool && (
                      <>
                        <RangeField
                          label="Size"
                          value={size}
                          min={1}
                          max={80}
                          unit=" px"
                          onChange={setSize}
                        />
                        <RangeField
                          label="Opacity"
                          value={opacity}
                          min={5}
                          max={100}
                          unit="%"
                          onChange={setOpacity}
                        />
                        {isFillableShape && (
                          <>
                            <label className="block">
                              <span className="text-[11px] font-bold text-slate-600">
                                Shape style
                              </span>
                              <select
                                value={shapeStyle}
                                onChange={(event) => setShapeStyle(event.target.value)}
                                className="input mt-1.5 h-10 w-full py-2 text-xs"
                              >
                                <option value="outline">Outline</option>
                                <option value="fill">Fill only</option>
                                <option value="both">Fill + outline</option>
                              </select>
                            </label>
                            {tool === 'rect' && (
                              <RangeField
                                label="Corner radius"
                                value={cornerRadius}
                                min={0}
                                max={200}
                                unit=" px"
                                onChange={setCornerRadius}
                              />
                            )}
                          </>
                        )}
                      </>
                    )}

                    {tool === 'text' && (
                      <>
                        <div>
                          <span className="text-[11px] font-bold text-slate-600">
                            Text presets
                          </span>
                          <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                            {[
                              ['heading', 'Heading'],
                              ['body', 'Body'],
                              ['signature', 'Signature'],
                              ['stamp', 'Stamp'],
                            ].map(([key, label]) => (
                              <button
                                key={key}
                                type="button"
                                onClick={() => applyTextPreset(key)}
                                className="cursor-pointer rounded-lg border border-slate-200 bg-white px-1.5 py-2 text-[10px] font-bold text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <label className="block">
                          <span className="text-[11px] font-bold text-slate-600">Font</span>
                          <select
                            value={fontFamily}
                            onChange={(event) => setFontFamily(event.target.value)}
                            className="input mt-1.5 h-10 w-full py-2 text-xs"
                          >
                            {EDITOR_FONTS.map((font) => (
                              <option key={font.label} value={font.value}>
                                {font.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <RangeField
                          label="Text size"
                          value={fontSize}
                          min={12}
                          max={300}
                          unit=" px"
                          onChange={setFontSize}
                        />
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setFontBold((value) => !value)}
                            aria-pressed={fontBold}
                            className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-extrabold transition ${
                              fontBold
                                ? 'border-blue-500 bg-blue-50 text-blue-700'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                            }`}
                          >
                            Bold
                          </button>
                          <button
                            type="button"
                            onClick={() => setFontItalic((value) => !value)}
                            aria-pressed={fontItalic}
                            className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-bold italic transition ${
                              fontItalic
                                ? 'border-blue-500 bg-blue-50 text-blue-700'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                            }`}
                          >
                            Italic
                          </button>
                          {[
                            ['left', 'Align left'],
                            ['center', 'Align centre'],
                            ['right', 'Align right'],
                          ].map(([value, label]) => (
                            <button
                              key={value}
                              type="button"
                              onClick={() => setTextAlign(value)}
                              aria-pressed={textAlign === value}
                              title={label}
                              aria-label={label}
                              className={`grid h-8 w-8 cursor-pointer place-items-center rounded-lg border text-[10px] font-extrabold transition ${
                                textAlign === value
                                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                                  : 'border-slate-200 bg-white text-slate-500 hover:border-blue-300'
                              }`}
                            >
                              {value === 'left' ? 'L' : value === 'center' ? 'C' : 'R'}
                            </button>
                          ))}
                        </div>
                        <RangeField
                          label="Opacity"
                          value={opacity}
                          min={5}
                          max={100}
                          unit="%"
                          onChange={setOpacity}
                        />
                        <p className="rounded-xl bg-slate-50 px-3 py-2 text-[10px] leading-relaxed text-slate-500">
                          Click on the canvas to add text. Choose a preset or custom font below.
                        </p>
                      </>
                    )}

                    {!isPaintTool &&
                      tool !== 'clone' &&
                      tool !== 'blur' &&
                      tool !== 'bucket' &&
                      tool !== 'gradient' &&
                      !isShapeTool &&
                      tool !== 'text' && (
                        <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
                          {activeTool.hint}
                        </p>
                      )}
                  </div>
                </div>
              </div>
            )}

            {/* Adjust tab */}
            {activeTab === 'adjust' && (
              <div className="space-y-5 p-4">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-400">
                    One-tap looks
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {EDITOR_LOOKS.map((look) => (
                      <button
                        key={look.key}
                        type="button"
                        onClick={() =>
                          setAdjust((current) => ({ ...current, look: look.key }))
                        }
                        aria-pressed={adjust.look === look.key}
                        className={`cursor-pointer rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                          adjust.look === look.key
                            ? 'border-blue-500 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                        }`}
                      >
                        {look.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3.5">
                  <RangeField
                    label="Brightness"
                    value={adjust.brightness}
                    min={50}
                    max={150}
                    unit="%"
                    onChange={(value) => setAdjust((current) => ({ ...current, brightness: value }))}
                  />
                  <RangeField
                    label="Contrast"
                    value={adjust.contrast}
                    min={50}
                    max={150}
                    unit="%"
                    onChange={(value) => setAdjust((current) => ({ ...current, contrast: value }))}
                  />
                  <RangeField
                    label="Saturation"
                    value={adjust.saturation}
                    min={0}
                    max={200}
                    unit="%"
                    onChange={(value) => setAdjust((current) => ({ ...current, saturation: value }))}
                  />
                  <RangeField
                    label="Blur"
                    value={adjust.blur}
                    min={0}
                    max={30}
                    step={0.5}
                    unit=" px"
                    onChange={(value) => setAdjust((current) => ({ ...current, blur: value }))}
                  />
                  <RangeField
                    label="Grayscale"
                    value={adjust.grayscale}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(value) => setAdjust((current) => ({ ...current, grayscale: value }))}
                  />
                  <RangeField
                    label="Sepia"
                    value={adjust.sepia}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(value) => setAdjust((current) => ({ ...current, sepia: value }))}
                  />
                  <RangeField
                    label="Invert"
                    value={adjust.invert}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(value) => setAdjust((current) => ({ ...current, invert: value }))}
                  />
                  <RangeField
                    label="Hue"
                    value={adjust.hue}
                    min={-180}
                    max={180}
                    step={5}
                    unit="°"
                    onChange={(value) => setAdjust((current) => ({ ...current, hue: value }))}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleAutoEnhance}
                    disabled={Boolean(busy) || loading}
                    className="btn btn-secondary h-10 px-3 text-[11px]"
                  >
                    {busy === 'enhance' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Auto enhance
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjust(DEFAULT_EDITOR_ADJUST);
                      toast.success('Adjustments reset.');
                    }}
                    disabled={!adjustmentsActive}
                    className="btn btn-secondary h-10 px-3 text-[11px]"
                  >
                    Reset adjustments
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleApplyAdjust}
                  disabled={!adjustmentsActive || Boolean(busy) || loading}
                  className="btn btn-primary h-10 w-full text-xs"
                >
                  Apply to image
                </button>

                <p className="flex items-start gap-1.5 rounded-xl bg-blue-50/70 px-3 py-2.5 text-[10px] leading-relaxed text-slate-500">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" aria-hidden="true" />
                  Adjustments preview live and are baked into saved, downloaded and printed files.
                </p>
              </div>
            )}

            {/* Canvas tab */}
            {activeTab === 'canvas' && (
              <div className="space-y-5 p-4">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-400">
                    Canvas size
                  </p>
                  <p className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">
                    {canvasMeta.width} × {canvasMeta.height} px
                  </p>
                </div>

                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-400">
                    Rotate &amp; flip
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleRotate(-90)}
                      className="btn btn-secondary h-10 px-3 text-[11px]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Rotate left
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRotate(90)}
                      className="btn btn-secondary h-10 px-3 text-[11px]"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Rotate right
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFlip('h')}
                      className="btn btn-secondary h-10 px-3 text-[11px]"
                    >
                      <FlipHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      Flip horizontal
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFlip('v')}
                      className="btn btn-secondary h-10 px-3 text-[11px]"
                    >
                      <FlipVertical className="h-3.5 w-3.5" aria-hidden="true" />
                      Flip vertical
                    </button>
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-400">
                    Resize
                  </p>
                  <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                    <label className="block">
                      <span className="text-[10px] font-bold text-slate-500">Width (px)</span>
                      <input
                        type="number"
                        min={EDITOR_MIN_DIMENSION}
                        max={EDITOR_MAX_RESIZE}
                        value={resizeW}
                        onChange={(event) => handleResizeWidthChange(event.target.value)}
                        className="input mt-1 h-10 px-2.5 text-sm"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setLockAspect((value) => !value)}
                      title={lockAspect ? 'Unlock aspect ratio' : 'Lock aspect ratio'}
                      aria-label={lockAspect ? 'Unlock aspect ratio' : 'Lock aspect ratio'}
                      className={`icon-btn h-10 w-10 ${
                        lockAspect ? 'border-blue-300 bg-blue-50 text-blue-700' : ''
                      }`}
                    >
                      {lockAspect ? (
                        <Lock className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Unlock className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                    <label className="block">
                      <span className="text-[10px] font-bold text-slate-500">Height (px)</span>
                      <input
                        type="number"
                        min={EDITOR_MIN_DIMENSION}
                        max={EDITOR_MAX_RESIZE}
                        value={resizeH}
                        onChange={(event) => handleResizeHeightChange(event.target.value)}
                        className="input mt-1 h-10 px-2.5 text-sm"
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={handleResize}
                    className="btn btn-secondary mt-2 h-10 w-full text-xs"
                  >
                    Apply resize
                  </button>
                </div>

                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-400">
                    Fit image on a page
                  </p>
                  <div className="mt-2 grid gap-2">
                    {EDITOR_PAPER_PRESETS.map((preset) => (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => handlePagePreset(preset)}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-xs font-bold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/40"
                      >
                        <span className="min-w-0 truncate">{preset.label}</span>
                        <span className="shrink-0 text-[10px] font-medium text-slate-400">
                          {preset.width} × {preset.height}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleFillWhite}
                    className="btn btn-secondary h-10 px-3 text-[11px]"
                  >
                    Fill background white
                  </button>
                  <button
                    type="button"
                    onClick={handleClearTransparent}
                    className="btn btn-secondary h-10 px-3 text-[11px]"
                  >
                    Clear to transparent
                  </button>
                </div>
              </div>
            )}

            {/* Export tab */}
            {activeTab === 'export' && (
              <div className="space-y-5 p-4">
                <label className="block">
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-400">
                    Output name
                  </span>
                  <input
                    type="text"
                    value={exportName}
                    onChange={(event) => setExportName(event.target.value)}
                    placeholder="edited-image"
                    className="input mt-1.5 h-10 w-full py-2 text-sm"
                  />
                </label>

                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-400">
                    File format
                  </p>
                  <div className="mt-2 grid gap-2">
                    {[
                      ['png', 'PNG · lossless'],
                      ['jpg', 'JPG · smaller file'],
                      ['pdf', 'PDF · document'],
                    ].map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setExportFormat(key)}
                        aria-pressed={exportFormat === key}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                          exportFormat === key
                            ? 'border-blue-500 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                        }`}
                      >
                        {label}
                        {exportFormat === key && (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {(exportFormat === 'jpg' || exportFormat === 'pdf') && (
                  <RangeField
                    label="Quality"
                    value={Math.round(exportQuality * 100)}
                    min={60}
                    max={100}
                    unit="%"
                    onChange={(value) => setExportQuality(clamp(value / 100, 0.6, 1))}
                  />
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-[11px] font-bold text-slate-600">Paper size</span>
                    <select
                      value={paperKey}
                      onChange={(event) => setPaperKey(event.target.value)}
                      className="input mt-1.5 h-10 w-full py-2 text-xs"
                    >
                      {Object.keys(PAPER_SIZES).map((key) => (
                        <option key={key} value={key}>
                          {PAPER_SIZES[key].label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-bold text-slate-600">Orientation</span>
                    <select
                      value={orientation}
                      onChange={(event) => setOrientation(event.target.value)}
                      className="input mt-1.5 h-10 w-full py-2 text-xs"
                    >
                      <option value="auto">Auto</option>
                      <option value="portrait">Portrait</option>
                      <option value="landscape">Landscape</option>
                    </select>
                  </label>
                </div>

                <div className="grid gap-2">
                  <button
                    type="button"
                    onClick={handleDownload}
                    disabled={Boolean(busy) || loading}
                    className="btn btn-primary h-10 w-full text-xs"
                  >
                    {busy === 'download' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Download file
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleSaveDocuments}
                      disabled={Boolean(busy) || loading}
                      className="btn btn-secondary h-10 px-2.5 text-[11px]"
                    >
                      {busy === 'save-doc' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Save to documents
                    </button>
                    <button
                      type="button"
                      onClick={handleSavePhotos}
                      disabled={Boolean(busy) || loading}
                      className="btn btn-secondary h-10 px-2.5 text-[11px]"
                    >
                      {busy === 'save-photo' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Brush className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Save to photos
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleBrowserPrint}
                    disabled={Boolean(busy) || loading}
                    className="btn btn-secondary h-10 w-full text-xs"
                  >
                    {busy === 'print' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Print (browser)
                  </button>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-600">
                      <Monitor className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      Local printer (this computer)
                    </p>
                    <button
                      type="button"
                      onClick={() => loadPrinters(true)}
                      disabled={loadingPrinters || Boolean(busy)}
                      title="Refresh printers"
                      aria-label="Refresh printers"
                      className="icon-btn h-8 w-8"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${loadingPrinters ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  {printers.length > 0 ? (
                    <>
                      <select
                        value={selectedPrinter}
                        onChange={(event) => handlePrinterChange(event.target.value)}
                        className="input mt-2 h-10 w-full py-2 text-xs"
                        aria-label="Printer"
                      >
                        {printers.map((printer) => (
                          <option key={printer.name} value={printer.name}>
                            {printer.name}
                            {printer.isDefault ? ' · default' : ''}
                            {printer.virtual ? ' · PDF/virtual' : ''}
                            {printer.offline ? ' · offline' : ''}
                          </option>
                        ))}
                      </select>
                      {selectedPrinterInfo?.virtual && (
                        <p className="mt-1.5 text-[10px] leading-relaxed text-amber-700">
                          This is a PDF/virtual printer, not a paper printer.
                        </p>
                      )}
                      {selectedPrinterInfo?.offline && (
                        <p className="mt-1.5 text-[10px] leading-relaxed text-rose-600">
                          This printer is offline.
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={handleBridgePrint}
                        disabled={Boolean(busy) || loading || !selectedPrinter}
                        className="btn btn-primary mt-2 h-10 w-full text-xs"
                      >
                        {busy === 'bridge' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Print on computer
                      </button>
                    </>
                  ) : loadingPrinters ? (
                    <p className="mt-2 flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Scanning…
                    </p>
                  ) : (
                    <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                      {printerError || 'No local printers found.'}
                    </p>
                  )}
                </div>

                <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-400">
                  <SlidersHorizontal className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Edits stay on this device. Saving adds a new copy; your original stays untouched.
                </p>
              </div>
            )}
          </aside>
        </div>
      </div>

      {loading && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/30 p-4 backdrop-blur-sm">
          <div className="flex items-center gap-2.5 rounded-2xl bg-white px-5 py-3.5 text-sm font-extrabold text-slate-700 shadow-2xl">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
            Opening…
          </div>
        </div>
      )}
    </div>
  );
}

function isShapeToolKey(key) {
  return ['line', 'arrow', 'rect', 'ellipse', 'triangle', 'diamond', 'star'].includes(key);
}
