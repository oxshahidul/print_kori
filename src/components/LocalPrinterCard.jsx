import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Loader2,
  Monitor,
  Printer,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Wifi,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { fetchInstalledPrinters, fetchLanUrls, sendPdfToPrinter } from '../lib/printBridge';

const PRINTER_STORAGE_KEY = 'msp_local_printer';

function statusTone(printer) {
  if (printer?.offline) return 'bg-rose-50 text-rose-700 ring-rose-600/15';
  if (/idle|ready|printing|processing|busy/i.test(printer?.statusLabel || '')) {
    return 'bg-emerald-50 text-emerald-700 ring-emerald-600/15';
  }
  return 'bg-slate-100 text-slate-600 ring-slate-600/10';
}

async function buildTestPagePdf(printerName) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  pdf.setFillColor(248, 250, 252);
  pdf.rect(0, 0, 210, 297, 'F');
  pdf.setDrawColor(37, 99, 235);
  pdf.setLineWidth(0.8);
  pdf.rect(12, 12, 186, 273);
  pdf.setFillColor(37, 99, 235);
  pdf.roundedRect(20, 24, 170, 34, 4, 4, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(22);
  pdf.text('My Smart Print', 28, 38);
  pdf.setFontSize(12);
  pdf.setFont('helvetica', 'normal');
  pdf.text('Local printer test page', 28, 48);
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.text('Printer connection is working', 20, 82);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(12);
  pdf.text(`Printer: ${printerName}`, 20, 96);
  pdf.text(`Sent from this computer at ${new Date().toLocaleString()}`, 20, 104);
  pdf.setDrawColor(203, 213, 225);
  pdf.line(20, 114, 190, 114);
  pdf.setFontSize(11);
  const lines = [
    'If this page printed, the local printer bridge can send jobs from',
    'My Smart Print directly to a printer installed on this computer.',
    '',
    'You can now print documents, photo sheets, group photo sheets and',
    'certificates from the browser. On a phone, open the print sheet and',
    'choose this computer printer by name.',
  ];
  let y = 128;
  lines.forEach((line) => {
    pdf.text(line, 20, y);
    y += 7;
  });
  pdf.setFillColor(239, 246, 255);
  pdf.roundedRect(20, 200, 170, 42, 4, 4, 'F');
  pdf.setTextColor(30, 64, 175);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.text('Private by design', 28, 214);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.text('Files and photos stay in this browser. Nothing is sent to a cloud server.', 28, 223);
  pdf.text('The computer only receives the print job over your local connection.', 28, 230);
  pdf.setTextColor(100, 116, 139);
  pdf.setFontSize(9);
  pdf.text('My Smart Print · personal print desk', 20, 276);
  return pdf.output('blob');
}

export default function LocalPrinterCard({ className = '' }) {
  const toast = useToast();
  const [state, setState] = useState({
    loading: true,
    ok: false,
    printers: [],
    error: '',
  });
  const [selectedName, setSelectedName] = useState(() => {
    try {
      return window.localStorage.getItem(PRINTER_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [refreshing, setRefreshing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [tested, setTested] = useState(null);
  const [lanUrl, setLanUrl] = useState('');

  const loadPrinters = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setState((current) => ({ ...current, loading: true }));
    try {
      const result = await fetchInstalledPrinters({ refresh });
      setState({
        loading: false,
        ok: result.ok,
        printers: result.printers || [],
        error: result.error || '',
      });
      setSelectedName((current) => {
        const printers = result.printers || [];
        if (printers.some((printer) => printer.name === current)) return current;
        return result.defaultPrinter || printers[0]?.name || '';
      });
    } catch {
      setState({
        loading: false,
        ok: false,
        printers: [],
        error: 'Could not reach the local printer bridge. Keep the site running on this computer and try again.',
      });
    } finally {
      if (refresh) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadPrinters(false);
    fetchLanUrls().then((result) => {
      if (result.ok && result.urls?.length) setLanUrl(result.urls[0]);
    });
  }, [loadPrinters]);

  useEffect(() => {
    if (!selectedName) return;
    try {
      window.localStorage.setItem(PRINTER_STORAGE_KEY, selectedName);
    } catch {
      // Storage is optional.
    }
  }, [selectedName]);

  const selectedPrinter = state.printers.find((printer) => printer.name === selectedName) || null;

  const handleTestPrint = async () => {
    if (!selectedPrinter || testing) return;
    setTesting(true);
    setTested(null);
    try {
      const blob = await buildTestPagePdf(selectedPrinter.name);
      const result = await sendPdfToPrinter({
        printer: selectedPrinter.name,
        blob,
        options: {
          copies: 1,
          monochrome: false,
          side: 'simplex',
          scale: 'fit',
          paperTarget: 'a4',
          paper: { widthMm: 210, heightMm: 297, label: 'A4' },
        },
      });
      setTested(result);
      toast.success(`Test page sent to “${result.printer}”. Check the printer output.`, {
        duration: 6000,
      });
    } catch (error) {
      toast.error(error?.message || 'The test page could not be sent to the printer.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <section className={`card overflow-hidden ${className}`}>
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-gradient-to-br from-blue-50/80 via-white to-white px-5 py-4 sm:px-6">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blue-600 text-white shadow-[0_10px_22px_-10px_rgba(37,99,235,0.9)]">
            <Printer className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600">
              Local printer
            </p>
            <h2 className="mt-0.5 text-lg font-extrabold tracking-tight text-slate-900">
              Print from this computer
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
              Choose any printer installed on this PC. A phone can use it too.
            </p>
          </div>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold ring-1 ring-inset ${
            state.loading
              ? 'bg-slate-100 text-slate-500 ring-slate-600/10'
              : state.ok
                ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/15'
                : 'bg-amber-50 text-amber-700 ring-amber-600/15'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              state.loading ? 'bg-slate-400' : state.ok ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
          {state.loading ? 'Checking' : state.ok ? 'Online' : 'Offline'}
        </span>
      </div>

      <div className="space-y-3.5 px-5 py-4 sm:px-6">
        {state.loading ? (
          <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-3 text-xs font-semibold text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-blue-500" aria-hidden="true" />
            Reading printers installed on this computer…
          </div>
        ) : !state.ok ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-800">
            <p className="flex items-start gap-2 font-bold">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Local printer bridge is not reachable.
            </p>
            <p className="mt-1.5 pl-6">
              {state.error || 'Run the site on the computer with npm run dev, then refresh this page.'}
            </p>
            <button
              type="button"
              onClick={() => loadPrinters(true)}
              className="mt-2 ml-6 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-amber-800 transition hover:bg-amber-100"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              Try again
            </button>
          </div>
        ) : state.printers.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
            No printer is installed on this computer yet. Add one in Windows Settings → Bluetooth &amp;
            devices → Printers &amp; scanners, then refresh.
            <button
              type="button"
              onClick={() => loadPrinters(true)}
              className="mt-2 flex cursor-pointer items-center gap-1.5 font-bold text-blue-700 hover:text-blue-800"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh printer list
            </button>
          </div>
        ) : (
          <>
            <label className="block">
              <span className="mb-1 flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <span>Printer installed on this computer</span>
                <span>{`${state.printers.length} found`}</span>
              </span>
              <select
                value={selectedName}
                onChange={(event) => setSelectedName(event.target.value)}
                className="input h-11 text-sm font-bold"
              >
                {state.printers.map((printer) => (
                  <option key={printer.name} value={printer.name}>
                    {printer.name}
                    {printer.isDefault ? ' (default)' : ''}
                    {printer.virtual ? ' · PDF/virtual' : ''}
                  </option>
                ))}
              </select>
            </label>

            {selectedPrinter && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-slate-500">
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset ${statusTone(
                    selectedPrinter,
                  )}`}
                >
                  {selectedPrinter.statusLabel || 'Ready'}
                </span>
                {selectedPrinter.isDefault && <span>Default printer</span>}
                {selectedPrinter.virtual && (
                  <span className="text-amber-700">This is a PDF/virtual printer, not a paper printer.</span>
                )}
                {selectedPrinter.offline && (
                  <span className="text-rose-700">Switch it on and reconnect it before printing.</span>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-primary h-10 px-3.5 text-xs"
                onClick={handleTestPrint}
                disabled={!selectedPrinter || testing}
                title="Send a one-page test sheet to the selected printer"
              >
                {testing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {testing ? 'Sending test…' : 'Print test page'}
              </button>
              <button
                type="button"
                className="btn btn-secondary h-10 px-3 text-xs"
                onClick={() => loadPrinters(true)}
                disabled={refreshing || testing}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                Refresh
              </button>
              <Link to="/orders" className="btn btn-secondary h-10 px-3 text-xs">
                Print a saved order
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {tested && (
              <p className="flex items-start gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Test page sent to “{tested.printer}”. If nothing comes out, check paper, power and the
                printer queue.
              </p>
            )}
          </>
        )}

        <div className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-[11px] leading-relaxed text-slate-600 sm:grid-cols-2">
          <p className="flex items-start gap-2">
            <Monitor className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" aria-hidden="true" />
            <span>
              Keep this site open on the computer while printing. The computer sends the job to the
              selected printer.
            </span>
          </p>
          <p className="flex items-start gap-2">
            <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" aria-hidden="true" />
            <span>
              On your phone, open the print sheet and choose the same printer by name.
              {lanUrl ? (
                <>
                  {' '}
                  Phone link: <span className="break-all font-bold text-slate-700">{lanUrl}</span>
                </>
              ) : null}
            </span>
          </p>
          <p className="flex items-start gap-2">
            <Wifi className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>Phone and computer should be on the same Wi-Fi for phone printing.</span>
          </p>
          <p className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>Print jobs stay on your local connection. Nothing goes to the internet.</span>
          </p>
        </div>
      </div>
    </section>
  );
}
