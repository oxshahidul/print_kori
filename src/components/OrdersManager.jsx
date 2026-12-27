import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  ReceiptText,
  Search,
  X,
} from 'lucide-react';
import StatusBadge from './StatusBadge';
import OrderDetailModal from './OrderDetailModal';
import ConfigureModal from './ConfigureModal';
import PreviewModal from './PreviewModal';
import ConfirmDialog from './ConfirmDialog';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { formatDateTime, formatMoney } from '../lib/format';
import {
  COLOR_MODES,
  STATUS_META,
  STATUS_ORDER,
  describeOrderLine,
  describePages,
  getOrderCategory,
  getOrderPhotoIds,
  resolvePhotoProduct,
} from '../lib/print';
import { isMixedPhotoOrder } from '../lib/mixPhoto';

function SummaryTile({ icon: Icon, label, value, hint, tint }) {
  const tints = {
    amber: 'bg-amber-50 text-amber-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    blue: 'bg-blue-50 text-blue-600',
  };
  return (
    <div className="card flex items-center gap-3.5 p-4">
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${tints[tint]}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">
          {label}
        </p>
        <p className="mt-0.5 flex items-baseline gap-2">
          <span className="text-xl font-extrabold tracking-tight text-slate-900">{value}</span>
          <span className="truncate text-xs font-medium text-slate-500">{hint}</span>
        </p>
      </div>
    </div>
  );
}

function OrderCard({ order, index, busy, onOpen, onQuickComplete }) {
  const category = getOrderCategory(order);
  const isPhoto = category === 'photo';
  const isCert = category === 'certificate';
  const isPdf = !isPhoto && !isCert && order.documentKind === 'pdf';
  const mixed = isPhoto && isMixedPhotoOrder(order);
  const mixedPeople = mixed ? order.options?.mixItems?.length || 0 : 0;
  const options = order.options || {};
  const currency = order.pricing.currency || '৳';
  const active = ['pending', 'printing'].includes(order.status);
  const photoProduct = isPhoto ? resolvePhotoProduct(options.productKey, options) : null;
  const photoTotal =
    Number(order.pricing?.totalPhotos) ||
    Number(options.pieces) ||
    Math.max(1, Number(options.copies) || 1) *
      Math.max(1, Number(options.perSheet || photoProduct?.perSheet || 1));
  const iconTint = isPhoto
    ? 'bg-amber-50 text-amber-600'
    : isCert
      ? 'bg-violet-50 text-violet-600'
      : isPdf
        ? 'bg-rose-50 text-rose-500'
        : 'bg-sky-50 text-sky-600';
  return (
    <article
      className="card animate-slide-up p-4 transition-all duration-300 hover:border-blue-200 hover:shadow-[0_20px_44px_-26px_rgba(37,99,235,0.42)] sm:p-5"
      style={{ animationDelay: `${Math.min(index, 10) * 40}ms` }}
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
          <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${iconTint}`}>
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

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <span className="font-mono text-[11px] font-bold tracking-wide text-slate-400">
                {order.orderNumber}
              </span>
              <StatusBadge status={order.status} />
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                {isPhoto ? (mixed ? 'Group photo' : 'Photo') : isCert ? 'Certificate' : 'Document'}
              </span>
            </div>
            <h3 className="mt-1.5 truncate text-[15px] font-bold tracking-tight text-slate-900">
              {order.documentName}
            </h3>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {isPhoto ? (
                <>
                  {mixed && (
                    <span className="chip border-blue-200 bg-blue-50 text-blue-700">
                      Mixed · {mixedPeople} {mixedPeople === 1 ? 'person' : 'people'}
                    </span>
                  )}
                  <span className="chip">
                    {options.productShort || photoProduct?.short || 'Photo print'}
                  </span>
                  <span className="chip">
                    {COLOR_MODES[options.colorMode]?.short || options.colorMode}
                  </span>
                  <span className="chip">
                    {photoTotal} photo{photoTotal === 1 ? '' : 's'}
                  </span>
                  <span className="chip">
                    {options.copies} sheet{Number(options.copies) === 1 ? '' : 's'}
                  </span>
                  <span className="chip">
                    {options.perSheet || photoProduct?.perSheet || 1} per sheet
                  </span>
                  <span className="chip">Single-sided</span>
                </>
              ) : isCert ? (
                <>
                  <span className="chip">
                    {options.paperSize} ·{' '}
                    {options.orientation === 'portrait' ? 'Portrait' : 'Landscape'}
                  </span>
                  <span className="chip">
                    {COLOR_MODES[options.colorMode]?.short || options.colorMode}
                  </span>
                  <span className="chip">
                    {`${options.copies} ${Number(options.copies) === 1 ? 'copy' : 'copies'}`}
                  </span>
                  <span className="chip">Single-sided</span>
                </>
              ) : (
                <>
                  <span className="chip">
                    {COLOR_MODES[options.colorMode]?.short || options.colorMode}
                  </span>
                  <span className="chip">{options.paperSize}</span>
                  <span className="chip">
                    {options.doubleSided ? 'Double-sided' : 'Single-sided'}
                  </span>
                  <span className="chip">
                    {`${options.copies} ${Number(options.copies) === 1 ? 'copy' : 'copies'}`}
                  </span>
                  <span className="chip">{describePages(order)}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3.5 lg:flex-col lg:items-end lg:justify-center lg:border-0 lg:pt-0">
          <div className="text-left lg:text-right">
            <p className="text-lg font-extrabold tracking-tight text-slate-900">
              {formatMoney(order.pricing.total, currency)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-slate-400">
              {formatDateTime(order.createdAt)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {active && (
              <button
                type="button"
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-100 disabled:cursor-wait disabled:opacity-60"
                onClick={() => onQuickComplete(order)}
                disabled={busy}
                title="Mark this order as completed"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">Complete</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary h-9 px-3 text-xs"
              onClick={() => onOpen(order)}
            >
              Details
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function OrdersManager() {
  const { orders, documents, photos, pricing, updateOrderStatus, deleteOrder } = useApp();
  const toast = useToast();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [detailId, setDetailId] = useState(null);
  const [config, setConfig] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(null); // { id, action }

  const currency = pricing.currency || '৳';

  const stats = useMemo(() => {
    const active = orders.filter((order) => ['pending', 'printing'].includes(order.status));
    const completed = orders.filter((order) => order.status === 'completed');
    const cancelled = orders.filter((order) => order.status === 'cancelled');
    return {
      activeCount: active.length,
      activeValue: active.reduce((sum, order) => sum + (Number(order.pricing.total) || 0), 0),
      completedCount: completed.length,
      completedSpend: completed.reduce((sum, order) => sum + (Number(order.pricing.total) || 0), 0),
      cancelledCount: cancelled.length,
    };
  }, [orders]);

  const counts = useMemo(() => {
    const base = { all: orders.length };
    STATUS_ORDER.forEach((status) => {
      base[status] = orders.filter((order) => order.status === status).length;
    });
    return base;
  }, [orders]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (!needle) return true;
      const category = getOrderCategory(order);
      const haystack = [
        order.orderNumber,
        order.documentName,
        order.photoName || '',
        order.certificate?.recipient || '',
        order.certificate?.title || '',
        order.certificate?.organization || '',
        order.options?.productLabel || '',
        describeOrderLine(order),
        category !== 'photo' ? describePages(order) : '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [orders, query, statusFilter]);

  const detailOrder = detailId ? orders.find((order) => order.id === detailId) : null;
  const detailDoc = detailOrder
    ? documents.find((doc) => doc.id === detailOrder.documentId) || null
    : null;
  const detailPhoto = detailOrder
    ? photos.find((photo) => photo.id === detailOrder.photoId) || null
    : null;

  const runStatusChange = async (order, status) => {
    if (busy) return;
    setBusy({ id: order.id, action: status });
    try {
      const updated = await updateOrderStatus(order.id, status);
      if (updated?.status === status) {
        if (status === 'completed') {
          toast.success(`Order ${order.orderNumber} marked as completed.`);
        } else if (status === 'printing') {
          toast.info(`Order ${order.orderNumber} moved to printing.`);
        } else if (status === 'cancelled') {
          const category = getOrderCategory(order);
          const cancelNote =
            category === 'photo'
              ? 'The photo is still in your photo library.'
              : category === 'certificate'
                ? 'You can open the certificate studio any time to print another.'
                : 'The document is still in your library.';
          toast.info(`Order ${order.orderNumber} was cancelled. ${cancelNote}`);
        }
      }
    } catch (error) {
      toast.error(error?.message || 'Could not update this order. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const openOrder = (order) => setDetailId(order.id);

  const closeDetail = () => {
    if (busy) return;
    setDetailId(null);
  };

  const handleReprint = (order) => {
    const category = getOrderCategory(order);
    if (category === 'certificate') {
      setDetailId(null);
      navigate(`/certificates?order=${encodeURIComponent(order.id)}`);
      return;
    }
    if (category === 'photo') {
      if (isMixedPhotoOrder(order)) {
        const required = getOrderPhotoIds(order);
        const missingCount = required.filter((id) => !photos.some((photo) => photo.id === id)).length;
        if (!required.length || missingCount > 0) {
          toast.error(
            `${missingCount || 'Some'} original photo${
              missingCount === 1 ? ' is' : 's are'
            } missing from your photo library. Upload ${missingCount === 1 ? 'it' : 'them'} again in the group studio to reprint this sheet.`,
          );
          return;
        }
        setDetailId(null);
        navigate(`/photos/mix?order=${encodeURIComponent(order.id)}`);
        return;
      }
      const photo = photos.find((item) => item.id === order.photoId);
      if (!photo) {
        toast.error(
          'The original photo is not in your photo library anymore. Upload it again in the photo studio to print this size.',
        );
        return;
      }
      setDetailId(null);
      navigate(`/photos?order=${encodeURIComponent(order.id)}`);
      return;
    }
    const doc = documents.find((item) => item.id === order.documentId);
    if (!doc) {
      toast.error('The original document is not in your library anymore. Upload it again to reprint.');
      return;
    }
    setDetailId(null);
    setConfig({ doc, options: order.options });
  };

  const requestDelete = (order) => setDeleteTarget(order);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteOrder(deleteTarget.id);
      toast.success(`Order ${deleteTarget.orderNumber} deleted from history.`);
      if (detailId === deleteTarget.id) setDetailId(null);
      setDeleteTarget(null);
    } catch (error) {
      toast.error(error?.message || 'Could not delete this order.');
    } finally {
      setDeleting(false);
    }
  };

  const filterTabs = [
    { key: 'all', label: 'All', count: counts.all },
    ...STATUS_ORDER.map((status) => ({
      key: status,
      label: STATUS_META[status].label,
      count: counts[status],
    })),
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryTile
          icon={Clock}
          tint="amber"
          label="Pending & in progress"
          value={stats.activeCount}
          hint={`${formatMoney(stats.activeValue, currency)} queued`}
        />
        <SummaryTile
          icon={CheckCircle2}
          tint="emerald"
          label="Completed orders"
          value={stats.completedCount}
          hint={`${formatMoney(stats.completedSpend, currency)} spent`}
        />
        <SummaryTile
          icon={ReceiptText}
          tint="blue"
          label="All orders"
          value={orders.length}
          hint={stats.cancelledCount ? `${stats.cancelledCount} cancelled` : 'Lifetime history'}
        />
      </div>

      <div className="card p-3 sm:p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
            {filterTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all ${
                  statusFilter === tab.key
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.key !== 'all' && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${STATUS_META[tab.key].dot}`}
                    aria-hidden="true"
                  />
                )}
                {tab.label}
                <span className="text-[10px] opacity-60">{tab.count}</span>
              </button>
            ))}
          </div>

          <div className="relative w-full xl:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search orders, files, recipients…"
              className="input h-10 py-2 pl-9 pr-8"
              aria-label="Search orders"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                aria-label="Clear order search"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {orders.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-3xl bg-gradient-to-br from-blue-50 to-blue-100 text-blue-600">
            <ReceiptText className="h-7 w-7" aria-hidden="true" />
          </span>
          <h3 className="text-lg font-extrabold tracking-tight text-slate-900">
            No print orders yet
          </h3>
          <p className="max-w-sm text-sm leading-relaxed text-slate-500">
            Choose a document, upload a press photo or design a certificate — your saved orders and
            their costs will appear here.
          </p>
          <Link to="/documents" className="btn btn-primary mt-2">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Choose a document to print
          </Link>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 px-6 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
            <Search className="h-5 w-5" aria-hidden="true" />
          </span>
          <h3 className="text-base font-bold text-slate-800">No orders match these filters</h3>
          <p className="text-sm text-slate-500">Try another search term or show all statuses.</p>
          <button
            type="button"
            className="btn btn-secondary mt-2 h-9 px-3 text-xs"
            onClick={() => {
              setQuery('');
              setStatusFilter('all');
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((order, index) => (
            <OrderCard
              key={order.id}
              order={order}
              index={index}
              busy={busy?.id === order.id}
              onOpen={openOrder}
              onQuickComplete={(item) => runStatusChange(item, 'completed')}
            />
          ))}
        </div>
      )}

      {detailOrder && (
        <OrderDetailModal
          order={detailOrder}
          doc={detailDoc}
          photo={detailPhoto}
          photos={photos}
          busyAction={busy?.id === detailOrder.id ? busy.action : null}
          onClose={closeDetail}
          onStatusChange={runStatusChange}
          onReprint={handleReprint}
          onDeleteRequest={requestDelete}
          onPreview={setPreviewDoc}
        />
      )}

      {previewDoc && <PreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />}

      {config && (
        <ConfigureModal
          doc={config.doc}
          initialOptions={config.options}
          onClose={() => setConfig(null)}
          onSaved={(order) => {
            setConfig(null);
            if (detailId) setDetailId(null);
            setStatusFilter('all');
            setQuery('');
            setDetailId(order.id);
          }}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete this order?"
          message={
            <>
              Order{' '}
              <strong className="font-semibold text-slate-700">{deleteTarget.orderNumber}</strong>{' '}
              for “{deleteTarget.documentName}” will be permanently removed from your order history.
              The document itself stays in your library.
            </>
          }
          confirmLabel="Delete order"
          loading={deleting}
          onConfirm={confirmDelete}
          onClose={() => !deleting && setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
