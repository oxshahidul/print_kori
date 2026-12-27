import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Camera,
  Contrast,
  Loader2,
  Palette,
  RotateCcw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { formatMoney } from '../lib/format';
import { DEFAULT_PHOTO_PRICING, PAPER_SIZES, calculatePrintCost } from '../lib/print';

const RATE_FIELDS = [
  {
    key: 'a4bw',
    label: 'A4 · Black & White',
    icon: Contrast,
    accent: 'bg-slate-100 text-slate-600',
  },
  {
    key: 'a4color',
    label: 'A4 · Colour',
    icon: Palette,
    accent: 'bg-blue-50 text-blue-600',
  },
  {
    key: 'a3bw',
    label: 'A3 · Black & White',
    icon: Contrast,
    accent: 'bg-slate-100 text-slate-600',
  },
  {
    key: 'a3color',
    label: 'A3 · Colour',
    icon: Palette,
    accent: 'bg-blue-50 text-blue-600',
  },
];

const PHOTO_RATE_FIELDS = [
  { key: 'passportSheet', label: 'Passport sheet', hint: '35 × 45 mm · 8 copies on 4R' },
  { key: 'stampSheet', label: 'Stamp sheet', hint: '20 × 25 mm · 20 copies on 4R' },
  { key: 'r4', label: '4R photo print', hint: '4 × 6 in · 102 × 152 mm' },
  { key: 'r5', label: '5R photo print', hint: '5 × 7 in · 127 × 178 mm' },
  { key: 'r6', label: '6R photo print', hint: '6 × 8 in · 152 × 203 mm' },
  { key: 'r8', label: '8R photo print', hint: '8 × 10 in · 203 × 254 mm' },
  { key: 'a4', label: 'A4 photo print', hint: '210 × 297 mm' },
  { key: 'a3', label: 'A3 photo print', hint: '297 × 420 mm' },
];

function toForm(source) {
  const photoSource = source?.photo || {};
  return {
    currency: source?.currency || '৳',
    a4bw: String(source?.a4bw ?? ''),
    a4color: String(source?.a4color ?? ''),
    a3bw: String(source?.a3bw ?? ''),
    a3color: String(source?.a3color ?? ''),
    duplexDiscount: String(source?.duplexDiscount ?? ''),
    photo: Object.fromEntries(
      PHOTO_RATE_FIELDS.map(({ key }) => [
        key,
        String(photoSource[key] ?? DEFAULT_PHOTO_PRICING[key] ?? ''),
      ]),
    ),
  };
}

function validatePrice(raw, label, errors, errorKey) {
  const text = String(raw ?? '').trim();
  const value = Number(text);
  if (text === '' || !Number.isFinite(value)) {
    errors[errorKey] = `Enter a rate for ${label}.`;
    return null;
  }
  if (value < 0) {
    errors[errorKey] = 'Rate cannot be negative.';
    return null;
  }
  if (value > 100000) {
    errors[errorKey] = 'That rate looks too high.';
    return null;
  }
  return Math.round(value * 100) / 100;
}

function validateForm(form) {
  const errors = {};
  const parsed = { photo: {} };

  const currency = String(form.currency ?? '').trim();
  if (!currency) errors.currency = 'Enter a currency symbol.';
  else if (currency.length > 4) errors.currency = 'Use 4 characters or fewer.';
  else parsed.currency = currency;

  RATE_FIELDS.forEach(({ key, label }) => {
    const value = validatePrice(form[key], label, errors, key);
    if (value !== null) parsed[key] = value;
  });

  PHOTO_RATE_FIELDS.forEach(({ key, label }) => {
    const value = validatePrice(form.photo?.[key], label, errors, `photo.${key}`);
    if (value !== null) parsed.photo[key] = value;
  });

  const discountRaw = String(form.duplexDiscount ?? '').trim();
  const discount = Number(discountRaw);
  if (discountRaw === '' || !Number.isFinite(discount)) {
    errors.duplexDiscount = 'Enter a discount from 0 to 100.';
  } else if (discount < 0 || discount > 100) {
    errors.duplexDiscount = 'Discount must be between 0 and 100.';
  } else {
    parsed.duplexDiscount = Math.round(discount * 100) / 100;
  }

  return { errors, parsed };
}

export default function AdminPricing() {
  const { pricing, updatePricing } = useApp();
  const toast = useToast();
  const [form, setForm] = useState(() => toForm(pricing));
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(toForm(pricing));
    setSubmitted(false);
  }, [pricing]);

  const validation = validateForm(form);
  const visibleErrors = submitted ? validation.errors : {};
  const hasErrors = Object.keys(validation.errors).length > 0;
  const previewPricing = hasErrors ? pricing : validation.parsed;
  const previewCurrency = previewPricing.currency || '৳';

  const savedForm = toForm(pricing);
  const dirty =
    ['currency', 'a4bw', 'a4color', 'a3bw', 'a3color', 'duplexDiscount'].some(
      (key) => String(form[key] ?? '').trim() !== String(savedForm[key] ?? '').trim(),
    ) ||
    PHOTO_RATE_FIELDS.some(
      ({ key }) =>
        String(form.photo?.[key] ?? '').trim() !== String(savedForm.photo?.[key] ?? '').trim(),
    );

  const sample = calculatePrintCost(previewPricing, {
    colorMode: 'color',
    paperSize: 'A4',
    doubleSided: true,
    copies: 2,
    pageCount: 10,
  });

  const setField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const setPhotoField = (key, value) => {
    setForm((current) => ({ ...current, photo: { ...current.photo, [key]: value } }));
  };

  const handleReset = () => {
    setForm(toForm(pricing));
    setSubmitted(false);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSubmitted(true);
    if (hasErrors) {
      toast.error('Please fix the highlighted price fields before saving.');
      return;
    }
    setSaving(true);
    try {
      await updatePricing(validation.parsed);
      toast.success('Printing prices updated. New orders will use these rates.');
    } catch (error) {
      toast.error(error?.message || 'Could not save the prices. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-600">
            Price list · Bangladeshi Taka (৳)
          </p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
            Printing prices
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-500">
            Set your cost per printed side, your photo press rates and the duplex saving. New
            orders use these rates straight away — orders already saved keep the prices from when
            they were created.
          </p>
        </div>
        {dirty && (
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 ring-1 ring-inset ring-amber-600/15">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
            Unsaved changes
          </span>
        )}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.65fr] xl:items-start">
        <div className="space-y-5">
          <div className="card p-5 sm:p-6">
            <h3 className="text-sm font-extrabold tracking-tight text-slate-900">
              Document rates per printed side
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              A double-sided sheet with two printed sides counts as two printed sides. These rates
              also price certificate prints.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {RATE_FIELDS.map(({ key, label, icon: Icon, accent }) => {
                const size = key.startsWith('a3') ? 'A3' : 'A4';
                const error = visibleErrors[key];
                return (
                  <label
                    key={key}
                    className={`block cursor-text rounded-2xl border bg-white p-4 transition-all focus-within:ring-4 focus-within:ring-blue-500/10 ${
                      error
                        ? 'border-rose-300 focus-within:border-rose-400'
                        : 'border-slate-200 hover:border-blue-200 focus-within:border-blue-400'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${accent}`}>
                        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold text-slate-800">
                          {label}
                        </span>
                        <span className="block text-[11px] font-medium text-slate-400">
                          {PAPER_SIZES[size].dimensions} · per side
                        </span>
                      </span>
                    </span>

                    <span className="relative mt-3.5 block">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                        {form.currency.trim() || '৳'}
                      </span>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.5"
                        value={form[key]}
                        onChange={(event) => setField(key, event.target.value)}
                        className={`input h-11 pl-9 text-base font-extrabold text-slate-900 ${
                          error ? '!border-rose-300 focus:!border-rose-400 focus:!ring-rose-500/10' : ''
                        }`}
                        aria-label={`${label} rate per printed side`}
                        aria-invalid={Boolean(error)}
                      />
                    </span>
                    {error && (
                      <span className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-rose-600">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {error}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="card p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600">
                <Camera className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-extrabold tracking-tight text-slate-900">
                  Photo press rates
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Passport and stamp sheets are priced per 4R sheet of 8 and 20 copies. All other
                  photo sizes are priced per print. Photo prints are single-sided.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {PHOTO_RATE_FIELDS.map(({ key, label, hint }) => {
                const error = visibleErrors[`photo.${key}`];
                return (
                  <label
                    key={key}
                    className={`block cursor-text rounded-2xl border bg-white p-3.5 transition-all focus-within:ring-4 focus-within:ring-blue-500/10 ${
                      error
                        ? 'border-rose-300 focus-within:border-rose-400'
                        : 'border-slate-200 hover:border-blue-200 focus-within:border-blue-400'
                    }`}
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold text-slate-800">
                          {label}
                        </span>
                        <span className="block truncate text-[11px] font-medium text-slate-400">
                          {hint}
                        </span>
                      </span>
                      <span className="relative w-28 shrink-0">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                          {form.currency.trim() || '৳'}
                        </span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="1"
                          value={form.photo?.[key] ?? ''}
                          onChange={(event) => setPhotoField(key, event.target.value)}
                          className={`input h-10 pl-8 pr-2 text-sm font-extrabold text-slate-900 ${
                            error ? '!border-rose-300 focus:!border-rose-400 focus:!ring-rose-500/10' : ''
                          }`}
                          aria-label={`${label} rate`}
                          aria-invalid={Boolean(error)}
                        />
                      </span>
                    </span>
                    {error && (
                      <span className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-rose-600">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {error}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="card p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600">
                <BookOpen className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-extrabold tracking-tight text-slate-900">
                  Currency &amp; duplex saving
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  The default currency is Bangladeshi Taka (৳). The duplex discount is applied only
                  when Double-sided is selected. Set it to 0 to turn the saving off.
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-start">
              <div className="w-full sm:w-36">
                <label className="label" htmlFor="pricing-currency">
                  Currency symbol
                </label>
                <input
                  id="pricing-currency"
                  type="text"
                  value={form.currency}
                  onChange={(event) => setField('currency', event.target.value.slice(0, 4))}
                  maxLength={4}
                  className={`input h-11 text-center text-base font-extrabold ${
                    visibleErrors.currency ? '!border-rose-300' : ''
                  }`}
                  aria-invalid={Boolean(visibleErrors.currency)}
                />
                {visibleErrors.currency && (
                  <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-rose-600">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {visibleErrors.currency}
                  </p>
                )}
              </div>

              <div className="w-full sm:max-w-xs">
                <label className="label" htmlFor="pricing-duplex">
                  Duplex discount
                </label>
                <div className="relative">
                  <input
                    id="pricing-duplex"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="100"
                    step="1"
                    value={form.duplexDiscount}
                    onChange={(event) => setField('duplexDiscount', event.target.value)}
                    className={`input h-11 pr-9 text-base font-extrabold ${
                      visibleErrors.duplexDiscount
                        ? '!border-rose-300 focus:!border-rose-400 focus:!ring-rose-500/10'
                        : ''
                    }`}
                    aria-invalid={Boolean(visibleErrors.duplexDiscount)}
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                    %
                  </span>
                </div>
                {visibleErrors.duplexDiscount ? (
                  <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-rose-600">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {visibleErrors.duplexDiscount}
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                    0–100%. Example: 5% off every double-sided job.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Live preview */}
        <aside className="card p-5 sm:p-6 xl:sticky xl:top-24">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-extrabold tracking-tight text-slate-900">Live preview</h3>
            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-blue-700">
              Sample job
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            10 A4 colour pages, double-sided, 2 copies.
          </p>

          <div className="mt-4 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50/90 to-sky-50/70 p-4">
            <dl className="space-y-2 text-[13px]">
              <div className="flex items-start justify-between gap-3 text-slate-600">
                <dt>
                  {formatMoney(sample.rate, previewCurrency)} × {sample.printedSides} printed sides
                </dt>
                <dd className="shrink-0 font-semibold text-slate-800">
                  {formatMoney(sample.subtotal, previewCurrency)}
                </dd>
              </div>
              {sample.discount > 0 && (
                <div className="flex items-start justify-between gap-3 text-emerald-700">
                  <dt>Duplex saving ({sample.discountPct}%)</dt>
                  <dd className="shrink-0 font-semibold">
                    −{formatMoney(sample.discount, previewCurrency)}
                  </dd>
                </div>
              )}
            </dl>
            <div className="mt-3 flex items-end justify-between gap-3 border-t border-blue-200/70 pt-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                  Sample total
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {sample.sheets} sheet{sample.sheets === 1 ? '' : 's'} of paper
                </p>
              </div>
              <p className="text-[26px] font-extrabold leading-none tracking-tight text-blue-700">
                {formatMoney(sample.total, previewCurrency)}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Passport sheet
              </p>
              <p className="mt-0.5 text-sm font-extrabold text-slate-800">
                {formatMoney(previewPricing.photo?.passportSheet ?? pricing.photo?.passportSheet, previewCurrency)}
              </p>
              <p className="text-[10px] font-medium text-slate-400">8 copies on 4R</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                4R photo print
              </p>
              <p className="mt-0.5 text-sm font-extrabold text-slate-800">
                {formatMoney(previewPricing.photo?.r4 ?? pricing.photo?.r4, previewCurrency)}
              </p>
              <p className="text-[10px] font-medium text-slate-400">4 × 6 in</p>
            </div>
          </div>

          <div className="mt-5 space-y-2.5">
            <button
              type="submit"
              className="btn btn-primary h-11 w-full"
              disabled={saving || !dirty}
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Saving prices…
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save prices
                </>
              )}
            </button>
            <button
              type="button"
              className="btn btn-secondary h-11 w-full"
              onClick={handleReset}
              disabled={saving || !dirty}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reset changes
            </button>
          </div>

          <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
            Saved prices apply to new orders only. Existing orders keep their original cost.
          </p>
        </aside>
      </div>
    </form>
  );
}
