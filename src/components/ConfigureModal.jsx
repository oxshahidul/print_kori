import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Contrast,
  Copy,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Minus,
  Palette,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import Modal from './Modal';
import PdfPageView from './PdfPageView';
import { useApp } from '../context/AppContext';
import { usePrint } from '../context/PrintContext';
import { useToast } from '../context/ToastContext';
import { formatBytes, formatMoney } from '../lib/format';
import { buildDocumentPrintJob } from '../lib/printJobs';
import {
  PAPER_SIZE_KEYS,
  PAPER_SIZES,
  calculatePrintCost,
  compressPages,
  parsePageRange,
  rateFor,
  rateLabel,
} from '../lib/print';
import { prefersPrintSheet, printSheetPath } from '../lib/phonePrint';

function OptionTile({ active, onClick, icon: Icon, glyph, title, subtitle }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`relative rounded-xl border p-3 text-left transition-all duration-200 ${
        active
          ? 'border-blue-600 bg-blue-50/80 shadow-[0_8px_20px_-14px_rgba(37,99,235,0.9)] ring-2 ring-blue-600/10'
          : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/30'
      }`}
    >
      <span className="flex items-start justify-between gap-2">
        <span
          className={`grid h-8 w-8 place-items-center rounded-lg text-xs font-extrabold transition-colors ${
            active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
          }`}
        >
          {glyph || (Icon ? <Icon className="h-4 w-4" aria-hidden="true" /> : null)}
        </span>
        {active && (
          <span className="grid h-4 w-4 place-items-center rounded-full bg-blue-600 text-white">
            <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
          </span>
        )}
      </span>
      <span className="mt-2.5 block text-[13px] font-bold leading-tight text-slate-900">{title}</span>
      <span className="mt-0.5 block text-[11px] font-medium leading-snug text-slate-500">
        {subtitle}
      </span>
    </button>
  );
}

export default function ConfigureModal({ doc, initialOptions = null, onClose, onSaved }) {
  const { pricing, addOrder } = useApp();
  const { printJob } = usePrint();
  const toast = useToast();
  const navigate = useNavigate();

  const [colorMode, setColorMode] = useState('bw');
  const [paperSize, setPaperSize] = useState('A4');
  const [doubleSided, setDoubleSided] = useState(false);
  const [copiesInput, setCopiesInput] = useState('1');
  const [selectionMode, setSelectionMode] = useState('all');
  const [pageInput, setPageInput] = useState('');
  const [previewPage, setPreviewPage] = useState(1);
  const [busyAction, setBusyAction] = useState(null); // 'save' | 'print'
  const saving = busyAction !== null;
  const [imageUrl, setImageUrl] = useState(null);
  const [imageFailed, setImageFailed] = useState(false);

  const isPdf = doc.kind === 'pdf';
  const totalPages = Math.max(1, doc.pages || 1);

  useEffect(() => {
    const isAll =
      !initialOptions ||
      initialOptions.selectionMode === 'all' ||
      (initialOptions.selectedPages?.length || 0) >= totalPages;

    setColorMode(initialOptions?.colorMode === 'color' ? 'color' : 'bw');
    setPaperSize(PAPER_SIZES[initialOptions?.paperSize] ? initialOptions.paperSize : 'A4');
    setDoubleSided(Boolean(initialOptions?.doubleSided));
    setCopiesInput(String(Math.min(999, Math.max(1, Number(initialOptions?.copies) || 1))));
    setSelectionMode(isAll ? 'all' : 'custom');
    setPageInput(isAll ? '' : initialOptions?.pageInput || compressPages(initialOptions?.selectedPages || []));
    setPreviewPage(1);
    setBusyAction(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id, initialOptions]);

  useEffect(() => {
    if (isPdf || !doc.blob) return undefined;
    const url = URL.createObjectURL(doc.blob);
    setImageUrl(url);
    setImageFailed(false);
    return () => URL.revokeObjectURL(url);
  }, [doc.blob, doc.id, isPdf]);

  const copies = Math.min(999, Math.max(1, parseInt(copiesInput, 10) || 1));

  const rangeResult = useMemo(() => {
    if (selectionMode === 'all') {
      return {
        pages: Array.from({ length: totalPages }, (_, index) => index + 1),
        error: null,
      };
    }
    return parsePageRange(pageInput, totalPages);
  }, [selectionMode, pageInput, totalPages]);

  const selectedPages = rangeResult.pages;
  const pageError = rangeResult.error;
  const effectivePageCount = selectedPages.length;

  const cost = useMemo(
    () =>
      calculatePrintCost(pricing, {
        colorMode,
        paperSize,
        doubleSided,
        copies,
        pageCount: effectivePageCount,
      }),
    [pricing, colorMode, paperSize, doubleSided, copies, effectivePageCount],
  );

  const currency = pricing.currency || '৳';
  const safePreviewPage = Math.min(Math.max(1, previewPage), totalPages);

  const resetOptions = () => {
    setColorMode('bw');
    setPaperSize('A4');
    setDoubleSided(false);
    setCopiesInput('1');
    setSelectionMode('all');
    setPageInput('');
    setPreviewPage(1);
  };

  const stepCopies = (delta) => {
    setCopiesInput(String(Math.min(999, Math.max(1, copies + delta))));
  };

  const handlePageInputBlur = () => {
    if (selectionMode === 'custom' && !pageError && selectedPages.length) {
      const first = selectedPages[0];
      if (first >= 1 && first <= totalPages) setPreviewPage(first);
    }
  };

  const finishOrder = (order) => {
    if (onSaved) {
      onSaved(order);
      setBusyAction(null);
    } else {
      onClose();
      navigate('/orders');
    }
  };

  const buildOrderPayload = () => ({
    category: 'document',
    documentId: doc.id,
    documentName: doc.name,
    documentKind: doc.kind,
    documentMime: doc.mime,
    documentSize: doc.size,
    documentPages: totalPages,
    options: {
      colorMode,
      paperSize,
      doubleSided,
      copies,
      selectionMode,
      pageInput: selectionMode === 'custom' ? pageInput.trim() : '',
      selectedPages,
      pageCount: selectedPages.length,
    },
    pricing: {
      currency,
      rate: cost.rate,
      pagesPerCopy: cost.pagesPerCopy,
      copies: cost.copies,
      printedSides: cost.printedSides,
      sheets: cost.sheets,
      subtotal: cost.subtotal,
      discountPct: cost.discountPct,
      discount: cost.discount,
      total: cost.total,
    },
  });

  const handleSave = async () => {
    if (busyAction) return;
    if (pageError || !selectedPages.length) {
      toast.error('Choose valid pages before saving the order.');
      return;
    }
    setBusyAction('save');
    try {
      const order = await addOrder(buildOrderPayload());
      toast.success(
        `Order ${order.orderNumber} saved · ${formatMoney(order.pricing.total, order.pricing.currency)}`,
      );
      finishOrder(order);
    } catch (error) {
      toast.error(error?.message || 'Could not save this order. Please try again.');
      setBusyAction(null);
    }
  };

  const handlePrintNow = async () => {
    if (busyAction) return;
    if (pageError || !selectedPages.length) {
      toast.error('Choose valid pages before printing.');
      return;
    }
    setBusyAction('print');
    let savedOrder = null;
    try {
      const job = await buildDocumentPrintJob({
        doc,
        options: { paperSize, colorMode, copies, selectedPages },
      });
      savedOrder = await addOrder(buildOrderPayload());
      if (prefersPrintSheet()) {
        toast.success(
          `Order ${savedOrder.orderNumber} saved · ${formatMoney(
            savedOrder.pricing.total,
            savedOrder.pricing.currency,
          )}. Print sheet opened — tap Print, or choose a computer printer by name.`,
          'success',
          { duration: 6500 },
        );
        finishOrder(savedOrder);
        navigate(printSheetPath(savedOrder.id));
        return;
      }
      await printJob(job.element, { pageCss: job.pageCss });
      toast.success(
        `Order ${savedOrder.orderNumber} saved · ${formatMoney(
          savedOrder.pricing.total,
          savedOrder.pricing.currency,
        )}. Print dialog opened${
          doubleSided ? ' — choose two-sided / duplex in the dialog for double-sided paper' : ''
        }.`,
        'success',
        { duration: 6500 },
      );
      finishOrder(savedOrder);
    } catch (error) {
      if (savedOrder) {
        toast.error(
          `Order ${savedOrder.orderNumber} was saved, but the print dialog could not be opened. Find it in Orders and press Print now.`,
        );
        finishOrder(savedOrder);
      } else {
        toast.error(error?.message || 'Could not prepare this print job. Please try again.');
      }
    } finally {
      setBusyAction((current) => (current === 'print' ? null : current));
    }
  };

  const duplexNote =
    Number(pricing.duplexDiscount) > 0
      ? `Two pages per sheet · save ${pricing.duplexDiscount}%`
      : 'Two pages per sheet';

  return (
    <Modal
      onClose={saving ? () => {} : onClose}
      size="2xl"
      title="Print options"
      subtitle={`${doc.name} · ${doc.pages} page${doc.pages === 1 ? '' : 's'} · ${formatBytes(doc.size)}`}
    >
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.04fr)]">
        {/* Preview pane */}
        <div className="border-b border-slate-100 bg-slate-100/80 p-4 sm:p-6 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between gap-3">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-slate-500">
              <Eye className="h-4 w-4 text-blue-600" aria-hidden="true" />
              Live preview
            </p>
            <span className="chip bg-white text-blue-700 shadow-sm">
              {isPdf ? <FileText className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />}
              {isPdf ? 'PDF' : doc.mime?.includes('png') ? 'PNG' : 'JPG'}
            </span>
          </div>

          <div className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-200/60 p-3 sm:p-5">
            {isPdf ? (
              <>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    className="icon-btn h-9 w-9"
                    onClick={() => setPreviewPage((value) => Math.max(1, value - 1))}
                    disabled={safePreviewPage <= 1}
                    aria-label="Preview previous page"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <div className="text-center">
                    <p className="text-xs font-bold text-slate-700">
                      Page {safePreviewPage} <span className="font-medium text-slate-400">of {totalPages}</span>
                    </p>
                    <p
                      className={`mt-0.5 text-[10px] font-bold uppercase tracking-wide ${
                        selectedPages.includes(safePreviewPage)
                          ? 'text-emerald-600'
                          : 'text-slate-400'
                      }`}
                    >
                      {selectedPages.includes(safePreviewPage) ? 'Included in print' : 'Not selected'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="icon-btn h-9 w-9"
                    onClick={() => setPreviewPage((value) => Math.min(totalPages, value + 1))}
                    disabled={safePreviewPage >= totalPages}
                    aria-label="Preview next page"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="thin-scrollbar mx-auto max-h-[430px] w-full max-w-[460px] overflow-y-auto rounded-lg bg-white shadow-[0_16px_36px_-18px_rgba(15,23,42,0.45)] ring-1 ring-slate-200/80">
                  <PdfPageView
                    key={doc.id}
                    blob={doc.blob}
                    pageNumber={safePreviewPage}
                    quality={1.85}
                  />
                </div>
              </>
            ) : (
              <div className="flex min-h-[260px] items-center justify-center py-2">
                {imageUrl && !imageFailed ? (
                  <img
                    src={imageUrl}
                    alt={`Preview of ${doc.name}`}
                    onError={() => setImageFailed(true)}
                    className="mx-auto max-h-[420px] w-auto max-w-full rounded-lg object-contain shadow-[0_16px_36px_-18px_rgba(15,23,42,0.45)] ring-1 ring-slate-200/80"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 py-10 text-slate-400">
                    <ImageIcon className="h-9 w-9" aria-hidden="true" />
                    <span className="text-xs font-semibold">
                      {imageFailed ? 'Preview could not be loaded.' : 'Preparing preview…'}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <p className="mt-3 text-center text-[11px] leading-relaxed text-slate-400 lg:text-left">
            {isPdf
              ? 'Use the arrows to check pages. Your selected pages are highlighted above.'
              : 'Images print as a single page. Paper and colour settings are applied when printing.'}
          </p>
        </div>

        {/* Controls pane */}
        <div className="p-5 sm:p-6">
          <div className="space-y-5">
            <div>
              <p className="label">Colour mode</p>
              <div className="grid grid-cols-2 gap-2.5">
                <OptionTile
                  active={colorMode === 'bw'}
                  onClick={() => setColorMode('bw')}
                  icon={Contrast}
                  title="Black & White"
                  subtitle={`${formatMoney(rateFor(pricing, paperSize, 'bw'), currency)} per side`}
                />
                <OptionTile
                  active={colorMode === 'color'}
                  onClick={() => setColorMode('color')}
                  icon={Palette}
                  title="Colour"
                  subtitle={`${formatMoney(rateFor(pricing, paperSize, 'color'), currency)} per side`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="doc-paper-size" className="label">
                  Paper size
                </label>
                <select
                  id="doc-paper-size"
                  value={paperSize}
                  onChange={(event) => setPaperSize(event.target.value)}
                  className="input h-11 w-full font-semibold"
                  aria-label="Paper size"
                >
                  {PAPER_SIZE_KEYS.map((key) => (
                    <option key={key} value={key}>
                      {key} · {PAPER_SIZES[key].dimensions}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                  {paperSize === 'A3'
                    ? 'A3 rate applies per printed side.'
                    : `${PAPER_SIZES[paperSize]?.dimensions || ''} · billed at the A4 rate per side.`}
                </p>
              </div>

              <div>
                <p className="label">Sides</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <OptionTile
                    active={!doubleSided}
                    onClick={() => setDoubleSided(false)}
                    icon={FileText}
                    title="Single-sided"
                    subtitle="One side per sheet"
                  />
                  <OptionTile
                    active={doubleSided}
                    onClick={() => setDoubleSided(true)}
                    icon={BookOpen}
                    title="Double-sided"
                    subtitle={duplexNote}
                  />
                </div>
              </div>
            </div>

            <div>
              <p className="label">Copies</p>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
                  <button
                    type="button"
                    className="grid h-9 w-9 place-items-center rounded-lg text-slate-600 transition hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-35"
                    onClick={() => stepCopies(-1)}
                    disabled={copies <= 1}
                    aria-label="Decrease copies"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={copiesInput}
                    onChange={(event) => setCopiesInput(event.target.value.replace(/\D/g, '').slice(0, 3))}
                    onBlur={() => setCopiesInput(String(copies))}
                    className="h-9 w-12 border-0 bg-transparent text-center text-sm font-extrabold text-slate-900 outline-none"
                    aria-label="Number of copies"
                  />
                  <button
                    type="button"
                    className="grid h-9 w-9 place-items-center rounded-lg text-slate-600 transition hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-35"
                    onClick={() => stepCopies(1)}
                    disabled={copies >= 999}
                    aria-label="Increase copies"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <Copy className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  {`${copies} ${copies === 1 ? 'copy' : 'copies'} of ${effectivePageCount || 0} ${
                    effectivePageCount === 1 ? 'page' : 'pages'
                  }`}
                </span>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-3">
                <p className="label mb-0">Pages to print</p>
                <span className="text-[11px] font-semibold text-slate-400">
                  {totalPages} page{totalPages === 1 ? '' : 's'} in file
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectionMode('all');
                    setPreviewPage(1);
                  }}
                  className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-bold transition-all ${
                    selectionMode === 'all'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  All pages ({totalPages})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectionMode('custom')}
                  className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-bold transition-all ${
                    selectionMode === 'custom'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Custom range
                </button>
              </div>

              {selectionMode === 'custom' && (
                <div className="animate-fade-in mt-3">
                  <input
                    type="text"
                    value={pageInput}
                    onChange={(event) => setPageInput(event.target.value)}
                    onBlur={handlePageInputBlur}
                    placeholder="e.g. 1-3, 5, 8-10"
                    className={`input ${
                      pageError ? '!border-rose-300 focus:!border-rose-400 focus:!ring-rose-500/10' : ''
                    }`}
                    aria-label="Pages to print"
                    aria-invalid={Boolean(pageError)}
                    aria-describedby="page-range-help"
                  />
                  <p
                    id="page-range-help"
                    className={`mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed ${
                      pageError ? 'font-medium text-rose-600' : 'text-slate-500'
                    }`}
                  >
                    {pageError ? (
                      <>
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{pageError}</span>
                      </>
                    ) : (
                      <span>
                        <span className="font-semibold text-slate-700">
                          {effectivePageCount} page{effectivePageCount === 1 ? '' : 's'} selected
                        </span>
                        {' · '}
                        {compressPages(selectedPages)}
                      </span>
                    )}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Cost estimate */}
          <div className="mt-6 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50/90 via-blue-50/60 to-sky-50/70 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-bold text-slate-800">Cost estimate</p>
              <span className="chip bg-white/85 text-blue-700 shadow-sm">
                {rateLabel(paperSize, colorMode)}
              </span>
            </div>

            <dl className="mt-3 space-y-1.5 text-[13px]">
              <div className="flex items-start justify-between gap-3 text-slate-600">
                <dt>
                  {formatMoney(cost.rate, currency)} × {cost.printedSides} printed side
                  {cost.printedSides === 1 ? '' : 's'}
                </dt>
                <dd className="shrink-0 font-semibold text-slate-800">
                  {formatMoney(cost.subtotal, currency)}
                </dd>
              </div>
              {cost.discount > 0 && (
                <div className="flex items-start justify-between gap-3 text-emerald-700">
                  <dt>Duplex saving ({cost.discountPct}%)</dt>
                  <dd className="shrink-0 font-semibold">
                    −{formatMoney(cost.discount, currency)}
                  </dd>
                </div>
              )}
            </dl>

            <div className="mt-3 flex items-end justify-between gap-4 border-t border-blue-200/70 pt-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                  Total cost
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  {`${cost.pagesPerCopy} ${cost.pagesPerCopy === 1 ? 'page' : 'pages'} × ${
                    cost.copies
                  } ${cost.copies === 1 ? 'copy' : 'copies'} · ${cost.sheets} ${
                    cost.sheets === 1 ? 'sheet' : 'sheets'
                  }`}
                </p>
              </div>
              <p
                key={`${pageError ? 'error' : cost.total}`}
                className={`animate-fade-in text-2xl font-extrabold tracking-tight sm:text-[28px] ${
                  pageError ? 'text-slate-400' : 'text-blue-700'
                }`}
              >
                {pageError ? '—' : formatMoney(cost.total, currency)}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              className="btn btn-primary h-12 flex-1 text-[15px]"
              onClick={handlePrintNow}
              disabled={saving || Boolean(pageError) || effectivePageCount === 0}
            >
              {busyAction === 'print' ? (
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
              className="btn btn-secondary h-12 flex-1"
              onClick={handleSave}
              disabled={saving || Boolean(pageError) || effectivePageCount === 0}
            >
              {busyAction === 'save' ? (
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
            <button
              type="button"
              className="icon-btn h-12 w-full sm:w-12"
              onClick={resetOptions}
              disabled={saving}
              title="Reset print options"
              aria-label="Reset print options"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] leading-relaxed text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Print now saves the order, then opens your browser&apos;s print dialog. PDF pages are
            prepared as print sheets automatically.
          </p>
        </div>
      </div>
    </Modal>
  );
}
