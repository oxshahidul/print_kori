import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  Monitor,
  Play,
  Printer,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import { usePrint } from '../context/PrintContext';
import { useToast } from '../context/ToastContext';
import { downloadBlob, formatBytes, formatDateTime, formatMoney } from '../lib/format';
import { buildOrderPrintJob } from '../lib/printJobs';
import { isMixedPhotoOrder, orderMixItems } from '../lib/mixPhoto';
import { PHOTO_FILTERS } from '../lib/photoEditor';
import { getCertificatePageSpec, getCertificateTheme } from '../lib/certificates';
import { prefersPrintSheet, printSheetPath } from '../lib/phonePrint';
import {
  COLOR_MODES,
  PAPER_SIZES,
  describePages,
  fileTypeLabel,
  getOrderPhotoIds,
  getOrderCategory,
  resolvePhotoProduct,
} from '../lib/print';

function DetailRow({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="break-words text-right font-semibold text-slate-800">{children}</dd>
    </div>
  );
}

function TimelineItem({ icon: Icon, title, time, tone = 'blue', muted = false }) {
  const tones = {
    blue: 'bg-blue-50 text-blue-600 ring-blue-100',
    amber: 'bg-amber-50 text-amber-600 ring-amber-100',
    emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
    rose: 'bg-rose-50 text-rose-600 ring-rose-100',
    slate: 'bg-slate-100 text-slate-500 ring-slate-100',
  };
  return (
    <li className="relative flex gap-3 pb-4 last:pb-0">
      <span
        className={`relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full ring-4 ${tones[tone]}`}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <div className="min-w-0 pt-1">
        <p className={`text-sm font-semibold ${muted ? 'text-slate-400' : 'text-slate-800'}`}>
          {title}
        </p>
        {time && <p className="mt-0.5 text-xs text-slate-400">{time}</p>}
      </div>
    </li>
  );
}

export default function OrderDetailModal({
  order,
  doc,
  photo,
  photos = [],
  busyAction,
  onClose,
  onStatusChange,
  onReprint,
  onDeleteRequest,
  onPreview,
}) {
  const { printJob } = usePrint();
  const toast = useToast();
  const navigate = useNavigate();
  const [printing, setPrinting] = useState(false);

  const category = getOrderCategory(order);
  const isPhoto = category === 'photo';
  const isCert = category === 'certificate';
  const isPdf = !isPhoto && !isCert && (order.documentKind || doc?.kind) === 'pdf';
  const options = order.options || {};
  const cost = order.pricing || {};
  const currency = cost.currency || '৳';
  const active = ['pending', 'printing'].includes(order.status);
  const busy = Boolean(busyAction) || printing;

  const mixed = isPhoto && isMixedPhotoOrder(order);
  const mixItems = mixed ? orderMixItems(order) : [];
  const photoList = Array.isArray(photos) && photos.length ? photos : photo ? [photo] : [];
  const photoMap = new Map(photoList.map((item) => [item.id, item]));
  if (photo?.id && !photoMap.has(photo.id)) photoMap.set(photo.id, photo);
  const missingMixCount = mixed
    ? mixItems.filter((item) => !photoMap.get(item.photoId)?.blob).length
    : 0;
  const firstMixPhoto = mixed ? photoMap.get(mixItems[0]?.photoId) || null : null;
  const photoAvailable = Boolean(
    isPhoto && (mixed ? mixItems.length > 0 && missingMixCount === 0 : photo?.blob),
  );
  const certificateData = isCert ? order.certificate : null;
  const sourceAvailable = isCert ? Boolean(certificateData) : isPhoto ? photoAvailable : Boolean(doc?.blob);

  const photoProduct = isPhoto
    ? resolvePhotoProduct(options.productKey, options)
    : null;
  const uploadedPhotoDoc = (() => {
    if (!isPhoto || !photoAvailable) return null;
    const sourcePhoto = mixed ? firstMixPhoto : photo;
    if (!sourcePhoto?.blob) return null;
    return {
      id: sourcePhoto.id,
      name: sourcePhoto.name || (mixed ? mixItems[0]?.photoName : order.photoName) || 'Photo',
      kind: 'image',
      mime: sourcePhoto.mime || order.documentMime,
      size: sourcePhoto.size || order.documentSize,
      pages: 1,
      blob: sourcePhoto.blob,
    };
  })();
  const mixEditedCount = mixed
    ? mixItems.filter((item) => {
        const rotation = ((Number(item.rotation) || 0) % 360 + 360) % 360;
        return (
          rotation !== 0 ||
          item.flipH ||
          item.flipV ||
          Number(item.brightness) !== 100 ||
          Number(item.contrast) !== 100 ||
          Number(item.saturation) !== 100 ||
          (item.filter && item.filter !== 'original')
        );
      }).length
    : 0;

  const certSpec = isCert
    ? getCertificatePageSpec(options.paperSize, options.orientation)
    : null;
  const certTheme = isCert ? getCertificateTheme(certificateData?.theme) : null;

  const handleDownload = () => {
    if (!doc?.blob) return;
    downloadBlob(doc.blob, doc.name || order.documentName, doc.mime || order.documentMime);
  };

  const openPrintSheet = () => {
    if (!sourceAvailable) return;
    onClose?.();
    navigate(printSheetPath(order.id));
  };

  const handlePrintNow = async () => {
    if (printing) return;
    if (prefersPrintSheet()) {
      toast.info('Opening the print sheet — choose a printer installed on your computer by name.');
      onClose?.();
      navigate(printSheetPath(order.id));
      return;
    }
    setPrinting(true);
    try {
      const job = await buildOrderPrintJob({ order, doc, photo, photos: photoList });
      await printJob(job.element, { pageCss: job.pageCss });
      const duplexHint =
        category === 'document' && options.doubleSided
          ? ' Choose two-sided / duplex in your browser dialog.'
          : '';
      toast.success(
        `Order ${order.orderNumber} sent to the print dialog.${duplexHint}`,
        'success',
        { duration: 5500 },
      );
    } catch (error) {
      toast.error(error?.message || 'Could not prepare this order for printing.');
    } finally {
      setPrinting(false);
    }
  };

  const timeline = [
    {
      key: 'placed',
      icon: CalendarDays,
      title: 'Order placed',
      time: formatDateTime(order.createdAt),
      tone: 'blue',
    },
  ];
  if (order.startedAt) {
    timeline.push({
      key: 'started',
      icon: Printer,
      title: 'Printing started',
      time: formatDateTime(order.startedAt),
      tone: 'amber',
    });
  }
  if (order.completedAt) {
    timeline.push({
      key: 'completed',
      icon: CheckCircle2,
      title: 'Order completed',
      time: formatDateTime(order.completedAt),
      tone: 'emerald',
    });
  }
  if (order.cancelledAt) {
    timeline.push({
      key: 'cancelled',
      icon: XCircle,
      title: 'Order cancelled',
      time: formatDateTime(order.cancelledAt),
      tone: 'rose',
    });
  }
  if (order.status === 'pending' && !order.startedAt) {
    timeline.push({
      key: 'waiting',
      icon: Clock,
      title: 'Waiting to be printed',
      time: 'Move it to printing or mark it complete when done.',
      tone: 'slate',
      muted: true,
    });
  }

  const iconWrap = isPhoto
    ? 'bg-amber-50 text-amber-600'
    : isCert
      ? 'bg-violet-50 text-violet-600'
      : isPdf
        ? 'bg-rose-50 text-rose-500'
        : 'bg-sky-50 text-sky-600';

  const subtitleLine = isPhoto
    ? mixed
      ? `Group photo sheet · ${mixItems.length} ${
          mixItems.length === 1 ? 'person' : 'people'
        } · ${getOrderPhotoIds(order).length} source photo${
          getOrderPhotoIds(order).length === 1 ? '' : 's'
        }`
      : `Photo press order · ${formatBytes(order.documentSize)} source image`
    : isCert
      ? `Certificate print · ${options.paperSize || 'A4'} ${
          options.orientation === 'portrait' ? 'Portrait' : 'Landscape'
        } · single-sided`
      : `${fileTypeLabel({ kind: order.documentKind || doc?.kind, mime: order.documentMime || doc?.mime })} · ${
          order.documentPages
        } page${order.documentPages === 1 ? '' : 's'} · ${formatBytes(order.documentSize)}`;

  const copyWord = Number(cost.copies) === 1 ? 'copy' : 'copies';
  const copiesPerSheet =
    cost.copiesPerSheet ||
    photoProduct?.perSheet ||
    options.perSheet ||
    options.copiesPerSheet ||
    photoProduct?.maxPerSheet ||
    1;
  const totalPhotos = Number.isFinite(Number(cost.totalPhotos)) && Number(cost.totalPhotos) > 0
    ? Number(cost.totalPhotos)
    : Number(options.pieces) > 0
      ? Number(options.pieces)
      : copiesPerSheet * (Number(cost.copies) || 1);
  const editBits = [];
  if (isPhoto && !mixed) {
    const rotation = ((Number(options.rotation) || 0) % 360 + 360) % 360;
    if (rotation) editBits.push(`Rotate ${rotation}°`);
    if (options.flipH) editBits.push('Flip H');
    if (options.flipV) editBits.push('Flip V');
    if (Number(options.brightness) && Number(options.brightness) !== 100) {
      editBits.push(`Brightness ${options.brightness}%`);
    }
    if (Number(options.contrast) && Number(options.contrast) !== 100) {
      editBits.push(`Contrast ${options.contrast}%`);
    }
    if (Number(options.saturation) && Number(options.saturation) !== 100) {
      editBits.push(`Saturation ${options.saturation}%`);
    }
    if (options.filter && options.filter !== 'original') {
      const preset = PHOTO_FILTERS.find((item) => item.key === options.filter);
      editBits.push(`Look ${preset?.label || options.filter}`);
    }
  }

  const canReprint = isCert ? Boolean(certificateData) : isPhoto ? photoAvailable : Boolean(doc?.blob);
  const reprintTitle = canReprint
    ? isPhoto
      ? mixed
        ? 'Open the group photo studio with these people and settings'
        : 'Open the photo studio with these settings'
      : isCert
        ? 'Open the certificate studio with this design'
        : 'Open print options with these settings'
    : isPhoto
      ? 'Source photo is no longer available'
      : isCert
        ? 'Certificate design is missing'
        : 'Source document is no longer available';

  return (
    <Modal
      onClose={busy ? () => {} : onClose}
      size="lg"
      title="Order details"
      subtitle={`${order.orderNumber} · placed ${formatDateTime(order.createdAt)}`}
    >
      <div className="space-y-5 p-5 sm:p-6">
        {/* Item and status */}
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${iconWrap}`}>
              {isPhoto ? (
                <Camera className="h-5 w-5" aria-hidden="true" />
              ) : isCert ? (
                <Award className="h-5 w-5" aria-hidden="true" />
              ) : isPdf ? (
                <FileText className="h-5 w-5" aria-hidden="true" />
              ) : (
                <ImageIcon className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-[15px] font-bold text-slate-900">
                  {order.documentName}
                </h3>
                <StatusBadge status={order.status} />
              </div>
              <p className="mt-1 text-xs font-medium text-slate-500">{subtitleLine}</p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn btn-primary h-9 px-3 text-xs"
              onClick={handlePrintNow}
              disabled={!sourceAvailable || printing || Boolean(busyAction)}
              title={
                sourceAvailable
                  ? isCert
                    ? 'Print this saved certificate now'
                    : isPhoto
                      ? mixed
                        ? 'Print this saved mixed group photo sheet now'
                        : 'Print this saved photo sheet now'
                      : 'Print this saved order now'
                  : 'Source is no longer available'
              }
            >
              {printing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {printing ? 'Preparing…' : 'Print now'}
            </button>

            <button
              type="button"
              className="btn btn-secondary h-9 px-3 text-xs"
              onClick={openPrintSheet}
              disabled={!sourceAvailable || printing || Boolean(busyAction)}
              title="Open the print sheet to print on a printer installed on your computer"
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              PC printers
            </button>

            {!isPhoto && !isCert && doc?.blob && (
              <>
                <button
                  type="button"
                  className="btn btn-secondary h-9 px-3 text-xs"
                  onClick={() => onPreview(doc)}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Preview
                </button>
                <button
                  type="button"
                  className="btn btn-secondary h-9 px-3 text-xs"
                  onClick={handleDownload}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download
                </button>
              </>
            )}

            {isPhoto && uploadedPhotoDoc && (
              <button
                type="button"
                className="btn btn-secondary h-9 px-3 text-xs"
                onClick={() => onPreview(uploadedPhotoDoc)}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                {mixed ? 'View first photo' : 'View photo'}
              </button>
            )}

            {!isCert && !sourceAvailable && (
              <span className="chip bg-amber-50 text-amber-700">
                {isPhoto ? 'Source photo removed' : 'Source file removed'}
              </span>
            )}
          </div>
        </div>

        {!sourceAvailable && (isCert ? (
          <p className="rounded-xl border border-amber-200/70 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800">
            This certificate order has no saved certificate design, so it cannot be printed again.
          </p>
        ) : (
          <p className="rounded-xl border border-amber-200/70 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800">
            {isPhoto
              ? mixed
                ? `${missingMixCount || 'Some'} original photo${
                    missingMixCount === 1 ? ' is' : 's are'
                  } from this mixed group sheet no longer in your photo library. This order stays in your history, but viewing and printing need every photo uploaded again.`
                : 'The original photo is no longer in your photo library. This order stays in your history, but viewing and printing need the photo to be uploaded again.'
              : 'The original file is no longer in your document library. This order stays in your history, but preview, download and reprint need the file to be uploaded again.'}
          </p>
        ))}

        <div className="grid gap-4 sm:grid-cols-2">
          {/* Settings */}
          <section className="rounded-2xl border border-slate-200 p-4">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
              {isPhoto ? 'Photo settings' : isCert ? 'Certificate settings' : 'Print settings'}
            </h4>

            {isPhoto ? (
              <dl className="mt-3 space-y-2.5 text-sm">
                <DetailRow label="Product">
                  {options.productLabel || photoProduct?.label || 'Photo print'}
                </DetailRow>
                <DetailRow label="Sheet / paper">
                  {photoProduct?.paperLabel || options.paperSize}
                </DetailRow>
                <DetailRow label="Photo size">
                  {photoProduct?.sizeLabel || photoProduct?.detail}
                </DetailRow>
                <DetailRow label="Photos per sheet">{copiesPerSheet}</DetailRow>
                <DetailRow label="Total photos">{totalPhotos}</DetailRow>
                <DetailRow label="Sheets / packs">{options.copies ?? cost.copies}</DetailRow>
                <DetailRow label="Colour mode">
                  {COLOR_MODES[options.colorMode]?.label || options.colorMode}
                </DetailRow>
                {mixed ? (
                  <>
                    <DetailRow label="People on sheet">
                      <span className="break-words">
                        {mixItems
                          .map(
                            (item) =>
                              `${item.photoName || 'Photo'} ×${item.count} on each sheet`,
                          )
                          .join(' · ')}
                      </span>
                    </DetailRow>
                    <DetailRow label="Framing & edits">
                      Per-person framing
                      {mixEditedCount > 0
                        ? ` · ${mixEditedCount} photo${mixEditedCount === 1 ? '' : 's'} edited`
                        : ' · automatic / unedited tone'}
                    </DetailRow>
                  </>
                ) : (
                  <>
                    <DetailRow label="Framing">
                      Zoom {Math.round((Number(options.zoom) || 1) * 100)}% ·{' '}
                      {Math.round(Number(options.posX ?? 50))}% /{' '}
                      {Math.round(Number(options.posY ?? 50))}%
                    </DetailRow>
                    {editBits.length > 0 && (
                      <DetailRow label="Photo edits">{editBits.join(' · ')}</DetailRow>
                    )}
                  </>
                )}
                <DetailRow label="Cutting guides">
                  {options.guides === false || copiesPerSheet <= 1 ? 'Off' : 'On'}
                </DetailRow>
              </dl>
            ) : isCert ? (
              <dl className="mt-3 space-y-2.5 text-sm">
                <DetailRow label="Certificate">{certificateData?.title || '—'}</DetailRow>
                <DetailRow label="Recipient">{certificateData?.recipient || '—'}</DetailRow>
                <DetailRow label="Organisation">{certificateData?.organization || '—'}</DetailRow>
                <DetailRow label="Template">{certTheme?.name || '—'}</DetailRow>
                <DetailRow label="Paper">
                  {certSpec.paperSize} ·{' '}
                  {certSpec.orientation === 'portrait' ? 'Portrait' : 'Landscape'} ·{' '}
                  {certSpec.widthMm} × {certSpec.heightMm} mm
                </DetailRow>
                <DetailRow label="Colour mode">
                  {COLOR_MODES[options.colorMode]?.label || options.colorMode}
                </DetailRow>
                <DetailRow label="Sides">Single-sided</DetailRow>
                <DetailRow label="Copies">{options.copies}</DetailRow>
              </dl>
            ) : (
              <dl className="mt-3 space-y-2.5 text-sm">
                <DetailRow label="Colour mode">
                  {COLOR_MODES[options.colorMode]?.label || options.colorMode}
                </DetailRow>
                <DetailRow label="Paper size">
                  {options.paperSize} · {PAPER_SIZES[options.paperSize]?.dimensions || ''}
                </DetailRow>
                <DetailRow label="Sides">
                  {options.doubleSided ? 'Double-sided' : 'Single-sided'}
                </DetailRow>
                <DetailRow label="Copies">{options.copies}</DetailRow>
                <DetailRow label="Pages">
                  <span className="break-words">{describePages(order)}</span>
                </DetailRow>
              </dl>
            )}
          </section>

          {/* Cost breakdown */}
          <section className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-500">
              Cost breakdown
            </h4>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-slate-500">
                  {formatMoney(cost.rate, currency)} ×{' '}
                  {isPhoto
                    ? `${cost.copies} sheet${Number(cost.copies) === 1 ? '' : 's'}`
                    : isCert
                      ? `${cost.copies} certificate${Number(cost.copies) === 1 ? '' : 's'}`
                      : `${cost.printedSides} printed side${cost.printedSides === 1 ? '' : 's'}`}
                </dt>
                <dd className="shrink-0 font-semibold text-slate-800">
                  {formatMoney(cost.subtotal, currency)}
                </dd>
              </div>
              {Number(cost.discount) > 0 && (
                <div className="flex items-start justify-between gap-3 text-emerald-700">
                  <dt>Duplex saving ({cost.discountPct}%)</dt>
                  <dd className="shrink-0 font-semibold">
                    −{formatMoney(cost.discount, currency)}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-3 border-t border-blue-200/70 pt-3">
                <dt className="text-sm font-bold text-slate-700">Total</dt>
                <dd className="text-xl font-extrabold tracking-tight text-blue-700">
                  {formatMoney(cost.total, currency)}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              {isPhoto
                ? mixed
                  ? `${mixItems.length} ${mixItems.length === 1 ? 'person' : 'people'} mixed on each sheet · ${totalPhotos} photo${
                      totalPhotos === 1 ? '' : 's'
                    } across ${cost.copies} sheet${
                      Number(cost.copies) === 1 ? '' : 's'
                    } · ${copiesPerSheet} photo${copiesPerSheet === 1 ? '' : 's'} per sheet. Photo sheets are single-sided. Prices are locked to this order.`
                  : `${totalPhotos} photo${totalPhotos === 1 ? '' : 's'} across ${cost.copies} sheet${
                      Number(cost.copies) === 1 ? '' : 's'
                    } · ${copiesPerSheet} photo${copiesPerSheet === 1 ? '' : 's'} per sheet. Photo sheets are single-sided. Prices are locked to this order.`
                : isCert
                  ? `1 page × ${cost.copies} ${copyWord} · single-sided. Prices are locked to this order.`
                  : `${cost.pagesPerCopy} page${cost.pagesPerCopy === 1 ? '' : 's'} × ${cost.copies} cop${cost.copies === 1 ? 'y' : 'ies'} · ${cost.sheets} sheet${cost.sheets === 1 ? '' : 's'}. Prices are locked to this order.`}
            </p>
          </section>
        </div>

        {/* Status timeline */}
        <section className="rounded-2xl border border-slate-200 p-4">
          <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
            Order timeline
          </h4>
          <ol className="relative mt-4 before:absolute before:bottom-4 before:left-4 before:top-4 before:w-px before:bg-slate-200">
            {timeline.map((item) => (
              <TimelineItem key={item.key} {...item} />
            ))}
          </ol>
        </section>

        {/* Actions */}
        <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            {active ? (
              <button
                type="button"
                className="btn btn-danger h-10 w-full px-3.5 text-xs sm:w-auto"
                onClick={() => onStatusChange(order, 'cancelled')}
                disabled={busy}
              >
                {busyAction === 'cancelled' ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                )}
                Cancel order
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-danger h-10 w-full px-3.5 text-xs sm:w-auto"
                onClick={() => onDeleteRequest(order)}
                disabled={busy}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete order
              </button>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center">
            {order.status === 'pending' && (
              <>
                <button
                  type="button"
                  className="btn btn-secondary h-10 px-4 text-xs"
                  onClick={() => onStatusChange(order, 'printing')}
                  disabled={busy}
                >
                  {busyAction === 'printing' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4" aria-hidden="true" />
                  )}
                  Start printing
                </button>
                <button
                  type="button"
                  className="btn btn-success h-10 px-4 text-xs"
                  onClick={() => onStatusChange(order, 'completed')}
                  disabled={busy}
                >
                  {busyAction === 'completed' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  Mark completed
                </button>
              </>
            )}

            {order.status === 'printing' && (
              <button
                type="button"
                className="btn btn-success h-10 px-4 text-xs"
                onClick={() => onStatusChange(order, 'completed')}
                disabled={busy}
              >
                {busyAction === 'completed' ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                Mark completed
              </button>
            )}

            {!active && (
              <button
                type="button"
                className="btn btn-primary h-10 px-4 text-xs"
                onClick={() => onReprint(order)}
                disabled={!canReprint}
                title={reprintTitle}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Print again
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
