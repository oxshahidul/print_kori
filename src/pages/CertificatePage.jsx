import { useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toBlob } from 'html-to-image';
import {
  AlertCircle,
  Award,
  Brush,
  Check,
  Contrast,
  Loader2,
  Minus,
  Palette,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import CertificateArtwork from '../components/CertificateArtwork';
import { useApp } from '../context/AppContext';
import { usePrint } from '../context/PrintContext';
import { useToast } from '../context/ToastContext';
import {
  CERTIFICATE_THEME_LIST,
  createDefaultCertificate,
  getCertificatePageSpec,
} from '../lib/certificates';
import { stageEditorSource } from '../lib/editorSession';
import { formatMoney } from '../lib/format';
import {
  CERTIFICATE_PAPER_KEYS,
  PAPER_SIZES,
  calculatePrintCost,
  getOrderCategory,
  rateLabel,
} from '../lib/print';
import { buildCertificatePrintJob } from '../lib/printJobs';
import { prefersPrintSheet, printSheetPath } from '../lib/phonePrint';

const REQUIRED_FIELDS = {
  organization: 'cert-organization',
  title: 'cert-title',
  recipient: 'cert-recipient',
};

function clampCopies(value) {
  const parsed = parseInt(value, 10);
  return Math.min(999, Math.max(1, Number.isFinite(parsed) ? parsed : 1));
}

function ThemeOption({ theme, active, onSelect }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(theme.id)}
      aria-pressed={active}
      className={`relative flex cursor-pointer items-center gap-3 rounded-2xl border p-3 text-left transition-all ${
        active
          ? 'border-blue-600 bg-blue-50/70 shadow-[0_12px_26px_-18px_rgba(37,99,235,0.9)] ring-2 ring-blue-600/10'
          : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50/30'
      }`}
    >
      <span
        className="relative grid h-11 w-11 shrink-0 place-items-center rounded-xl ring-1 ring-black/5"
        style={{
          background: `linear-gradient(135deg, ${theme.bg} 0 46%, ${theme.seal} 46% 73%, ${theme.accent} 73%)`,
          border: `2px solid ${theme.border}`,
        }}
        aria-hidden="true"
      >
        <span
          className="h-2.5 w-2.5 rounded-full ring-2"
          style={{ backgroundColor: theme.gold || theme.sealInk, borderColor: theme.bg }}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-extrabold text-slate-900">{theme.name}</span>
        <span className="mt-0.5 block truncate text-[10px] font-medium text-slate-400">
          {theme.style === 'modern'
            ? 'Sans-serif · minimal'
            : theme.style === 'ornate'
              ? 'Ornate serif · double border'
              : 'Classic serif · gold corners'}
        </span>
      </span>
      {active && (
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-blue-600 text-white">
          <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
        </span>
      )}
    </button>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  error,
  textarea = false,
  rows = 3,
  hint,
  required = false,
}) {
  const commonClass = `input ${
    textarea ? 'min-h-[92px] resize-y py-2.5 leading-relaxed' : 'h-11'
  } ${error ? '!border-rose-300 focus:!border-rose-400 focus:!ring-rose-500/10' : ''}`;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="label mb-0">
          {label}
          {required && (
            <span className="ml-0.5 text-rose-500" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {hint && <span className="text-[10px] font-medium text-slate-400">{hint}</span>}
      </div>
      {textarea ? (
        <textarea
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          rows={rows}
          className={commonClass}
          aria-invalid={Boolean(error)}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          className={commonClass}
          aria-invalid={Boolean(error)}
        />
      )}
      {error && (
        <p role="alert" className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-rose-600">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}

export default function CertificatePage() {
  const { orders, pricing, addOrder } = useApp();
  const { printJob } = usePrint();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('order');

  const [sourceOrder] = useState(() => {
    if (!orderId) return null;
    const found = orders.find(
      (order) => order.id === orderId && getOrderCategory(order) === 'certificate',
    );
    return found || null;
  });

  const [cert, setCert] = useState(() => {
    const saved = sourceOrder?.certificate;
    if (!saved) return createDefaultCertificate();
    const merged = { ...createDefaultCertificate(), ...saved };
    // Ensure the selected theme actually exists.
    if (!CERTIFICATE_THEME_LIST.some((theme) => theme.id === merged.theme)) merged.theme = 'royal';
    return merged;
  });

  const [paperSize, setPaperSize] = useState(() =>
    PAPER_SIZES[sourceOrder?.options?.paperSize] ? sourceOrder.options.paperSize : 'A4',
  );
  const [orientation, setOrientation] = useState(() =>
    sourceOrder?.options?.orientation === 'portrait' ? 'portrait' : 'landscape',
  );
  const [colorMode, setColorMode] = useState(() =>
    sourceOrder?.options?.colorMode === 'bw' ? 'bw' : 'color',
  );
  const [copiesInput, setCopiesInput] = useState(() =>
    String(clampCopies(sourceOrder?.options?.copies || 1)),
  );
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(null); // 'print' | 'save' | 'edit'
  const artworkRef = useRef(null);

  const spec = useMemo(
    () => getCertificatePageSpec(paperSize, orientation),
    [paperSize, orientation],
  );
  const copies = clampCopies(copiesInput);
  const currency = pricing.currency || '৳';

  const cost = useMemo(
    () =>
      calculatePrintCost(pricing, {
        colorMode,
        paperSize,
        doubleSided: false,
        copies,
        pageCount: 1,
      }),
    [pricing, colorMode, paperSize, copies],
  );

  const selectedTheme = CERTIFICATE_THEME_LIST.find((theme) => theme.id === cert.theme) || CERTIFICATE_THEME_LIST[0];

  const updateField = (key, value) => {
    setCert((current) => ({ ...current, [key]: value }));
    if (errors[key]) {
      setErrors((current) => ({ ...current, [key]: '' }));
    }
  };

  const validate = () => {
    const next = {};
    if (!cert.organization.trim()) next.organization = 'Enter your organisation or academy name.';
    if (!cert.title.trim()) next.title = 'Enter a certificate title.';
    if (!cert.recipient.trim()) next.recipient = 'Enter the recipient’s name.';
    setErrors(next);
    const firstKey = Object.keys(REQUIRED_FIELDS).find((key) => next[key]);
    if (firstKey) {
      toast.error('Fill in the highlighted certificate fields first.');
      window.requestAnimationFrame(() => {
        document.getElementById(REQUIRED_FIELDS[firstKey])?.focus();
      });
      return false;
    }
    return true;
  };

  const buildCertificateSnapshot = () => ({
    theme: cert.theme,
    organization: cert.organization.trim(),
    title: cert.title.trim(),
    subtitle: cert.subtitle.trim(),
    recipient: cert.recipient.trim(),
    description: cert.description.trim(),
    date: cert.date.trim(),
    signatory: cert.signatory.trim(),
    signatoryTitle: cert.signatoryTitle.trim(),
    certificateNo: cert.certificateNo.trim(),
  });

  const buildCertificatePayload = () => {
    const certificate = buildCertificateSnapshot();
    return {
      category: 'certificate',
      certificate,
      documentId: null,
      documentName: `${certificate.title} · ${certificate.recipient}`,
      documentKind: 'certificate',
      documentMime: 'text/html',
      documentSize: 0,
      documentPages: 1,
      options: {
        paperSize: spec.paperSize,
        orientation: spec.orientation,
        colorMode,
        copies,
        doubleSided: false,
      },
      pricing: {
        currency,
        rate: cost.rate,
        pagesPerCopy: 1,
        copies: cost.copies,
        printedSides: cost.copies,
        sheets: cost.copies,
        subtotal: cost.subtotal,
        discountPct: 0,
        discount: 0,
        total: cost.total,
      },
    };
  };

  const handleEditInEditor = async () => {
    if (busy) return;
    const node = artworkRef.current;
    if (!node) {
      toast.error('Certificate preview is not ready yet.');
      return;
    }
    setBusy('edit');
    try {
      const rect = node.getBoundingClientRect();
      const pixelRatio = Math.min(4, Math.max(2, 2400 / Math.max(1, rect.width)));
      const blob = await toBlob(node, {
        pixelRatio,
        backgroundColor: '#ffffff',
        cacheBust: true,
      });
      if (!blob) throw new Error('Could not capture the certificate preview.');
      const safeTitle =
        cert.title
          .trim()
          .replace(/[\\/:*?"<>|]+/g, '-')
          .replace(/\s+/g, '-')
          .toLowerCase()
          .slice(0, 48) || 'certificate';
      await stageEditorSource({
        blob,
        name: `${safeTitle}.png`,
        kind: 'certificate',
        source: 'certificate',
        returnTo: '/certificates',
      });
      navigate('/editor');
    } catch (error) {
      toast.error(error?.message || 'Could not open this certificate in the visual editor.');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveOrder = async () => {
    if (busy) return;
    if (!validate()) return;
    setBusy('save');
    try {
      const order = await addOrder(buildCertificatePayload());
      toast.success(
        `Certificate order ${order.orderNumber} saved · ${formatMoney(
          order.pricing.total,
          order.pricing.currency,
        )}`,
      );
      navigate('/orders');
    } catch (error) {
      toast.error(error?.message || 'Could not save this certificate order.');
    } finally {
      setBusy(null);
    }
  };

  const handlePrintNow = async () => {
    if (busy) return;
    if (!validate()) return;
    setBusy('print');
    let savedOrder = null;
    try {
      const certificate = buildCertificateSnapshot();
      const job = buildCertificatePrintJob({
        certificate,
        paperSize: spec.paperSize,
        orientation: spec.orientation,
        colorMode,
        copies,
      });
      savedOrder = await addOrder(buildCertificatePayload());
      if (prefersPrintSheet()) {
        toast.success(
          `Certificate order ${savedOrder.orderNumber} saved · ${formatMoney(
            savedOrder.pricing.total,
            savedOrder.pricing.currency,
          )}. Print sheet opened — tap Print, or choose a computer printer by name.`,
          'success',
          { duration: 6500 },
        );
        navigate(printSheetPath(savedOrder.id));
        return;
      }
      await printJob(job.element, { pageCss: job.pageCss });
      toast.success(
        `Certificate order ${savedOrder.orderNumber} saved · ${formatMoney(
          savedOrder.pricing.total,
          savedOrder.pricing.currency,
        )}. Print dialog opened for ${copies} ${spec.paperSize} ${
          spec.orientation === 'portrait' ? 'portrait' : 'landscape'
        } certificate${copies === 1 ? '' : 's'}.`,
        'success',
        { duration: 6500 },
      );
      navigate('/orders');
    } catch (error) {
      if (savedOrder) {
        toast.error(
          `Order ${savedOrder.orderNumber} was saved, but the print dialog could not be opened. Find it in Orders and press Print now.`,
        );
        navigate('/orders');
      } else {
        toast.error(error?.message || 'Could not prepare this certificate for printing.');
      }
    } finally {
      setBusy((current) => (current === 'print' ? null : current));
    }
  };

  const resetCertificate = () => {
    setCert(createDefaultCertificate());
    setErrors({});
  };

  return (
    <div className="bg-slate-50">
      <section className="border-b border-slate-200/70 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-600">
                Certificate studio
              </p>
              <h1 className="mt-1.5 text-3xl font-extrabold tracking-[-0.03em] text-slate-900 sm:text-4xl">
                Certificates &amp; awards
              </h1>
              <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-500">
                Design a polished certificate right here — pick a theme, add the recipient and
                signatory, watch it update live, then print directly on A4 or A3 in colour or black
                &amp; white.
              </p>
              {sourceOrder && (
                <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800 ring-1 ring-inset ring-amber-600/15">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Prefilled from order {sourceOrder.orderNumber}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                {CERTIFICATE_THEME_LIST.length} press themes
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                <Award className="h-3.5 w-3.5 text-violet-500" aria-hidden="true" />
                A4 · A3 · Landscape · Portrait
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] xl:items-start">
          <div className="space-y-5">
            {/* Theme */}
            <section className="card p-5 sm:p-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600">
                Step 1 · Theme
              </p>
              <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">
                Pick a certificate style
              </h2>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {CERTIFICATE_THEME_LIST.map((theme) => (
                  <ThemeOption
                    key={theme.id}
                    theme={theme}
                    active={cert.theme === theme.id}
                    onSelect={(id) => updateField('theme', id)}
                  />
                ))}
              </div>
            </section>

            {/* Text content */}
            <section className="card p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-600">
                    Step 2 · Certificate text
                  </p>
                  <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">
                    Write your certificate
                  </h2>
                </div>
                <button
                  type="button"
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-slate-500 transition hover:bg-slate-100 hover:text-blue-700"
                  onClick={resetCertificate}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset sample
                </button>
              </div>

              <div className="mt-5 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    id="cert-organization"
                    label="Organisation / academy"
                    value={cert.organization}
                    onChange={(value) => updateField('organization', value)}
                    placeholder="e.g. My Smart Print Academy"
                    maxLength={64}
                    error={errors.organization}
                    required
                  />
                  <Field
                    id="cert-title"
                    label="Certificate title"
                    value={cert.title}
                    onChange={(value) => updateField('title', value)}
                    placeholder="e.g. Certificate of Achievement"
                    maxLength={64}
                    error={errors.title}
                    required
                  />
                </div>

                <Field
                  id="cert-subtitle"
                  label="Presented line"
                  value={cert.subtitle}
                  onChange={(value) => updateField('subtitle', value)}
                  placeholder="This certificate is proudly presented to"
                  maxLength={90}
                  hint="Small line above the name"
                />

                <Field
                  id="cert-recipient"
                  label="Recipient name"
                  value={cert.recipient}
                  onChange={(value) => updateField('recipient', value)}
                  placeholder="e.g. Ayesha Rahman"
                  maxLength={64}
                  error={errors.recipient}
                  required
                />

                <Field
                  id="cert-description"
                  label="Award description"
                  value={cert.description}
                  onChange={(value) => updateField('description', value)}
                  placeholder="e.g. for successfully completing the Advanced Digital Skills Program"
                  maxLength={240}
                  textarea
                  rows={3}
                  hint="Shown under the recipient name"
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    id="cert-date"
                    label="Date"
                    value={cert.date}
                    onChange={(value) => updateField('date', value)}
                    placeholder="e.g. 20 December 2026"
                    maxLength={40}
                  />
                  <Field
                    id="cert-number"
                    label="Certificate number"
                    value={cert.certificateNo}
                    onChange={(value) => updateField('certificateNo', value)}
                    placeholder="e.g. MSP-CERT-2026-0001"
                    maxLength={40}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    id="cert-signatory"
                    label="Signatory name"
                    value={cert.signatory}
                    onChange={(value) => updateField('signatory', value)}
                    placeholder="e.g. Md. Tanvir Ahmed"
                    maxLength={64}
                  />
                  <Field
                    id="cert-signatory-title"
                    label="Signatory title"
                    value={cert.signatoryTitle}
                    onChange={(value) => updateField('signatoryTitle', value)}
                    placeholder="e.g. Course Instructor"
                    maxLength={48}
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Live preview + settings */}
          <aside className="card overflow-hidden xl:sticky xl:top-24">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                  Live certificate preview
                </p>
                <h2 className="mt-0.5 text-base font-extrabold tracking-tight text-slate-900">
                  {cert.title.trim() || 'Certificate preview'}
                </h2>
              </div>
              <span className="chip bg-violet-50 text-violet-700">
                {spec.paperSize} · {orientation === 'portrait' ? 'Portrait' : 'Landscape'}
              </span>
            </div>

            <div className="bg-gradient-to-b from-slate-100 to-slate-50 p-4 sm:p-7">
              <div
                className={`mx-auto w-full ${
                  orientation === 'portrait' ? 'max-w-[385px]' : 'max-w-[570px]'
                }`}
              >
                <div className="rounded-[18px] border border-slate-200/80 bg-white p-2 shadow-[0_28px_60px_-32px_rgba(15,23,42,0.55)]">
                  <div
                    ref={artworkRef}
                    style={{
                      aspectRatio: spec.aspectRatio,
                      position: 'relative',
                      overflow: 'hidden',
                      containerType: 'inline-size',
                      backgroundColor: '#ffffff',
                    }}
                  >
                    <CertificateArtwork
                      certificate={cert}
                      orientation={orientation}
                      unit={spec.previewUnit}
                      colorMode={colorMode}
                    />
                  </div>
                </div>
                <p className="mt-3 text-center text-[11px] font-medium leading-relaxed text-slate-500">
                  {spec.widthMm} × {spec.heightMm} mm ({spec.paperSize} ·{' '}
                  {orientation === 'portrait' ? 'portrait' : 'landscape'}) · {selectedTheme.name}
                </p>
              </div>
            </div>

            <div className="p-5 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="label">Paper size</p>
                  <div className="grid grid-cols-2 gap-2">
                    {CERTIFICATE_PAPER_KEYS.map((key) => {
                      const info = PAPER_SIZES[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={paperSize === key}
                          onClick={() => setPaperSize(key)}
                          className={`cursor-pointer rounded-xl border px-3 py-2.5 text-left transition ${
                            paperSize === key
                              ? 'border-blue-600 bg-blue-50 text-blue-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                          }`}
                        >
                          <span className="block text-xs font-extrabold">{info.label}</span>
                          <span className="mt-0.5 block text-[10px] font-medium text-slate-400">
                            {info.dimensions}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="label">Orientation</p>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { key: 'landscape', label: 'Landscape', hint: 'Wide' },
                      { key: 'portrait', label: 'Portrait', hint: 'Tall' },
                    ].map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        aria-pressed={orientation === item.key}
                        onClick={() => setOrientation(item.key)}
                        className={`cursor-pointer rounded-xl border px-3 py-2.5 text-left transition ${
                          orientation === item.key
                            ? 'border-blue-600 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                        }`}
                      >
                        <span className="block text-xs font-extrabold">{item.label}</span>
                        <span className="mt-0.5 block text-[10px] font-medium text-slate-400">
                          {item.hint}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="label">Colour mode</p>
                  <div className="grid grid-cols-2 gap-2">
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
                      B&amp;W
                    </button>
                  </div>
                </div>

                <div>
                  <p className="label">Copies</p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
                      <button
                        type="button"
                        className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-slate-600 transition hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-35"
                        onClick={() => setCopiesInput(String(clampCopies(copies - 1)))}
                        disabled={copies <= 1}
                        aria-label="Decrease copies"
                      >
                        <Minus className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={copiesInput}
                        onChange={(event) =>
                          setCopiesInput(event.target.value.replace(/\D/g, '').slice(0, 3))
                        }
                        onBlur={() => setCopiesInput(String(copies))}
                        className="h-9 w-12 border-0 bg-transparent text-center text-sm font-extrabold text-slate-900 outline-none"
                        aria-label="Number of certificate copies"
                      />
                      <button
                        type="button"
                        className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-slate-600 transition hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-35"
                        onClick={() => setCopiesInput(String(clampCopies(copies + 1)))}
                        disabled={copies >= 999}
                        aria-label="Increase copies"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <span className="text-xs font-medium text-slate-500">
                      certificate{copies === 1 ? '' : 's'} · single-sided
                    </span>
                  </div>
                </div>
              </div>

              <dl className="mt-4 space-y-2 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50/90 to-sky-50/70 p-4 text-[13px]">
                <div className="flex items-start justify-between gap-3 text-slate-600">
                  <dt>
                    {formatMoney(cost.rate, currency)} × {copies} certificate
                    {copies === 1 ? '' : 's'} ({rateLabel(spec.paperSize, colorMode)})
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
                      1 page per certificate · standard {spec.paperSize} rate
                    </span>
                  </dt>
                  <dd className="text-2xl font-extrabold tracking-tight text-blue-700 sm:text-[28px]">
                    {formatMoney(cost.total, currency)}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  className="btn btn-primary h-12 text-[15px]"
                  onClick={handlePrintNow}
                  disabled={Boolean(busy)}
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
                  disabled={Boolean(busy)}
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

              <button
                type="button"
                className="btn btn-secondary mt-2.5 h-11 w-full border-blue-200 bg-blue-50 text-sm text-blue-700 hover:border-blue-300 hover:bg-blue-100"
                onClick={handleEditInEditor}
                disabled={Boolean(busy)}
              >
                {busy === 'edit' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Preparing…
                  </>
                ) : (
                  <>
                    <Brush className="h-4 w-4" aria-hidden="true" />
                    Edit in visual editor
                  </>
                )}
              </button>

              <p className="mt-3 flex items-start justify-center gap-1.5 text-center text-[11px] leading-relaxed text-slate-400">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Print now saves this design and opens the print sheet, where you can print on a
                computer printer by name or open the browser dialog. In the dialog choose{' '}
                {spec.paperSize} paper, 100% scale and no margins; keep “Background graphics” on.
              </p>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
