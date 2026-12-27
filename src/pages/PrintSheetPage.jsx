import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Loader2,
  Monitor,
  Printer,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Wifi,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import LanguageToggle from '../components/LanguageToggle';
import { fetchInstalledPrinters, sendPdfToPrinter } from '../lib/printBridge';
import { buildLocalPrinterJob } from '../lib/printPdf';
import { buildOrderPrintJob } from '../lib/printJobs';
import { isMixedPhotoOrder } from '../lib/mixPhoto';
import { getOrderCategory } from '../lib/print';

function waitForImages(root) {
  const images = Array.from(root?.querySelectorAll('img') || []);
  return Promise.all(
    images.map(async (image) => {
      if (image.decode) {
        try {
          await image.decode();
          if (image.naturalWidth > 0) return;
        } catch {
          // Fall through to the load/complete check below.
        }
      }
      if (image.complete && image.naturalWidth > 0) return;
      await new Promise((resolve) => {
        let timer = null;
        const done = () => {
          if (timer) window.clearTimeout(timer);
          image.removeEventListener('load', done);
          image.removeEventListener('error', done);
          resolve();
        };
        image.addEventListener('load', done);
        image.addEventListener('error', done);
        timer = window.setTimeout(done, 8000);
      });
    }),
  );
}

function StatusPill({ printer }) {
  const tone = printer.offline
    ? 'bg-rose-50 text-rose-700 ring-rose-600/15'
    : /idle|ready|printing|processing|busy/i.test(printer.statusLabel || '')
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/15'
      : 'bg-slate-100 text-slate-600 ring-slate-600/10';
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset ${tone}`}>
      {printer.statusLabel || 'Ready'}
    </span>
  );
}

export default function PrintSheetPage() {
  const { orders, documents, photos } = useApp();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('order') || '';
  const pagesRef = useRef(null);

  const [sheet, setSheet] = useState({ status: 'loading', job: null, doc: null, error: '', notFound: false });
  const [prepared, setPrepared] = useState(false);
  const [prepareError, setPrepareError] = useState('');
  const [fitZoom, setFitZoom] = useState(1);

  const [printerState, setPrinterState] = useState({
    loading: true,
    ok: false,
    printers: [],
    error: '',
  });
  const [selectedName, setSelectedName] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState('');
  const [sent, setSent] = useState(null);
  const [sendError, setSendError] = useState('');

  const order = useMemo(() => orders.find((item) => item.id === orderId) || null, [orders, orderId]);
  const orderCategory = order ? getOrderCategory(order) : 'document';

  useEffect(() => {
    document.body.classList.add('print-sheet-mode');
    return () => document.body.classList.remove('print-sheet-mode');
  }, []);

  const loadPrinters = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setPrinterState((current) => ({ ...current, loading: true }));
    try {
      const result = await fetchInstalledPrinters({ refresh });
      setPrinterState({
        loading: false,
        ok: result.ok,
        printers: result.printers || [],
        error: result.error || '',
      });
      setSelectedName((current) => {
        if (result.printers?.some((printer) => printer.name === current)) return current;
        return result.defaultPrinter || result.printers?.[0]?.name || '';
      });
    } catch {
      setPrinterState({
        loading: false,
        ok: false,
        printers: [],
        error: 'Could not reach the local printer bridge. Try refreshing the list.',
      });
    } finally {
      if (refresh) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadPrinters(false);
  }, [loadPrinters]);

  useEffect(() => {
    let alive = true;
    if (!order) {
      setSheet({
        status: 'error',
        job: null,
        doc: null,
        error: 'This print order was not found in this browser’s local library.',
        notFound: true,
      });
      return undefined;
    }
    setSheet({ status: 'loading', job: null, doc: null, error: '', notFound: false });
    setSent(null);
    setSendError('');
    const doc = documents.find((item) => item.id === order.documentId) || null;
    const photo = photos.find((item) => item.id === order.photoId) || null;
    buildOrderPrintJob({ order, doc, photo, photos })
      .then((job) => {
        if (alive) setSheet({ status: 'ready', job, doc, error: '', notFound: false });
      })
      .catch((error) => {
        if (alive) {
          setSheet({
            status: 'error',
            job: null,
            doc: null,
            error: error?.message || 'Could not prepare this order for printing.',
            notFound: false,
          });
        }
      });
    return () => {
      alive = false;
    };
  }, [order, orderId, documents, photos]);

  useEffect(() => {
    if (sheet.status !== 'ready' || !sheet.job) {
      setPrepared(false);
      return undefined;
    }
    let alive = true;
    setPrepared(false);
    setPrepareError('');
    const timer = window.setTimeout(async () => {
      try {
        const root = pagesRef.current;
        if (!root) throw new Error('The print preview could not be prepared.');
        await waitForImages(root);
        if (document.fonts?.ready) {
          try {
            await document.fonts.ready;
          } catch {
            // Fonts are best-effort.
          }
        }
        await new Promise((resolve) => window.setTimeout(resolve, 80));
        if (alive) setPrepared(true);
      } catch (error) {
        if (alive) setPrepareError(error?.message || 'The print preview could not be prepared.');
      }
    }, 60);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [sheet.status, sheet.job]);

  useEffect(() => {
    if (sheet.status !== 'ready' || !sheet.job) return undefined;
    const update = () => {
      const mm = Number(sheet.job.pageWidthMm) || 210;
      const pagePx = (mm * 96) / 25.4;
      const available = Math.min(Math.max(260, window.innerWidth - 24), 900);
      setFitZoom(Math.max(0.16, Math.min(1, available / pagePx)));
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [sheet.status, sheet.job]);

  const selectedPrinter = printerState.printers.find((printer) => printer.name === selectedName) || null;
  const job = sheet.job;

  const handleBrowserPrint = () => {
    if (!prepared) return;
    try {
      window.print();
    } catch {
      toast.error('The browser print dialog could not be opened. Use your browser menu → Print.');
    }
  };

  const handleSendToComputer = async () => {
    if (sending || !prepared || !selectedPrinter || sheet.status !== 'ready') return;
    setSending(true);
    setSent(null);
    setSendError('');
    try {
      setProgress('Preparing high-resolution PDF…');
      await new Promise((resolve) => window.setTimeout(resolve, 30));
      const pageEls = Array.from(pagesRef.current?.querySelectorAll('.print-page') || []);
      const built = await buildLocalPrinterJob({
        order,
        doc: sheet.doc,
        job,
        pageEl: pageEls[0] || null,
        pageEls,
      });
      setProgress(`Sending to ${selectedPrinter.name}…`);
      const result = await sendPdfToPrinter({
        printer: selectedPrinter.name,
        blob: built.pdfBlob,
        options: built.options,
      });
      setSent(result);
      toast.success(`Sent to “${result.printer}” from this computer.`, 'success', { duration: 6000 });
    } catch (error) {
      setSendError(
        error?.message ||
          'The computer could not print this job. Check that the selected printer is switched on, online and loaded with paper.',
      );
    } finally {
      setSending(false);
      setProgress('');
    }
  };

  const pageLabel = job
    ? `${
        job.category === 'photo' && job.totalPhotos
          ? `${job.totalPhotos} photo${job.totalPhotos === 1 ? '' : 's'} · ${job.pageCount} sheet${
              job.pageCount === 1 ? '' : 's'
            } · `
          : `${job.pageCount} printed page${job.pageCount === 1 ? '' : 's'} · `
      }${
        job.category === 'photo'
          ? job.product?.paperLabel || `${job.pageWidthMm} × ${job.pageHeightMm} mm`
          : job.category === 'certificate'
            ? `${job.spec?.paperSize || ''} ${job.spec?.orientation || ''} · ${job.pageWidthMm} × ${job.pageHeightMm} mm`
            : `${job.paperSize || 'A4'} · ${job.pageWidthMm} × ${job.pageHeightMm} mm`
      }`
    : '';

  const browserTip =
    job?.category === 'photo'
      ? 'Choose 100% scale, no margins, and the matching photo paper. Turn Background graphics ON so cutting guides print.'
      : job?.category === 'certificate'
        ? 'Choose 100% scale, no margins, and match the paper size. Turn Background graphics ON so the theme colours print.'
        : job?.category === 'document' && order?.options?.doubleSided
          ? 'Turn on two-sided / duplex (flip on long edge) in the dialog and match the selected paper size.'
          : 'Match the selected paper size, 100% scale and no margins for an exact-size print.';

  return (
    <div className="print-sheet-app flex min-h-dvh flex-col bg-slate-100 text-slate-900">
      <header className="print-sheet-noprint sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-4xl items-center gap-2.5 px-3 py-3 sm:gap-3 sm:px-5">
          <Link
            to="/orders"
            className="icon-btn h-10 w-10 shrink-0"
            aria-label="Back to orders"
            title="Back to orders"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-600">
              Print sheet · phone &amp; desktop
            </p>
            <h1 className="truncate text-sm font-extrabold text-slate-900 sm:text-base">
              {order ? `${order.orderNumber} · ${order.documentName}` : 'Print sheet'}
            </h1>
            {job && <p className="truncate text-[11px] font-medium text-slate-500">{pageLabel}</p>}
          </div>
          <LanguageToggle className="h-10" />
          <button
            type="button"
            className="btn btn-secondary h-10 shrink-0 px-3 text-xs sm:px-4"
            onClick={handleBrowserPrint}
            disabled={!prepared}
          >
            {prepared ? (
              <Printer className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">Browser</span> print
          </button>
        </div>
      </header>

      {sheet.status === 'loading' && (
        <div className="grid flex-1 place-items-center px-4 py-16">
          <div className="text-center">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-blue-600" aria-hidden="true" />
            <p className="mt-3 text-sm font-bold text-slate-700">Preparing your print sheet…</p>
            <p className="mt-1 text-xs text-slate-500">
              Loading the original file and rasterising PDF pages on this device.
            </p>
          </div>
        </div>
      )}

      {sheet.status === 'error' && (
        <div className="mx-auto w-full max-w-lg px-4 py-12">
          <div className="card p-6 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-600">
              <AlertCircle className="h-7 w-7" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-extrabold text-slate-900">
              {sheet.notFound ? 'Order not found' : 'This order cannot be printed yet'}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-500">{sheet.error}</p>
            <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row">
              <Link to="/orders" className="btn btn-primary h-11 px-5">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to orders
              </Link>
              {!sheet.notFound && order && orderCategory === 'photo' && (
                <Link
                  to={
                    isMixedPhotoOrder(order)
                      ? `/photos/mix?order=${encodeURIComponent(order.id)}`
                      : `/photos?order=${encodeURIComponent(order.id)}`
                  }
                  className="btn btn-secondary h-11 px-5"
                >
                  Upload the {isMixedPhotoOrder(order) ? 'missing' : ''} photo again
                </Link>
              )}
              {!sheet.notFound && order && orderCategory === 'document' && (
                <Link to="/documents" className="btn btn-secondary h-11 px-5">
                  Go to documents
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {sheet.status === 'ready' && job && (
        <>
          <div className="print-sheet-noprint mx-auto w-full max-w-3xl space-y-4 px-4 pt-4 sm:px-6 sm:pt-6">
            {/* Computer printer bridge */}
            <section className="card overflow-hidden">
              <div className="flex items-start gap-3 border-b border-slate-100 p-4 sm:p-5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-600">
                  <Monitor className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-extrabold text-slate-900 sm:text-base">
                    Print with a printer on this computer
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Every printer installed on the computer is listed here by name. Your phone does
                    not need to discover the printer on Wi-Fi — the computer does the printing for
                    you.
                  </p>
                </div>
                <button
                  type="button"
                  className="icon-btn h-9 w-9 shrink-0"
                  onClick={() => loadPrinters(true)}
                  disabled={refreshing || sending}
                  aria-label="Refresh printer list"
                  title="Refresh printer list"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              <div className="space-y-3.5 p-4 sm:p-5">
                {printerState.loading && (
                  <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-3 text-xs font-semibold text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
                    Reading installed printers from the computer…
                  </div>
                )}

                {!printerState.loading && !printerState.ok && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p>{printerState.error}</p>
                      <button
                        type="button"
                        className="btn btn-secondary mt-2.5 h-8 px-3 text-[11px]"
                        onClick={() => loadPrinters(true)}
                        disabled={refreshing}
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                        Try again
                      </button>
                    </div>
                  </div>
                )}

                {!printerState.loading && printerState.ok && printerState.printers.length === 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
                    No printers are installed on this computer. Add the printer in Windows Settings →
                    Bluetooth &amp; devices → Printers &amp; scanners, then tap refresh.
                  </div>
                )}

                {!printerState.loading && printerState.ok && printerState.printers.length > 0 && (
                  <>
                    <div className="thin-scrollbar grid max-h-[290px] gap-2 overflow-y-auto pr-0.5 sm:grid-cols-2">
                      {printerState.printers.map((printer) => {
                        const active = printer.name === selectedName;
                        return (
                          <button
                            key={printer.name}
                            type="button"
                            onClick={() => setSelectedName(printer.name)}
                            aria-pressed={active}
                            className={`flex w-full items-start gap-2.5 rounded-2xl border-2 p-3 text-left transition ${
                              active
                                ? 'border-blue-600 bg-blue-50/70 shadow-[0_12px_26px_-20px_rgba(37,99,235,0.9)]'
                                : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/30'
                            }`}
                          >
                            <span
                              className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                                active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              <Printer className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block break-words text-xs font-extrabold leading-snug text-slate-900">
                                {printer.name}
                              </span>
                              <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                {printer.isDefault && (
                                  <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                    Default
                                  </span>
                                )}
                                <StatusPill printer={printer} />
                                {printer.virtual && (
                                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 ring-1 ring-inset ring-slate-200">
                                    PDF / virtual
                                  </span>
                                )}
                              </span>
                              {printer.paperSizes?.length > 0 && (
                                <span className="mt-1.5 block truncate text-[10px] font-medium text-slate-400">
                                  {printer.paperSizes.slice(0, 3).join(' · ')}
                                  {printer.paperSizes.length > 3 ? ' …' : ''}
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {selectedPrinter?.offline && (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                        <p>
                          <strong className="font-bold">{selectedPrinter.name}</strong> reports{' '}
                          {selectedPrinter.statusLabel || 'Offline'}. Switch the printer on and
                          reconnect it to the computer before printing. You can still try sending.
                        </p>
                      </div>
                    )}
                    {selectedPrinter?.virtual && (
                      <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
                        <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                        <p>
                          {selectedPrinter.name} is a PDF/virtual printer — a save window will open
                          on the computer, not on your phone.
                        </p>
                      </div>
                    )}
                  </>
                )}

                {prepareError && (
                  <p className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-relaxed text-rose-700">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {prepareError}
                  </p>
                )}

                {!prepared && !prepareError && (
                  <p className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" aria-hidden="true" />
                    Preparing high-resolution print pages…
                  </p>
                )}

                <button
                  type="button"
                  className="btn btn-primary h-12 w-full px-5 text-sm sm:text-[15px]"
                  onClick={handleSendToComputer}
                  disabled={!prepared || sending || !selectedPrinter || !printerState.ok}
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">
                    {sending
                      ? progress || 'Sending to computer…'
                      : selectedPrinter
                        ? `Print on computer · ${selectedPrinter.name}`
                        : 'Choose a printer above'}
                  </span>
                </button>
                <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
                  The print file goes straight to your own computer on this local connection. Nothing
                  is sent to the internet.
                </p>

                {sent && (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs leading-relaxed text-emerald-800"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    <div>
                      <p className="font-extrabold">
                        Sent to “{sent.printer}” from this computer.
                      </p>
                      <p className="mt-0.5">
                        Check that printer for the pages. If nothing comes out, confirm it is
                        switched on, online and loaded with the right paper.
                      </p>
                    </div>
                  </div>
                )}

                {sendError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs leading-relaxed text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                    <p>{sendError}</p>
                  </div>
                )}
              </div>
            </section>

            {/* Browser dialog fallback */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-slate-100 text-slate-600">
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-extrabold text-slate-900">Or use this device’s print dialog</h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Tap <strong className="font-bold text-slate-700">Browser print</strong> above (or
                    the big button below), then choose a Wi-Fi / AirPrint / USB printer or{' '}
                    <strong className="font-bold text-slate-700">Save as PDF</strong>. {browserTip}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary mt-3.5 h-11 w-full px-5 text-sm"
                onClick={handleBrowserPrint}
                disabled={!prepared}
              >
                {prepared ? (
                  <Printer className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                {prepared ? 'Open browser print dialog' : 'Preparing print pages…'}
              </button>
              <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
                <Wifi className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Browser printing needs the phone and printer on the same network, or a direct
                Wi-Fi/USB connection. The computer printer list above works even when your phone
                cannot see the printer.
              </p>
            </section>
          </div>

          <main className="print-sheet-viewport mx-auto w-full max-w-[920px] px-3 py-5">
            <div
              ref={pagesRef}
              className="print-sheet-pages"
              style={{ zoom: fitZoom }}
            >
              {job.element}
            </div>
          </main>
          <style>{job.pageCss}</style>
        </>
      )}
    </div>
  );
}
