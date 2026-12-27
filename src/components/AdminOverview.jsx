import { useMemo } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Banknote,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  Files,
  Image as ImageIcon,
  ReceiptText,
  Sparkles,
} from 'lucide-react';
import StatusBadge from './StatusBadge';
import { useApp } from '../context/AppContext';
import { formatBytes, formatDateTime, formatMoney } from '../lib/format';
import { describeOrderLine, getOrderCategory } from '../lib/print';

const MIX_META = [
  { key: 'a4bw', label: 'A4 · Black & White', bar: 'bg-slate-500', dot: 'bg-slate-400' },
  { key: 'a4color', label: 'A4 · Colour', bar: 'bg-blue-600', dot: 'bg-blue-500' },
  { key: 'a3bw', label: 'A3 · Black & White', bar: 'bg-slate-700', dot: 'bg-slate-600' },
  { key: 'a3color', label: 'A3 · Colour', bar: 'bg-sky-500', dot: 'bg-sky-400' },
];

function StatCard({ icon: Icon, tint, label, value, hint, onClick, delay = 0 }) {
  const className =
    'card group animate-slide-up p-5 text-left ' +
    (onClick
      ? 'cursor-pointer transition-all duration-300 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-[0_22px_46px_-26px_rgba(37,99,235,0.4)]'
      : '');
  const inner = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className={`grid h-11 w-11 place-items-center rounded-2xl ${tint}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        {onClick && (
          <ArrowUpRight
            className="h-4 w-4 text-slate-300 transition-colors group-hover:text-blue-500"
            aria-hidden="true"
          />
        )}
      </div>
      <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">
        {label}
      </p>
      <p className="mt-1.5 break-words text-[27px] font-extrabold leading-tight tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-1 text-xs font-medium text-slate-500">{hint}</p>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={className}
        style={{ animationDelay: `${delay}ms` }}
      >
        {inner}
      </button>
    );
  }
  return (
    <div className={className} style={{ animationDelay: `${delay}ms` }}>
      {inner}
    </div>
  );
}

export default function AdminOverview({ onNavigate }) {
  const { documents, orders, pricing } = useApp();
  const currency = pricing.currency || '৳';

  const stats = useMemo(() => {
    const pending = orders.filter((order) => ['pending', 'printing'].includes(order.status));
    const completed = orders.filter((order) => order.status === 'completed');
    const pendingValue = pending.reduce((sum, order) => sum + (Number(order.pricing.total) || 0), 0);
    const completedSpend = completed.reduce(
      (sum, order) => sum + (Number(order.pricing.total) || 0),
      0,
    );
    const totalBytes = documents.reduce((sum, doc) => sum + (Number(doc.size) || 0), 0);
    return { pending, completed, pendingValue, completedSpend, totalBytes };
  }, [orders, documents]);

  const week = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Array.from({ length: 7 }, (_, index) => {
      const day = new Date(today);
      day.setDate(today.getDate() - (6 - index));
      const next = new Date(day);
      next.setDate(day.getDate() + 1);
      const dayOrders = orders.filter((order) => {
        if (order.status === 'cancelled') return false;
        const time = new Date(order.createdAt).getTime();
        return time >= day.getTime() && time < next.getTime();
      });
      return {
        key: day.getTime(),
        count: dayOrders.length,
        value: dayOrders.reduce((sum, order) => sum + (Number(order.pricing.total) || 0), 0),
        weekday: index === 6 ? 'Today' : day.toLocaleDateString('en-IN', { weekday: 'short' }),
        dateLabel: day.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        fullLabel: day.toLocaleDateString('en-IN', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        }),
      };
    });
  }, [orders]);

  const weekTotal = week.reduce((sum, day) => sum + day.count, 0);
  const maxCount = Math.max(1, ...week.map((day) => day.count));

  const mix = useMemo(() => {
    const totals = { a4bw: 0, a4color: 0, a3bw: 0, a3color: 0 };
    orders
      .filter(
        (order) => order.status !== 'cancelled' && getOrderCategory(order) !== 'photo',
      )
      .forEach((order) => {
        const group = String(order.options.paperSize || 'A4').toLowerCase() === 'a3' ? 'a3' : 'a4';
        const key = `${group}${order.options.colorMode === 'color' ? 'color' : 'bw'}`;
        if (key in totals) totals[key] += Number(order.pricing.printedSides) || 0;
      });
    const total = Object.values(totals).reduce((sum, value) => sum + value, 0);
    return {
      total,
      rows: MIX_META.map((meta) => ({
        ...meta,
        value: totals[meta.key],
        percent: total > 0 ? (totals[meta.key] / total) * 100 : 0,
      })),
    };
  }, [orders]);

  const recentOrders = orders.slice(0, 5);

  return (
    <div className="space-y-5">
      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Files}
          tint="bg-blue-50 text-blue-600"
          label="Uploaded documents"
          value={documents.length}
          hint={`${formatBytes(stats.totalBytes)} stored locally`}
          onClick={() => onNavigate('documents')}
        />
        <StatCard
          icon={Clock}
          tint="bg-amber-50 text-amber-600"
          label="Pending & printing"
          value={stats.pending.length}
          hint={`${formatMoney(stats.pendingValue, currency)} queued`}
          onClick={() => onNavigate('orders')}
          delay={60}
        />
        <StatCard
          icon={CheckCircle2}
          tint="bg-emerald-50 text-emerald-600"
          label="Completed orders"
          value={stats.completed.length}
          hint={`${formatMoney(stats.completedSpend, currency)} spent so far`}
          onClick={() => onNavigate('orders')}
          delay={120}
        />
        <StatCard
          icon={Banknote}
          tint="bg-indigo-50 text-indigo-600"
          label="Total printing spend"
          value={formatMoney(stats.completedSpend, currency)}
          hint={`${stats.completed.length} completed order${stats.completed.length === 1 ? '' : 's'}`}
          delay={180}
        />
      </div>

      {/* Charts */}
      <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <section className="card animate-slide-up p-5 sm:p-6" style={{ animationDelay: '80ms' }}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold tracking-tight text-slate-900">
                Orders — last 7 days
              </h2>
              <p className="mt-1 text-xs font-medium text-slate-500">
                {weekTotal === 0
                  ? 'No orders placed in the last seven days.'
                  : `${weekTotal} order${weekTotal === 1 ? '' : 's'} placed this week.`}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Weekly activity
            </span>
          </div>

          <div className="mt-6">
            <div className="flex h-44 items-stretch gap-2 sm:gap-4" role="img" aria-label="Bar chart of orders placed per day over the last seven days">
              {week.map((day) => {
                const height = day.count === 0 ? 0 : Math.max(8, (day.count / maxCount) * 100);
                return (
                  <div
                    key={day.key}
                    className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
                    title={`${day.fullLabel}: ${day.count} order${day.count === 1 ? '' : 's'}${
                      day.value > 0 ? ` · ${formatMoney(day.value, currency)}` : ''
                    }`}
                  >
                    <span
                      className={`text-[11px] font-extrabold ${
                        day.count > 0 ? 'text-blue-700' : 'text-slate-300'
                      }`}
                    >
                      {day.count}
                    </span>
                    <div className="flex w-full flex-1 items-end justify-center">
                      <div
                        className={`w-full max-w-[46px] rounded-t-xl transition-all duration-700 ${
                          day.count > 0
                            ? day.weekday === 'Today'
                              ? 'bg-gradient-to-t from-blue-700 to-sky-400 shadow-[0_-8px_18px_-8px_rgba(37,99,235,0.6)]'
                              : 'bg-gradient-to-t from-blue-500 to-sky-300'
                            : 'bg-slate-100'
                        }`}
                        style={{ height: day.count > 0 ? `${height}%` : '4px' }}
                      />
                    </div>
                    <div className="text-center leading-tight">
                      <span
                        className={`block truncate text-[11px] font-bold ${
                          day.weekday === 'Today' ? 'text-blue-700' : 'text-slate-500'
                        }`}
                      >
                        {day.weekday}
                      </span>
                      <span className="mt-0.5 block truncate text-[10px] font-medium text-slate-400">
                        {day.dateLabel}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="card animate-slide-up p-5 sm:p-6" style={{ animationDelay: '140ms' }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold tracking-tight text-slate-900">Print mix</h2>
              <p className="mt-1 text-xs font-medium text-slate-500">
                Printed sides by paper and colour (documents and certificates).
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
              {mix.total} side{mix.total === 1 ? '' : 's'}
            </span>
          </div>

          {mix.total === 0 ? (
            <div className="mt-6 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                <ReceiptText className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="text-sm font-bold text-slate-700">Nothing printed yet</p>
              <p className="text-xs leading-relaxed text-slate-500">
                Save your first print order and its size and colour mix will show up here.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              {mix.rows.map((row) => (
                <div key={row.key}>
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
                      <span className={`h-2 w-2 rounded-full ${row.dot}`} aria-hidden="true" />
                      {row.label}
                    </span>
                    <span className="shrink-0 font-bold text-slate-800">
                      {row.value}
                      <span className="ml-1 font-medium text-slate-400">
                        · {Math.round(row.percent)}%
                      </span>
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${row.bar}`}
                      style={{ width: `${row.value > 0 ? Math.max(3, row.percent) : 0}%` }}
                    />
                  </div>
                </div>
              ))}
              <p className="pt-1 text-[11px] leading-relaxed text-slate-400">
                Cancelled orders and photo sheets are not counted in this mix.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Recent orders */}
      <section className="card animate-slide-up overflow-hidden" style={{ animationDelay: '200ms' }}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-slate-900">Recent orders</h2>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              Your five most recently saved print jobs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-blue-600 transition hover:gap-2.5 hover:text-blue-700"
          >
            Manage all orders
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {recentOrders.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-10 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-blue-600">
              <ReceiptText className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="text-sm font-bold text-slate-700">No orders yet</p>
            <p className="max-w-sm text-xs leading-relaxed text-slate-500">
              Head to your documents, choose print options and save your first order — it will
              appear here.
            </p>
            <button
              type="button"
              className="btn btn-secondary mt-1 h-9 px-3 text-xs"
              onClick={() => onNavigate('documents')}
            >
              Go to documents
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentOrders.map((order) => {
              const category = getOrderCategory(order);
              const isPhoto = category === 'photo';
              const isCert = category === 'certificate';
              const isPdf = !isPhoto && !isCert && order.documentKind === 'pdf';
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => onNavigate('orders')}
                  className="flex w-full cursor-pointer flex-col gap-3 px-5 py-3.5 text-left transition hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                        isPhoto
                          ? 'bg-amber-50 text-amber-600'
                          : isCert
                            ? 'bg-violet-50 text-violet-600'
                            : isPdf
                              ? 'bg-rose-50 text-rose-500'
                              : 'bg-sky-50 text-sky-600'
                      }`}
                    >
                      {isPhoto ? (
                        <Camera className="h-[18px] w-[18px]" aria-hidden="true" />
                      ) : isCert ? (
                        <Award className="h-[18px] w-[18px]" aria-hidden="true" />
                      ) : isPdf ? (
                        <FileText className="h-[18px] w-[18px]" aria-hidden="true" />
                      ) : (
                        <ImageIcon className="h-[18px] w-[18px]" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {order.documentName}
                        </p>
                        <StatusBadge status={order.status} />
                      </div>
                      <p className="mt-1 truncate text-[11px] font-medium text-slate-400">
                        {order.orderNumber} · {describeOrderLine(order)} ·{' '}
                        {formatDateTime(order.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-3 pl-[52px] sm:justify-end sm:pl-0">
                    <span className="text-sm font-extrabold text-slate-900">
                      {formatMoney(order.pricing.total, order.pricing.currency || currency)}
                    </span>
                    <ArrowRight className="h-4 w-4 text-slate-300" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
