import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Brush,
  Camera,
  CheckCircle2,
  Contrast,
  EyeOff,
  FileDown,
  FilePenLine,
  Image as ImageIcon,
  Layers,
  Lock,
  Monitor,
  Palette,
  PenTool,
  Printer,
  QrCode,
  ReceiptText,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Upload,
  Wand2,
  Wifi,
} from 'lucide-react';
import DocumentLibrary from '../components/DocumentLibrary';
import LocalPrinterCard from '../components/LocalPrinterCard';
import QrCodeImage from '../components/QrCodeImage';
import QrShareModal from '../components/QrShareModal';
import { useApp } from '../context/AppContext';
import { formatMoney } from '../lib/format';
import { fetchLanUrls } from '../lib/printBridge';
import { calculatePrintCost } from '../lib/print';

const STEPS = [
  {
    number: '01',
    icon: Upload,
    title: 'Upload your file',
    text: 'Drop in any document format — PDF, Word, Excel, PowerPoint, images, text and more. It is converted privately into print-ready pages in your browser.',
    tint: 'bg-blue-50 text-blue-600',
  },
  {
    number: '02',
    icon: SlidersHorizontal,
    title: 'Dial in your print',
    text: 'Pick colour or black & white, A4 or A3, single or double-sided, copies, and the exact pages you need.',
    tint: 'bg-sky-50 text-sky-600',
  },
  {
    number: '03',
    icon: ReceiptText,
    title: 'Print, save & manage',
    text: 'See the live cost, press Print now to open your browser print dialog, and track the saved order from pending to completed in your private dashboard.',
    tint: 'bg-indigo-50 text-indigo-600',
  },
];

const RATE_CARDS = [
  { key: 'a4bw', size: 'A4', mode: 'Black & White', icon: Contrast, accent: 'text-slate-700 bg-slate-100' },
  { key: 'a4color', size: 'A4', mode: 'Colour', icon: Palette, accent: 'text-blue-700 bg-blue-50' },
  { key: 'a3bw', size: 'A3', mode: 'Black & White', icon: Contrast, accent: 'text-slate-700 bg-slate-100' },
  { key: 'a3color', size: 'A3', mode: 'Colour', icon: Palette, accent: 'text-blue-700 bg-blue-50' },
];

export default function HomePage() {
  const { pricing } = useApp();
  const [qrOpen, setQrOpen] = useState(false);
  const [lanUrl, setLanUrl] = useState('');
  const currency = pricing.currency || '৳';
  const homeUrl = new URL(import.meta.env.BASE_URL || '/', window.location.origin).href;
  const isLocalhost = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(
    window.location.hostname.toLowerCase(),
  );
  const qrTargetUrl = isLocalhost && lanUrl ? lanUrl : homeUrl;

  useEffect(() => {
    let active = true;
    fetchLanUrls().then((result) => {
      if (active && result.ok && result.urls?.length) setLanUrl(result.urls[0]);
    });
    return () => {
      active = false;
    };
  }, []);

  const sample = calculatePrintCost(pricing, {
    colorMode: 'color',
    paperSize: 'A4',
    doubleSided: true,
    copies: 2,
    pageCount: 12,
  });

  return (
    <>
      {/* Hero */}
      <section className="hero-glow relative overflow-hidden border-b border-slate-200/60">
        <div className="bg-grid-soft pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-blue-200/30 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 sm:pb-20 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8 lg:px-8 lg:pb-24 lg:pt-20">
          <div className="animate-slide-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-white/85 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-blue-700 shadow-sm backdrop-blur sm:text-xs">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Personal print desk · 100% private
            </span>

            <h1 className="text-balance mt-5 text-[2.65rem] font-extrabold leading-[1.04] tracking-[-0.04em] text-slate-900 sm:text-6xl xl:text-[4.4rem]">
              Upload it.
              <br />
              Price it.
              <br />
              <span className="relative inline-block bg-gradient-to-r from-blue-700 via-blue-600 to-sky-500 bg-clip-text text-transparent">
                Print it.
                <svg
                  className="absolute -bottom-2 left-0 h-3 w-full text-blue-300/80"
                  viewBox="0 0 240 12"
                  fill="none"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 9C58 2 146 2 237 6"
                    stroke="currentColor"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="mt-7 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              My Smart Print is your own private print desk. Upload documents, edit and lay out
              passport or press photos, combine 2–3 people on one sheet and design certificates —
              see the exact cost in Bangladeshi Taka (৳), then print on this computer's printer or
              send the job from your phone over Wi-Fi.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <a href="#upload" className="btn btn-primary h-12 px-6 text-[15px]">
                Upload documents
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <Link to="/photos" className="btn btn-secondary h-12 px-6 text-[15px]">
                <Wand2 className="h-4 w-4" aria-hidden="true" />
                Edit photos
              </Link>
              <Link to="/editor" className="btn btn-secondary h-12 px-6 text-[15px]">
                <Brush className="h-4 w-4" aria-hidden="true" />
                Visual editor
              </Link>
              <Link to="/orders" className="btn btn-secondary h-12 px-6 text-[15px]">
                <ReceiptText className="h-4 w-4" aria-hidden="true" />
                View my orders
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2.5 text-[13px] font-semibold text-slate-600">
              {[
                'PDF, JPG & PNG',
                'Local PC & phone printing',
                'Photo editor + filters',
                'Group photo sheets',
                'Full visual editor',
                'Passport, press photos & certificates',
              ].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                  {item}
                </span>
              ))}
            </div>
          </div>

          {/* Hero visual */}
          <div className="animate-slide-up relative mx-auto h-[440px] w-full max-w-[500px] sm:h-[470px]" style={{ animationDelay: '120ms' }}>
            <div
              className="absolute left-1/2 top-1/2 h-[340px] w-[340px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-blue-200/70 sm:h-[390px] sm:w-[390px]"
              aria-hidden="true"
            />
            <div
              className="bg-dots-soft absolute right-2 top-2 h-28 w-28 opacity-70"
              aria-hidden="true"
            />
            <div
              className="absolute bottom-6 right-10 h-24 w-24 rounded-full bg-gradient-to-br from-sky-300/50 to-blue-500/30 blur-2xl"
              aria-hidden="true"
            />

            <div className="absolute left-1/2 top-1/2 w-[86%] max-w-[340px] -translate-x-1/2 -translate-y-1/2 -rotate-2 rounded-[26px] bg-white p-4 shadow-[0_44px_90px_-34px_rgba(30,64,175,0.55)] ring-1 ring-slate-200/80 transition-transform duration-500 hover:rotate-0 sm:p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-400" />
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                </div>
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.14em] text-blue-700">
                  Print job
                </span>
              </div>

              <div className="mt-4 flex items-center gap-4 rounded-2xl border border-slate-100 bg-gradient-to-br from-slate-50 to-blue-50/70 p-3.5">
                <div className="relative h-[86px] w-[64px] shrink-0 overflow-hidden rounded-lg bg-white shadow-[0_8px_18px_-8px_rgba(15,23,42,0.35)] ring-1 ring-slate-200">
                  <div className="h-3.5 w-full bg-gradient-to-r from-blue-600 to-sky-400" />
                  <div className="space-y-1.5 p-2">
                    <div className="h-1.5 w-3/4 rounded-full bg-slate-300" />
                    <div className="h-1 w-full rounded-full bg-slate-200" />
                    <div className="h-1 w-5/6 rounded-full bg-slate-200" />
                    <div className="mt-2 h-6 w-full rounded bg-blue-50" />
                    <div className="h-1 w-2/3 rounded-full bg-slate-200" />
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">Project report.pdf</p>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-400">12 pages · PDF</p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <span className="rounded-md bg-white px-2 py-1 text-[10px] font-bold text-blue-700 shadow-sm ring-1 ring-blue-100">
                      A4
                    </span>
                    <span className="rounded-md bg-white px-2 py-1 text-[10px] font-bold text-blue-700 shadow-sm ring-1 ring-blue-100">
                      Colour
                    </span>
                    <span className="rounded-md bg-white px-2 py-1 text-[10px] font-bold text-blue-700 shadow-sm ring-1 ring-blue-100">
                      Double-sided
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-2xl bg-slate-900 p-4 text-white">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
                  <span>Estimated total</span>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-sky-300">
                    {sample.copies} copies · {sample.sheets} sheets
                  </span>
                </div>
                <div className="mt-1.5 flex items-end justify-between gap-3">
                  <p className="text-[32px] font-extrabold leading-none tracking-tight">
                    {formatMoney(sample.total, currency)}
                  </p>
                  <div className="text-right text-[10px] leading-relaxed text-slate-400">
                    <p>
                      {formatMoney(sample.rate, currency)} × {sample.printedSides} sides
                    </p>
                    {sample.discount > 0 && (
                      <p className="font-bold text-emerald-400">
                        Duplex saving {formatMoney(sample.discount, currency)}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between px-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-600">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Ready to save & print
                </span>
                <span className="text-[10px] font-semibold text-slate-400">No payment needed</span>
              </div>
            </div>

            {/* Floating cards */}
            <div className="animate-float absolute right-0 top-3 flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white/95 px-3 py-2.5 shadow-[0_18px_36px_-18px_rgba(15,23,42,0.35)] backdrop-blur sm:right-1 lg:-right-2">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-blue-50 text-blue-600">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="leading-tight">
                <span className="block text-[11px] font-extrabold text-slate-900">Private &amp; local</span>
                <span className="block text-[10px] font-medium text-slate-400">Stored on your device</span>
              </span>
            </div>

            <div
              className="animate-float-slow absolute bottom-4 left-0 flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white/95 px-3 py-2.5 shadow-[0_18px_36px_-18px_rgba(15,23,42,0.35)] backdrop-blur sm:left-2 lg:-left-3"
              style={{ animationDelay: '1.2s' }}
            >
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
                <Contrast className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="leading-tight">
                <span className="block text-[11px] font-extrabold text-slate-900">
                  A4 B&amp;W from {formatMoney(pricing.a4bw, currency)}
                </span>
                <span className="block text-[10px] font-medium text-slate-400">per printed side</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Local printer + phone printing */}
      <section
        id="local-printer"
        className="relative scroll-mt-24 overflow-hidden border-b border-slate-200/70 bg-gradient-to-b from-white via-slate-50 to-white py-14 sm:py-16 lg:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-600">
                Local printer &amp; phone sharing
              </p>
              <h2 className="text-balance mt-2 text-3xl font-extrabold tracking-[-0.03em] text-slate-900 sm:text-4xl">
                Print on your computer printer — from any device.
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-slate-500">
                My Smart Print reads the printers installed on this computer by name. Send documents,
                photo sheets and certificates straight to them, or scan the QR from your phone and
                choose the same printer while your PC does the printing.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <span className="chip bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/10">
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                PC printer bridge
              </span>
              <span className="chip bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/10">
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                Phone → PC
              </span>
            </div>
          </div>

          <div className="mt-8 grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
            <LocalPrinterCard />

            <div className="grid gap-5">
              <div className="card p-5 sm:p-6">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-indigo-50 text-indigo-600">
                    <Smartphone className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-indigo-600">
                      Phone printing
                    </p>
                    <h3 className="mt-0.5 text-lg font-extrabold tracking-tight text-slate-900">
                      Send a job from your phone to this PC
                    </h3>
                  </div>
                </div>
                <ol className="mt-5 space-y-3.5">
                  {[
                    {
                      icon: Monitor,
                      title: 'Keep this site open on the computer',
                      text: 'The computer must stay awake and online while it prints. No cloud account or app install is needed.',
                    },
                    {
                      icon: Wifi,
                      title: 'Connect the phone to the same Wi-Fi',
                      text: 'Scan the home QR code or open the Network link shown on the computer in your phone browser.',
                    },
                    {
                      icon: Printer,
                      title: 'Choose the PC printer by name',
                      text: 'Open a saved order, photo sheet or certificate, press Print, then pick the printer installed on the computer.',
                    },
                  ].map((step, index) => {
                    const StepIcon = step.icon;
                    return (
                      <li key={step.title} className="flex items-start gap-3">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600">
                          <StepIcon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            <span className="mr-1.5 text-[11px] font-extrabold text-indigo-500">
                              0{index + 1}
                            </span>
                            {step.title}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{step.text}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <div className="mt-5 flex flex-wrap gap-2">
                  <a href="#qr" className="btn btn-secondary h-10 px-3.5 text-xs">
                    <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                    Show phone QR
                  </a>
                  <Link to="/orders" className="btn btn-secondary h-10 px-3.5 text-xs">
                    <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
                    Open saved orders
                  </Link>
                </div>
              </div>

              <div className="relative overflow-hidden rounded-[1.5rem] bg-slate-900 p-5 text-white shadow-[0_28px_60px_-36px_rgba(15,23,42,0.8)] sm:p-6">
                <div
                  className="pointer-events-none absolute -right-14 -top-16 h-44 w-44 rounded-full bg-blue-600/40 blur-3xl"
                  aria-hidden="true"
                />
                <div className="relative">
                  <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-sky-300">
                    <Layers className="h-4 w-4" aria-hidden="true" />
                    Everything prints the same way
                  </p>
                  <h3 className="mt-1.5 text-lg font-extrabold tracking-tight">
                    One print flow for every job
                  </h3>
                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs font-semibold">
                    {[
                      'PDF & image documents',
                      'Passport & stamp sheets',
                      'Group photo sheets',
                      'Single photo prints',
                      'Certificates & awards',
                      'Saved order reprints',
                    ].map((item) => (
                      <span
                        key={item}
                        className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 text-slate-200"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                        {item}
                      </span>
                    ))}
                  </div>
                  <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
                    On the computer the job goes directly to the selected printer. The normal browser
                    print dialog is always available as a fallback, and files never leave your device
                    except for the local print job.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Upload + recent documents */}
      <section id="upload" className="scroll-mt-24 bg-slate-50 py-14 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-600">
              Start printing
            </p>
            <h2 className="text-balance mt-2 text-3xl font-extrabold tracking-[-0.03em] text-slate-900 sm:text-4xl">
              From file to finished order in moments
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-slate-500">
              Upload a document below. Your recent files appear instantly — open any one to choose
              print options and see the cost.
            </p>
          </div>

          <div className="relative mt-9 overflow-hidden rounded-[2rem] border border-slate-200/80 bg-gradient-to-b from-blue-50/60 via-white to-white p-4 shadow-[0_30px_70px_-40px_rgba(30,64,175,0.35)] sm:p-6 lg:p-8">
            <div
              className="bg-dots-soft pointer-events-none absolute right-0 top-0 h-36 w-36 opacity-50"
              aria-hidden="true"
            />
            <div className="relative">
              <DocumentLibrary compact />
            </div>
          </div>
        </div>
      </section>

      {/* Photos, certificates & direct printing */}
      <section className="border-t border-slate-200/70 bg-white py-14 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-600">
              More from your print desk
            </p>
            <h2 className="text-balance mt-2 text-3xl font-extrabold tracking-[-0.03em] text-slate-900 sm:text-4xl">
              Passport photos, press prints and certificates.
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-slate-500">
              Everything a small press or stationery shop prints, laid out accurately before it
              reaches your printer. Upload or write, preview it live, then print directly from the
              browser.
            </p>
          </div>

          <div className="mt-9 grid gap-5 lg:grid-cols-2">
            <article className="group relative overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-gradient-to-br from-amber-50/80 via-white to-white p-6 shadow-[0_26px_60px_-42px_rgba(180,83,9,0.45)] transition-all duration-300 hover:-translate-y-1 hover:border-amber-200 sm:p-7">
              <div
                className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-amber-100/70 blur-2xl"
                aria-hidden="true"
              />
              <div className="relative flex items-start justify-between gap-3">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-100 text-amber-700 ring-4 ring-white">
                  <Camera className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="chip bg-white text-amber-800 shadow-sm">
                  From {formatMoney(pricing.photo?.passportSheet ?? 0, currency)} / sheet
                </span>
              </div>
              <p className="relative mt-5 text-[11px] font-bold uppercase tracking-[0.16em] text-amber-700">
                Photo press studio
              </p>
              <h3 className="relative mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900">
                Passport &amp; stamp photos, ready to cut
              </h3>
              <p className="relative mt-2.5 text-sm leading-relaxed text-slate-600">
                Upload a photo, let auto face framing place it, then edit it your way — zoom, position,
                rotate, flip, brightness, contrast, saturation, auto enhance and one-tap looks. Get a
                press-ready 4R sheet or custom millimetre size, print single photos up to A3, or combine
                2–3+ people on one mixed sheet with separate edits and copies for each person.
              </p>
              <ul className="relative mt-5 space-y-2 text-sm text-slate-600">
                {[
                  'Auto face framing for passport & stamp sizes',
                  'Zoom, position, rotate, flip, brightness, contrast & saturation',
                  '10 one-tap looks + auto enhance, baked at high resolution',
                  'Custom width × height mm with manual pieces & partial last sheet',
                  'Passport, stamp, 4R, 5R, 6R, 8R, A4 & A3 photo sheets',
                  'Group sheet: 2–3+ people together, own edit & copies per person',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
              <div className="relative mt-6 flex flex-wrap gap-2.5">
                <Link to="/photos" className="btn btn-primary h-11 px-5 text-sm">
                  Open photo studio
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/photos/mix"
                  className="btn h-11 border border-amber-300 bg-white px-4 text-sm text-amber-800 hover:border-amber-400 hover:bg-amber-50"
                >
                  Group sheet · 2–3 people
                </Link>
              </div>
            </article>

            <article className="group relative overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-gradient-to-br from-violet-50/80 via-white to-white p-6 shadow-[0_26px_60px_-42px_rgba(109,40,217,0.42)] transition-all duration-300 hover:-translate-y-1 hover:border-violet-200 sm:p-7">
              <div
                className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-violet-100/70 blur-2xl"
                aria-hidden="true"
              />
              <div className="relative flex items-start justify-between gap-3">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-violet-100 text-violet-700 ring-4 ring-white">
                  <Award className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="chip bg-white text-violet-800 shadow-sm">4 press themes</span>
              </div>
              <p className="relative mt-5 text-[11px] font-bold uppercase tracking-[0.16em] text-violet-700">
                Certificate studio
              </p>
              <h3 className="relative mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900">
                Certificates &amp; awards with live preview
              </h3>
              <p className="relative mt-2.5 text-sm leading-relaxed text-slate-600">
                Type the recipient, award line, date and signatory once. Pick a theme and watch the
                finished certificate update as you type, then print it cleanly on A4 or A3.
              </p>
              <ul className="relative mt-5 space-y-2 text-sm text-slate-600">
                {[
                  'Royal Navy, Burgundy, Emerald & Modern Sky themes',
                  'A4 or A3 · landscape or portrait · colour or B&W',
                  'Editable title, recipient, description, date & signatory',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
              <Link to="/certificates" className="btn btn-primary relative mt-6 h-11 px-5 text-sm">
                Open certificate studio
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </article>
          </div>

          <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white">
              <Printer className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="text-sm leading-relaxed text-slate-600">
              <strong className="font-bold text-slate-900">
                Print directly to this computer's printer or from the browser.
              </strong>{' '}
              Every document, photo sheet, group sheet and certificate has a <strong>Print now</strong>{' '}
              button that sends the job to your selected PC printer (or opens the browser print dialog),
              with the correct paper size, colours and pages — and saves the order automatically.
            </p>
          </div>
        </div>
      </section>

      {/* Visual editor studio */}
      <section
        id="editor"
        className="relative scroll-mt-24 overflow-hidden border-t border-slate-800 bg-slate-950 py-14 text-white sm:py-16 lg:py-20"
      >
        <div
          className="pointer-events-none absolute -left-24 top-0 h-80 w-80 rounded-full bg-blue-600/35 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-28 right-0 h-80 w-80 rounded-full bg-violet-500/25 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="bg-dots-soft pointer-events-none absolute right-1/4 top-6 h-32 w-32 opacity-20"
          aria-hidden="true"
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:px-8">
          <div>
            <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-sky-300">
              <Brush className="h-4 w-4" aria-hidden="true" />
              Visual Editor Studio
            </p>
            <h2 className="text-balance mt-3 text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">
              A full editing studio for photos, documents and certificates
            </h2>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-slate-300">
              Open the visual editor and use a Photoshop-style toolbox on any image: select, crop,
              brush, eraser, highlighter, clone, blur, fill, gradient, eyedropper, shapes, arrows
              and text. Add whiteout, redaction, signatures and stamps to documents, or decorate a
              certificate snapshot with logos and notes before printing.
            </p>
            <div className="mt-7 flex flex-wrap gap-2.5">
              <Link
                to="/editor"
                className="btn h-12 bg-white px-6 text-[15px] text-slate-900 shadow-lg shadow-black/20 hover:bg-blue-50 active:scale-[0.98]"
              >
                Open visual editor
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/document-editor"
                className="btn h-12 border border-white/20 bg-white/10 px-5 text-sm text-white hover:bg-white/15"
              >
                <FilePenLine className="h-4 w-4" aria-hidden="true" />
                Open document editor
              </Link>
              <Link
                to="/certificates"
                className="btn h-12 border border-white/20 bg-white/10 px-5 text-sm text-white hover:bg-white/15"
              >
                Open certificate studio
              </Link>
            </div>
            <p className="mt-4 max-w-2xl text-xs leading-relaxed text-sky-200/80">
              Text documents (Word, Excel, PowerPoint, Markdown, HTML, CSV &amp; more) open in the{' '}
              <Link to="/document-editor" className="font-bold text-white underline underline-offset-2">
                Document Editor
              </Link>{' '}
              for word-processor style formatting; photos, PDFs and certificates open on the visual
              editor canvas.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {
                icon: Brush,
                title: 'Brush, crop, text & shapes',
                text: 'Pan, select, crop, brush, eraser, marker, clone, blur, eyedropper, fill, gradient, line, arrow and shapes.',
              },
              {
                icon: EyeOff,
                title: 'Whiteout, redact & sign documents',
                text: 'Clean scans, hide sensitive details, highlight lines and place a signature on any document or PDF page.',
              },
              {
                icon: PenTool,
                title: 'Add logos & stamps to certificates',
                text: 'Capture your certificate design, then decorate it with logos, signatures, stamps and notes.',
              },
              {
                icon: FileDown,
                title: 'Export PNG, JPG or PDF',
                text: 'Download, save as a new document or photo, or print from the browser or your PC printer.',
              },
            ].map((feature) => {
              const FeatureIcon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-sm transition duration-300 hover:-translate-y-0.5 hover:border-sky-400/30 hover:bg-white/[0.09]"
                >
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-400/15 text-sky-300 ring-1 ring-sky-300/20">
                    <FeatureIcon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <h3 className="mt-3 text-sm font-extrabold text-white">{feature.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{feature.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* QR code */}
      <section id="qr" className="relative scroll-mt-24 overflow-hidden bg-slate-900 py-14 text-white sm:py-16 lg:py-20">
        <div
          className="pointer-events-none absolute -left-24 top-0 h-80 w-80 rounded-full bg-blue-600/35 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-28 right-0 h-80 w-80 rounded-full bg-sky-500/25 blur-3xl"
          aria-hidden="true"
        />
        <div className="bg-dots-soft pointer-events-none absolute right-1/4 top-4 h-32 w-32 opacity-20" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14 lg:px-8">
          <div>
            <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-sky-300">
              <QrCode className="h-4 w-4" aria-hidden="true" />
              Scan &amp; share
            </p>
            <h2 className="text-balance mt-3 text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">
              Scan the QR code to open this website on your phone.
            </h2>
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-slate-300">
              This QR code is generated right here in your browser and points to My Smart Print.
              Scan it with a phone camera to bring your print desk up on another device — or use the{' '}
              <QrCode className="inline h-4 w-4 -translate-y-0.5 text-sky-300" aria-hidden="true" />{' '}
              QR button in the header to share whichever page you are on.
            </p>

            <ul className="mt-6 space-y-2.5 text-sm text-slate-200">
              {[
                'QR code generated locally on your device — no external QR service',
                'Copy the page link or download the QR code as a PNG image',
                'The header QR button works on every page: documents, photos, certificates & orders',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>

            {isLocalhost && lanUrl && (
              <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-emerald-300/30 bg-emerald-400/10 p-3.5 text-xs leading-relaxed text-emerald-100">
                <Wifi className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                <p>
                  You are viewing this on <strong className="font-bold">localhost</strong>, so the QR
                  code below uses this computer's Wi-Fi address for phones:{' '}
                  <span className="break-all font-bold text-white">{lanUrl}</span>. Keep this computer
                  awake and on the same Wi-Fi as the phone while printing.
                </p>
              </div>
            )}
            {isLocalhost && !lanUrl && (
              <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-amber-300/30 bg-amber-400/10 p-3.5 text-xs leading-relaxed text-amber-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <p>
                  You are viewing this on <strong className="font-bold">localhost</strong>, which only
                  opens on this computer. Keep the site running on the computer with{' '}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white">
                    npm run dev
                  </code>{' '}
                  and connect the phone to the same Wi-Fi — then this QR code will switch to the
                  computer's Network address automatically.
                </p>
              </div>
            )}

            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                className="btn h-12 bg-white px-6 text-[15px] text-slate-900 shadow-lg shadow-black/20 hover:bg-blue-50 active:scale-[0.98]"
                onClick={() => setQrOpen(true)}
              >
                <ScanLine className="h-4 w-4" aria-hidden="true" />
                Show QR &amp; copy link
              </button>
              <Link
                to="/photos"
                className="btn h-12 border border-white/20 bg-white/5 px-6 text-[15px] text-white hover:border-white/30 hover:bg-white/10"
              >
                <ImageIcon className="h-4 w-4" aria-hidden="true" />
                Try passport photos
              </Link>
            </div>
          </div>

          <div className="flex justify-center">
            <div className="relative rounded-[2rem] border border-white/20 bg-white p-5 shadow-[0_36px_90px_-36px_rgba(0,0,0,0.85)]">
              <span className="pointer-events-none absolute left-2.5 top-2.5 h-5 w-5 rounded-tl-xl border-l-2 border-t-2 border-blue-500" aria-hidden="true" />
              <span className="pointer-events-none absolute right-2.5 top-2.5 h-5 w-5 rounded-tr-xl border-r-2 border-t-2 border-blue-500" aria-hidden="true" />
              <span className="pointer-events-none absolute bottom-2.5 left-2.5 h-5 w-5 rounded-bl-xl border-b-2 border-l-2 border-blue-500" aria-hidden="true" />
              <span className="pointer-events-none absolute bottom-2.5 right-2.5 h-5 w-5 rounded-br-xl border-b-2 border-r-2 border-blue-500" aria-hidden="true" />
              <QrCodeImage
                value={qrTargetUrl}
                size={224}
                pixelWidth={720}
                className="relative block h-[224px] w-[224px] rounded-xl"
              />
              <p className="mt-4 text-center text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-600">
                Scan to open My Smart Print
              </p>
              <p className="mx-auto mt-1 max-w-[224px] break-all text-center text-[10px] font-medium leading-relaxed text-slate-400">
                {qrTargetUrl}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-y border-slate-200/70 bg-white py-14 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-600">
              How it works
            </p>
            <h2 className="text-balance mt-2 text-3xl font-extrabold tracking-[-0.03em] text-slate-900 sm:text-4xl">
              Three simple steps. No paperwork.
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-slate-500">
              No accounts, no checkout counters, no clutter. Just the tools you need to plan and
              track your own printing.
            </p>
          </div>

          <div className="relative mt-10 grid gap-5 md:grid-cols-3">
            <div
              className="absolute left-[16%] right-[16%] top-12 hidden border-t-2 border-dashed border-blue-100 md:block"
              aria-hidden="true"
            />
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.number}
                  className="group animate-slide-up relative rounded-2xl border border-slate-200/80 bg-slate-50/60 p-6 transition-all duration-300 hover:-translate-y-1 hover:border-blue-200 hover:bg-white hover:shadow-[0_24px_50px_-28px_rgba(37,99,235,0.4)]"
                  style={{ animationDelay: `${index * 90}ms` }}
                >
                  <span
                    className="pointer-events-none absolute right-5 top-4 text-4xl font-extrabold tracking-tighter text-slate-200/90 transition-colors group-hover:text-blue-100"
                    aria-hidden="true"
                  >
                    {step.number}
                  </span>
                  <span
                    className={`relative grid h-12 w-12 place-items-center rounded-2xl ${step.tint} ring-4 ring-white`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 text-lg font-extrabold tracking-tight text-slate-900">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-500">{step.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section className="bg-slate-50 py-14 sm:py-16 lg:py-20">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[0.82fr_1.18fr] lg:items-start lg:gap-14 lg:px-8">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-600">
              Transparent pricing
            </p>
            <h2 className="text-balance mt-2 text-3xl font-extrabold tracking-[-0.03em] text-slate-900 sm:text-4xl">
              Simple rates, set by you.
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-slate-500">
              Every job is priced per printed side. Choose duplex to use fewer sheets, and edit any
              rate whenever you like from the private admin dashboard.
            </p>

            <div className="mt-7 flex items-start gap-3.5 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blue-600 text-white shadow-[0_10px_20px_-10px_rgba(37,99,235,0.9)]">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  Double-sided saves {Number(pricing.duplexDiscount)}%
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                  A duplex discount is applied automatically to double-sided orders — and you use
                  fewer sheets of paper.
                </p>
              </div>
            </div>

            <Link
              to="/admin"
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-blue-600 transition hover:gap-2.5 hover:text-blue-700"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Edit prices in the admin dashboard
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {RATE_CARDS.map((card, index) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.key}
                  className="card animate-slide-up group relative overflow-hidden p-5 transition-all duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-[0_24px_50px_-28px_rgba(37,99,235,0.4)]"
                  style={{ animationDelay: `${index * 70}ms` }}
                >
                  <div
                    className={`absolute right-0 top-0 h-24 w-24 translate-x-8 -translate-y-8 rounded-full ${
                      card.key.includes('color') ? 'bg-blue-100/70' : 'bg-slate-100'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="relative flex items-start justify-between gap-3">
                    <span className={`grid h-10 w-10 place-items-center rounded-xl ${card.accent}`}>
                      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    </span>
                    <span className="rounded-lg bg-slate-900 px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
                      {card.size}
                    </span>
                  </div>
                  <p className="relative mt-5 text-sm font-bold text-slate-500">{card.mode}</p>
                  <p className="relative mt-1 flex items-baseline gap-1.5">
                    <span className="text-[32px] font-extrabold tracking-tight text-slate-900">
                      {formatMoney(pricing[card.key], currency)}
                    </span>
                    <span className="text-xs font-semibold text-slate-400">/ printed side</span>
                  </p>
                  <p className="relative mt-2 text-xs leading-relaxed text-slate-400">
                    {card.size === 'A4' ? '210 × 297 mm' : '297 × 420 mm'} ·{' '}
                    {card.mode === 'Colour' ? 'Full colour' : 'Mono print'}
                  </p>
                </div>
              );
            })}

            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600 shadow-sm sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
              <p>
                <strong className="font-bold text-slate-900">
                  Passport sheet from {formatMoney(pricing.photo?.passportSheet ?? 0, currency)}
                </strong>{' '}
                (8 copies on 4R) · stamp sheet from{' '}
                {formatMoney(pricing.photo?.stampSheet ?? 0, currency)} (20 copies on 4R).
                Certificates use these A4/A3 rates per page.
              </p>
              <div className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 font-bold text-blue-600">
                <Link to="/photos" className="transition hover:text-blue-700">
                  Photo studio
                </Link>
                <Link to="/photos/mix" className="transition hover:text-blue-700">
                  Group sheet (2–3 people)
                </Link>
                <Link to="/certificates" className="transition hover:text-blue-700">
                  Certificate studio
                </Link>
                <Link to="/editor" className="transition hover:text-blue-700">
                  Visual editor
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Admin callout */}
      <section className="bg-slate-50 pb-16 sm:pb-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-[2rem] bg-slate-900 px-6 py-8 text-white shadow-[0_36px_80px_-40px_rgba(15,23,42,0.8)] sm:px-8 sm:py-10 lg:px-10">
            <div
              className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-blue-600/40 blur-3xl"
              aria-hidden="true"
            />
            <div
              className="bg-dots-soft pointer-events-none absolute bottom-0 right-1/3 h-32 w-32 opacity-20"
              aria-hidden="true"
            />
            <div className="relative grid items-center gap-7 lg:grid-cols-[1fr_auto]">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/10 text-sky-300 ring-1 ring-white/15">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-sky-300">
                    Private admin dashboard
                  </p>
                  <h2 className="text-balance mt-1.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
                    One quiet corner to run your print desk.
                  </h2>
                  <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-slate-300">
                    View every uploaded file, manage pending and completed orders, track your total
                    printing spend, edit prices and download an encrypted backup — all behind your
                    own PIN.
                  </p>
                </div>
              </div>
              <Link
                to="/admin"
                className="btn h-12 shrink-0 bg-white px-6 text-[15px] text-slate-900 shadow-lg shadow-black/20 hover:bg-blue-50 active:scale-[0.98]"
              >
                Open admin dashboard
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {qrOpen && <QrShareModal onClose={() => setQrOpen(false)} initialUrl={qrTargetUrl} />}
    </>
  );
}
