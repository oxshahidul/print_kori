import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle, ArrowUpRight, BadgePercent, Building2, Check, ChevronDown, Coins,
  Copy, Download, ExternalLink, Gift, LayoutGrid, ListOrdered, Loader2, LogOut, Menu,
  MonitorSmartphone, Printer, QrCode as QrIcon, RefreshCw, Rocket, Search, Settings2,
  Share2, Store, Wallet, X,
} from 'lucide-react';
import Logo from '../components/Logo';
import QrCodeImage from '../components/QrCodeImage';
import { cloudApi, formatTaka, getOwnerToken, ORDER_STATUS_BN, ORDER_TYPE_BN, setOwnerToken } from '../lib/cloudApi';
import { parsePaymentModes, togglePaymentMode } from '../lib/paymentModes';

let audioCtx = null;
function beep() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
    o.frequency.value = 880; g.gain.value = 0.07;
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + 0.25);
  } catch { /* ignored */ }
}

const PLATFORM_BKASH = import.meta.env.VITE_PLATFORM_BKASH || '01XXX-XXXXXX';
const PENDING_STATUSES = ['CASH_PENDING', 'PAYMENT_CLAIMED', 'PAYMENT_PENDING', 'QUEUED', 'PRINTING'];
const PLANS = [
  { months: 1, discount: 0, label: '১ মাস' },
  { months: 3, discount: 0.05, label: '৩ মাস' },
  { months: 6, discount: 0.10, label: '৬ মাস' },
  { months: 12, discount: 0.15, label: '১২ মাস' },
];

function StatusBadge({ status }) {
  const map = {
    CASH_PENDING: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20',
    PAYMENT_CLAIMED: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20',
    PAYMENT_PENDING: 'bg-pink-50 text-pink-700 ring-1 ring-inset ring-pink-600/20',
    QUEUED: 'bg-sky-50 text-[#0369A1] ring-1 ring-inset ring-sky-600/20',
    PRINTING: 'bg-zinc-900 text-white',
    PRINTED: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
    FAILED: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
    REJECTED: 'bg-zinc-100 text-zinc-600 ring-1 ring-inset ring-zinc-500/15',
    CANCELLED: 'bg-zinc-100 text-zinc-600 ring-1 ring-inset ring-zinc-500/15',
  };
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${map[status] || 'bg-zinc-100 text-zinc-600'}`}>
      {ORDER_STATUS_BN[status] || status}
    </span>
  );
}

function SectionHead({ title, subtitle, action }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-bengali-head text-2xl font-semibold tracking-tight text-zinc-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-zinc-500">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [shop, setShop] = useState(null);
  const [email, setEmail] = useState('');
  const [tab, setTab] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [orders, setOrders] = useState([]);
  const [devices, setDevices] = useState([]);
  const [printers, setPrinters] = useState([]);
  const [claims, setClaims] = useState([]);
  const [referral, setReferral] = useState(null);
  const [pairCode, setPairCode] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const [orderTab, setOrderTab] = useState('pending');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(() => new Set());

  const [settingsTab, setSettingsTab] = useState('info');
  const [form, setForm] = useState(null);
  const [planMonths, setPlanMonths] = useState(1);
  const [bill, setBill] = useState({ tranxId: '', senderNumber: '' });
  const [qrDone, setQrDone] = useState(false);

  const seenIds = useRef(new Set());
  const firstLoad = useRef(true);

  const loadAll = useCallback(async () => {
    try {
      const [o, d] = await Promise.all([cloudApi.ownerOrders(), cloudApi.devices()]);
      const list = o.orders || [];
      if (!firstLoad.current) {
        const fresh = list.filter((x) => !seenIds.current.has(x.id) && ['CASH_PENDING', 'PAYMENT_CLAIMED', 'PAYMENT_PENDING'].includes(x.status));
        if (fresh.length) beep();
      }
      firstLoad.current = false;
      seenIds.current = new Set(list.map((x) => x.id));
      setOrders(list); setDevices(d.devices || []); setPrinters(d.printers || []);
    } catch { /* keep last */ }
  }, []);

  const loadBilling = useCallback(async () => {
    try {
      const [s, r] = await Promise.all([cloudApi.subscription(), cloudApi.referral()]);
      setClaims(s.claims || []); setReferral(r);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (!getOwnerToken()) { navigate('/login', { replace: true }); return; }
    try { setQrDone(localStorage.getItem('printkori_qr_done') === '1'); } catch { /* ignore */ }
    cloudApi.me()
      .then((r) => {
        setShop(r.shop); setEmail(r.user.email);
        setForm({
          name: r.shop.name, address: r.shop.address || '', phone: r.shop.phone || '',
          bkashNumber: r.shop.bkashNumber || '', paymentModes: parsePaymentModes(r.shop.paymentModes ?? r.shop.paymentMode),
          bkashAutoPrint: r.shop.bkashAutoPrint !== false, autoPrint: r.shop.autoPrint !== false,
          pricing: { ...(r.shop.pricing || {}) },
        });
      })
      .catch(() => navigate('/login', { replace: true }));
  }, [navigate]);

  useEffect(() => {
    if (!shop) return;
    loadAll(); loadBilling();
    const t = setInterval(loadAll, 3000);
    return () => clearInterval(t);
  }, [shop, loadAll, loadBilling]);

  async function act(order, action) {
    setBusy(true); setMsg('');
    try {
      if (action === 'approve') await cloudApi.approveOrder(order.id);
      else if (action === 'print') await cloudApi.releaseOrders([order.id]);
      else if (action === 'reject') await cloudApi.rejectOrder(order.id);
      else await cloudApi.cancelOrder(order.id);
      await loadAll();
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  }

  async function bulkPrint() {
    setBusy(true); setMsg('');
    try { await cloudApi.releaseOrders([...selected]); setSelected(new Set()); await loadAll(); }
    catch (e) { setMsg(e.message); } finally { setBusy(false); }
  }
  async function bulkCancel() {
    setBusy(true); setMsg('');
    try {
      for (const oid of selected) await cloudApi.cancelOrder(oid).catch(() => {});
      setSelected(new Set()); await loadAll();
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  }

  async function toggleAutoPrint() {
    const next = !(form?.autoPrint !== false);
    setBusy(true);
    try {
      const r = await cloudApi.updateShop({ autoPrint: next });
      setShop(r.shop); setForm((f) => ({ ...f, autoPrint: next }));
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  }

  async function genPairCode() {
    setMsg('');
    try { setPairCode(await cloudApi.pairingCode()); }
    catch (e) { setMsg(e.message); }
  }

  async function togglePrinter(pr, patch) {
    try { await cloudApi.updatePrinter(pr.id, patch); await loadAll(); }
    catch (e) { setMsg(e.message); }
  }

  async function saveSettings(e, payload) {
    e?.preventDefault();
    setBusy(true); setMsg('');
    try {
      const r = await cloudApi.updateShop(payload);
      setShop(r.shop); setMsg('সেভ হয়েছে ✓');
    } catch (err) { setMsg(err.message); } finally { setBusy(false); }
  }

  async function submitClaim(e) {
    e.preventDefault();
    setBusy(true); setMsg('');
    try {
      await cloudApi.claimSubscription({ months: planMonths, tranxId: bill.tranxId.trim(), senderNumber: bill.senderNumber.trim() });
      setBill({ tranxId: '', senderNumber: '' }); setMsg('পেমেন্ট জমা হয়েছে — যাচাই করে মেয়াদ বাড়ানো হবে ✓');
      await loadBilling();
    } catch (err) { setMsg(err.message); } finally { setBusy(false); }
  }

  function printPoster() {
    document.body.classList.add('printing-poster');
    const cleanup = () => document.body.classList.remove('printing-poster');
    window.addEventListener('afterprint', cleanup, { once: true });
    // Let styles/layout settle, then print; afterprint cleans up when the
    // dialog closes (with a delayed fallback for browsers that return early).
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1500);
    }, 80);
  }
  function copyText(text, note = 'Copy হয়েছে ✓') {
    navigator.clipboard?.writeText(text).then(() => setMsg(note)).catch(() => setMsg(text));
  }

  if (!shop || !form) {
    return <div className="grid min-h-dvh place-items-center bg-[#F6F5F1]"><Loader2 className="h-7 w-7 animate-spin text-zinc-700" /></div>;
  }

  const publicUrl = `${window.location.origin}/s/${shop.slug}`;
  const todayStr = new Date().toDateString();
  const todayOrders = orders.filter((o) => new Date(o.createdAt).toDateString() === todayStr);
  const todayRevenue = orders.filter((o) => o.status === 'PRINTED' && new Date(o.createdAt).toDateString() === todayStr).reduce((s, o) => s + (Number(o.total) || 0), 0);
  const enabledPrinters = printers.filter((p) => p.enabled);
  const cashDue = orders.filter((o) => o.paymentMethod === 'cash' && ['CASH_PENDING', 'QUEUED', 'PRINTING'].includes(o.status)).reduce((s, o) => s + (Number(o.total) || 0), 0);
  const pendingApproval = orders.filter((o) => ['CASH_PENDING', 'PAYMENT_CLAIMED', 'PAYMENT_PENDING'].includes(o.status));
  const trialDaysLeft = Math.max(0, Math.ceil((new Date(shop.trialEndsAt) - Date.now()) / 86400000));
  const plan = PLANS.find((p) => p.months === planMonths) || PLANS[0];
  const planAmount = Math.round(plan.months * 300 * (1 - plan.discount));

  const checklist = [
    { label: 'দোকানের কম্পিউটারে প্রিন্ট এজেন্ট ইন্সটল করে যুক্ত করুন', done: devices.length > 0, tab: 'devices' },
    { label: 'অন্তত একটি প্রিন্টার চালু করুন', done: enabledPrinters.length > 0, tab: 'devices' },
    { label: 'QR পোস্টার প্রিন্ট করে কাউন্টারে লাগান', done: qrDone, tab: 'qr' },
    { label: 'প্রথম টেস্ট অর্ডার দিন', done: orders.length > 0, tab: 'qr' },
  ];
  const doneCount = checklist.filter((c) => c.done).length;

  const NAV = [
    ['overview', 'সারসংক্ষেপ', LayoutGrid],
    ['orders', 'প্রিন্ট অর্ডার', ListOrdered, pendingApproval.length],
    ['devices', 'ডিভাইস', Printer],
    ['qr', 'QR ও লিংক', QrIcon],
    ['billing', 'বিল ও পেমেন্ট', Wallet],
    ['referral', 'রেফার করুন', Gift],
    ['settings', 'সেটিংস', Settings2],
  ];

  const filteredOrders = (() => {
    let list = orders;
    if (orderTab === 'pending') list = list.filter((o) => PENDING_STATUSES.includes(o.status));
    else if (orderTab === 'done') list = list.filter((o) => o.status === 'PRINTED' || o.status === 'FAILED');
    else list = list.filter((o) => ['REJECTED', 'CANCELLED'].includes(o.status));
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((o) => String(o.token).includes(q) || (o.customerName || '').toLowerCase().includes(q) || (o.mobile || '').includes(q) || o.fileName.toLowerCase().includes(q));
    }
    return list;
  })();

  function toggleSelect(oid) {
    setSelected((prev) => { const n = new Set(prev); if (n.has(oid)) n.delete(oid); else n.add(oid); return n; });
  }
  function toggleSelectAll() {
    if (selected.size === filteredOrders.length) setSelected(new Set());
    else setSelected(new Set(filteredOrders.map((o) => o.id)));
  }

  const inputCls = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-all duration-200 focus:border-[#0284C7] focus:ring-3 focus:ring-[#0284C7]/15';
  const cardCls = 'rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-shadow duration-200';
  const btnPrimaryCls = 'inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#0D9488] px-4 py-2.5 text-sm font-medium text-white shadow-sm shadow-sky-600/20 transition-all duration-200 ease-out hover:from-[#0369A1] hover:to-[#0F766E] hover:shadow-md hover:shadow-sky-600/25 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45';
  const btnSecondaryCls = 'inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-all duration-200 ease-out hover:border-sky-300 hover:bg-sky-50/70 hover:text-[#0369A1] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45';

  return (
    <div className="min-h-dvh bg-gradient-to-br from-[#F2F7FB] via-[#F6F8FB] to-[#EFF5F9] font-sans text-slate-900">
      {/* Mobile Drawer */}
      {sidebarOpen && <div className="fixed inset-0 z-40 bg-slate-950/35 backdrop-blur-[2px] transition-opacity duration-200 lg:hidden" onClick={() => setSidebarOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-slate-200 bg-white shadow-xl transition-transform duration-300 ease-out lg:hidden ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-14 items-center justify-between border-b border-slate-100 px-4">
          <Link to="/" onClick={() => setSidebarOpen(false)}><Logo /></Link>
          <button type="button" onClick={() => setSidebarOpen(false)} className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100" aria-label="Close menu">
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>
        <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
          <p className="truncate text-sm font-semibold text-slate-900">{shop.name}</p>
          <p className="mt-0.5 truncate text-xs text-slate-500">{email}</p>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Mobile dashboard">
          {NAV.map(([key, label, Icon, badge]) => (
            <button key={key} type="button" onClick={() => { setTab(key); setSidebarOpen(false); }}
              className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 ${tab === key ? 'bg-gradient-to-r from-[#0284C7] to-[#0D9488] text-white shadow-sm shadow-sky-600/20' : 'text-slate-600 hover:bg-sky-50 hover:text-[#0369A1]'}`}>
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} /> {label}
              {badge > 0 && <span className={`ml-auto grid h-5 min-w-5 place-items-center rounded-md px-1.5 text-[11px] font-semibold tabular-nums ${tab === key ? 'bg-white/20 text-white' : 'bg-[#0284C7] text-white'}`}>{badge}</span>}
            </button>
          ))}
          <div className="my-2 border-t border-slate-100" />
          <Link to="/" onClick={() => setSidebarOpen(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-sky-700 transition-colors hover:bg-sky-50">
            <Store className="h-4 w-4 shrink-0" strokeWidth={1.75} /> Studio Tools
          </Link>
        </nav>
        <div className="border-t border-slate-100 p-3">
          <button type="button" onClick={() => { setOwnerToken(''); navigate('/login', { replace: true }); }} className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-100">
            <LogOut className="h-4 w-4" strokeWidth={1.75} /> লগআউট
          </button>
        </div>
      </aside>

      {/* Top Command Workbench Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 border-t-2 border-t-[#0284C7] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={() => setSidebarOpen(true)} className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-sky-50 hover:text-[#0284C7] lg:hidden" aria-label="Menu">
              <Menu className="h-5 w-5" strokeWidth={1.75} />
            </button>
            <Link to="/" className="shrink-0"><Logo /></Link>
            <span className="hidden h-5 w-px bg-slate-200 sm:block" />
            <div className="hidden min-w-0 items-center gap-2 sm:flex">
              <span className="truncate text-sm font-semibold text-slate-900">{shop.name}</span>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums ${enabledPrinters.length > 0 ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20' : 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${enabledPrinters.length > 0 ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                {enabledPrinters.length}/{printers.length} প্রিন্টার
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-medium tabular-nums text-[#0369A1] sm:inline-flex">
              ট্রায়াল: {trialDaysLeft} দিন বাকি
            </span>
            <Link to="/" className="hidden items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-1.5 text-xs font-medium text-[#0369A1] transition-all duration-200 hover:bg-sky-100 active:scale-[0.98] sm:inline-flex">
              <Store className="h-3.5 w-3.5" strokeWidth={1.75} /> Studio Tools
            </Link>
            <button type="button" onClick={loadAll} className="grid h-8 w-8 cursor-pointer place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-all duration-200 hover:border-sky-300 hover:bg-sky-50 hover:text-[#0284C7] active:scale-95" title="Refresh">
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
            <div className="hidden items-center gap-2 border-l border-slate-200 pl-2 sm:flex">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-[#0284C7] to-[#0D9488] text-[11px] font-semibold text-white shadow-xs" title={email}>
                {email.slice(0, 2).toUpperCase()}
              </span>
              <button type="button" title="Logout" onClick={() => { setOwnerToken(''); navigate('/login', { replace: true }); }} className="grid h-8 w-8 cursor-pointer place-items-center rounded-xl text-slate-400 transition-colors duration-200 hover:bg-rose-50 hover:text-rose-600">
                <LogOut className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </div>

        {/* Desktop Horizontal Tab Strip */}
        <div className="hidden border-t border-slate-100 bg-slate-50/70 lg:block">
          <nav className="mx-auto flex max-w-7xl items-center gap-1 px-4 py-1.5 sm:px-6" aria-label="Dashboard">
            {NAV.map(([key, label, Icon, badge]) => (
              <button key={key} type="button" onClick={() => setTab(key)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-1.5 text-[13px] font-medium transition-all duration-200 ease-out ${tab === key ? 'bg-gradient-to-r from-[#0284C7] to-[#0D9488] text-white shadow-sm shadow-sky-600/20' : 'text-slate-600 hover:bg-sky-50 hover:text-[#0369A1]'}`}>
                <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                {label}
                {badge > 0 && (
                  <span className={`grid h-4 min-w-4 place-items-center rounded px-1 text-[10px] font-semibold tabular-nums ${tab === key ? 'bg-white/20 text-white' : 'bg-[#0284C7] text-white'}`}>
                    {badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {msg && (
          <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
            <span>{msg}</span>
            <button type="button" onClick={() => setMsg('')} className="rounded p-0.5 text-amber-700 hover:bg-amber-100" aria-label="Dismiss"><X className="h-4 w-4" /></button>
          </div>
        )}

        {tab === 'overview' && (
          <section className="space-y-6">
            <SectionHead
              title="সারসংক্ষেপ"
              subtitle={`${shop.name} · আজকের অর্ডার, আয় এবং প্রিন্টারের অবস্থা`}
              action={
                <>
                  <Link to={`/s/${shop.slug}`} className={btnSecondaryCls}>
                    <ExternalLink className="h-4 w-4" strokeWidth={1.75} /> কাউন্টার অর্ডার
                  </Link>
                  <button type="button" onClick={() => setTab('qr')} className={btnSecondaryCls}>
                    <QrIcon className="h-4 w-4" strokeWidth={1.75} /> QR পোস্টার
                  </button>
                  <button type="button" onClick={() => setTab('devices')} className={btnPrimaryCls}>
                    <Printer className="h-4 w-4" strokeWidth={1.75} /> ডিভাইস ও প্রিন্টার
                  </button>
                </>
              }
            />

            {/* Compact Horizontal Setup Stepper (only when incomplete) */}
            {doneCount < 4 && (
              <div className={`${cardCls} p-4 sm:p-5`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-7 w-7 place-items-center rounded-lg bg-sky-50 text-[#0369A1]">
                      <Rocket className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-zinc-900">শুরু করার ধাপ ({doneCount}/৪ সম্পন্ন)</p>
                      <p className="text-xs text-zinc-500">অর্ডার নেওয়া শুরু করতে নিচের ধাপগুলো শেষ করুন</p>
                    </div>
                  </div>
                  <div className="h-2 w-36 overflow-hidden rounded-full bg-zinc-100">
                    <div className="h-full rounded-full bg-[#0369A1] transition-[width] duration-300" style={{ width: `${(doneCount / 4) * 100}%` }} />
                  </div>
                </div>
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {checklist.map((c, i) => (
                    <button key={c.label} type="button" onClick={() => setTab(c.tab)}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left text-xs font-medium transition-colors ${c.done ? 'border-zinc-100 bg-zinc-50/70 text-zinc-400' : 'border-zinc-200 bg-white text-zinc-700 hover:border-[#0369A1]/40 hover:bg-sky-50/30'}`}>
                      {c.done
                        ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" strokeWidth={2} />
                        : <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border border-zinc-300 text-[10px] font-semibold tabular-nums text-zinc-500">{i + 1}</span>}
                      <span className={c.done ? 'line-through' : ''}>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Connected 4-Cell Metric Ledger */}
            <div className="grid grid-cols-2 divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:grid-cols-4 lg:divide-x lg:divide-y-0">
              {[
                [ListOrdered, 'bg-sky-100 text-[#0284C7]', 'আজকের অর্ডার', String(todayOrders.length), 'আজ জমা হয়েছে'],
                [ArrowUpRight, 'bg-emerald-100 text-emerald-600', 'আজকের আয়', formatTaka(todayRevenue), 'সম্পন্ন প্রিন্ট থেকে'],
                [Printer, 'bg-violet-100 text-violet-600', 'অনলাইন প্রিন্টার', `${enabledPrinters.length} / ${printers.length}`, 'সক্রিয় প্রিন্টার'],
                [Wallet, 'bg-amber-100 text-amber-600', 'আজ ক্যাশে নিতে হবে', formatTaka(cashDue), 'বাকি ক্যাশ সংগ্রহ'],
              ].map(([Icon, iconCls, label, value, hint]) => (
                <div key={label} className="p-4 transition-colors duration-200 hover:bg-slate-50/70 sm:p-5">
                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                    <span>{label}</span>
                    <span className={`grid h-7 w-7 place-items-center rounded-lg ${iconCls}`}>
                      <Icon className="h-3.5 w-3.5" strokeWidth={2} />
                    </span>
                  </div>
                  <p className="font-bengali-head mt-2.5 text-2xl font-semibold leading-none tabular-nums text-slate-900 sm:text-[28px]">{value}</p>
                  <p className="mt-1.5 text-xs text-slate-400">{hint}</p>
                </div>
              ))}
            </div>

            {/* 2-Column Workspace */}
            <div className="grid gap-5 lg:grid-cols-[1.65fr_1fr]">
              <div className={`${cardCls} p-5`}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-semibold text-zinc-900">সাম্প্রতিক অর্ডার</h2>
                    <p className="mt-0.5 text-xs text-zinc-500">সর্বশেষ ৬টি প্রিন্ট অর্ডার</p>
                  </div>
                  <button type="button" onClick={() => setTab('orders')} className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">সব দেখুন</button>
                </div>
                {orders.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 py-12 text-center">
                    <p className="text-sm font-medium text-zinc-500">এখনো কোনো অর্ডার নেই</p>
                    <p className="mt-1 text-xs text-zinc-400">QR পোস্টার কাউন্টারে লাগিয়ে প্রথম অর্ডার নিন।</p>
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead><tr className="border-b border-zinc-100 text-xs font-medium text-zinc-400">
                        <th className="pb-2.5 pr-3">টোকেন</th><th className="pb-2.5 pr-3">ফাইল</th><th className="pb-2.5 pr-3">মূল্য</th><th className="pb-2.5 pr-3">অবস্থা</th><th className="pb-2.5 text-right" />
                      </tr></thead>
                      <tbody>
                        {orders.slice(0, 6).map((o) => {
                          const needsApprove = ['CASH_PENDING', 'PAYMENT_CLAIMED'].includes(o.status);
                          const canPrint = PENDING_STATUSES.includes(o.status) && o.status !== 'PRINTING' && o.status !== 'PAYMENT_PENDING';
                          return (
                            <tr key={o.id} className="border-b border-zinc-100/80 last:border-0 hover:bg-zinc-50/60">
                              <td className="py-3 pr-3 font-mono text-xs font-semibold tabular-nums text-[#0369A1]">#{o.token}</td>
                              <td className="max-w-[180px] py-3 pr-3">
                                <p className="truncate font-medium text-zinc-900">{o.fileName}</p>
                                <p className="text-xs text-zinc-400">{ORDER_TYPE_BN[o.orderType] || 'ডকুমেন্ট'} · {o.colorMode === 'color' ? 'রঙিন' : 'সাদা-কালো'}</p>
                              </td>
                              <td className="py-3 pr-3 font-semibold tabular-nums text-zinc-900">{formatTaka(o.total)}</td>
                              <td className="py-3 pr-3"><StatusBadge status={o.status} /></td>
                              <td className="py-3 text-right">
                                {(needsApprove || canPrint) && (
                                  <button type="button" disabled={busy} onClick={() => act(o, needsApprove && !canPrint ? 'approve' : 'print')} className="cursor-pointer rounded-lg bg-[#0284C7] px-2.5 py-1 text-xs font-medium text-white transition-all duration-200 hover:bg-[#0369A1] active:scale-[0.97] disabled:opacity-40">
                                    {needsApprove ? 'Approve' : 'Print'}
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Counter & Printer Pulse Card */}
              <div className="space-y-4">
                <div className={`${cardCls} p-5`}>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[15px] font-semibold text-zinc-900">কাউন্টার কন্ট্রোল</h2>
                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${enabledPrinters.length > 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                      <span className={`h-2 w-2 rounded-full ${enabledPrinters.length > 0 ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                      {enabledPrinters.length > 0 ? 'সক্রিয়' : 'অফলাইন'}
                    </span>
                  </div>

                  <div className="mt-4 flex items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-3">
                    <div>
                      <p className="text-sm font-medium text-zinc-900">অটো প্রিন্ট</p>
                      <p className="text-xs text-zinc-500">{form.autoPrint ? 'পেমেন্ট পেলেই প্রিন্ট হবে' : 'ম্যানুয়াল Print চাপতে হবে'}</p>
                    </div>
                    <button type="button" onClick={toggleAutoPrint} disabled={busy} aria-pressed={form.autoPrint}
                      className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${form.autoPrint ? 'bg-emerald-600' : 'bg-zinc-300'}`}>
                      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${form.autoPrint ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
                    </button>
                  </div>

                  <div className="mt-3 rounded-xl border border-zinc-200/80 p-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-500">দোকানের অর্ডার লিংক</span>
                      <button type="button" onClick={() => copyText(publicUrl, 'লিংক copy হয়েছে ✓')} className="inline-flex items-center gap-1 font-medium text-[#0369A1] hover:underline">
                        <Copy className="h-3 w-3" /> কপি
                      </button>
                    </div>
                    <p className="mt-1 truncate font-mono text-xs text-zinc-700">{publicUrl}</p>
                  </div>

                  <div className="mt-3 flex gap-2">
                    <button type="button" onClick={() => setTab('devices')} className={`${btnSecondaryCls} flex-1 text-xs`}>
                      ডিভাইস ({devices.length})
                    </button>
                    <Link to="/" className={`${btnSecondaryCls} flex-1 text-xs`}>
                      Studio Tools
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {tab === 'orders' && (
          <section className="space-y-5">
            <SectionHead
              title="প্রিন্ট অর্ডার"
              subtitle="ফাইল বাছাই করে Print চাপুন। আপনি না চাপলে ক্যাশ অর্ডার প্রিন্ট হবে না — বিকাশ অর্ডার auto-print চালু থাকলে নিজে থেকেই হবে।"
              action={
                <>
                  <button type="button" onClick={toggleAutoPrint} disabled={busy} className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-white py-1.5 pl-3 pr-1.5 text-xs font-medium text-zinc-700" aria-pressed={form.autoPrint}>
                    অটো প্রিন্ট <span className={form.autoPrint ? 'text-emerald-700' : 'text-zinc-400'}>{form.autoPrint ? 'চালু' : 'বন্ধ'}</span>
                    <span className={`relative h-6 w-11 rounded-full transition-colors ${form.autoPrint ? 'bg-emerald-600' : 'bg-zinc-300'}`}>
                      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${form.autoPrint ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
                    </span>
                  </button>
                  <Link to={`/s/${shop.slug}`} className={btnSecondaryCls}>
                    <Printer className="h-4 w-4" strokeWidth={1.75} /> কাউন্টার অর্ডার
                  </Link>
                </>
              }
            />

            {enabledPrinters.length === 0 && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-100 text-amber-700"><AlertTriangle className="h-5 w-5" strokeWidth={1.75} /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-amber-900">কোনো প্রিন্টার চালু নেই</p>
                  <p className="text-xs text-amber-800">প্রিন্ট করতে দোকানের কম্পিউটার ও প্রিন্টার চালু করুন।</p>
                </div>
                <button type="button" onClick={() => setTab('devices')} className={btnSecondaryCls}>ডিভাইস দেখুন</button>
              </div>
            )}

            <div className={`${cardCls} overflow-hidden`}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3 sm:px-5">
                <div className="inline-flex rounded-xl bg-zinc-100 p-1">
                  {[
                    ['pending', 'প্রিন্ট বাকি', orders.filter((o) => PENDING_STATUSES.includes(o.status)).length],
                    ['done', 'সম্পন্ন', null],
                    ['cancelled', 'বাতিল', null],
                  ].map(([key, label, count]) => (
                    <button key={key} type="button" onClick={() => { setOrderTab(key); setSelected(new Set()); }}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 ${orderTab === key ? 'bg-gradient-to-r from-[#0284C7] to-[#0D9488] text-white shadow-xs' : 'text-slate-600 hover:bg-sky-50 hover:text-[#0369A1]'}`}>
                      {label}
                      {count > 0 && <span className="rounded bg-[#0369A1] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">{count}</span>}
                    </button>
                  ))}
                </div>

                <label className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" strokeWidth={1.75} />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="টোকেন, নাম বা ফোন" className={`${inputCls} py-2 pl-9`} />
                </label>
              </div>

              {orderTab === 'pending' && (
                <div className="flex flex-wrap items-center gap-2.5 border-b border-zinc-100 bg-zinc-50/70 px-4 py-2.5 sm:px-5">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700">
                    <input type="checkbox" className="h-4 w-4 rounded accent-zinc-900" checked={filteredOrders.length > 0 && selected.size === filteredOrders.length} onChange={toggleSelectAll} />
                    সব বাছাই করুন (<span className="tabular-nums">{selected.size}</span>)
                  </label>
                  <span className="ml-auto flex gap-2">
                    <button type="button" disabled={busy || !selected.size} onClick={bulkCancel} className="cursor-pointer rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 transition-all duration-200 hover:bg-rose-100 active:scale-[0.97] disabled:opacity-40">বাতিল</button>
                    <button type="button" disabled={busy || !selected.size} onClick={bulkPrint} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#0284C7] to-[#0D9488] px-3.5 py-1.5 text-xs font-medium text-white shadow-xs transition-all duration-200 hover:from-[#0369A1] hover:to-[#0F766E] active:scale-[0.97] disabled:opacity-40">
                      <Printer className="h-3.5 w-3.5" strokeWidth={1.75} /> Print
                    </button>
                  </span>
                </div>
              )}

              <div className="px-4 sm:px-5">
                {filteredOrders.length === 0 ? (
                  <p className="py-14 text-center text-sm text-zinc-400">এই তালিকায় কোনো অর্ডার নেই।</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-sm">
                      <thead><tr className="border-b border-zinc-100 text-xs font-medium text-zinc-400">
                        {orderTab === 'pending' && <th className="w-8 py-3" />}
                        <th className="py-3 pr-3">টোকেন</th><th className="py-3 pr-3">ফাইল</th><th className="py-3 pr-3">পেমেন্ট</th><th className="py-3">অবস্থা</th><th className="w-32 py-3 text-right" />
                      </tr></thead>
                      <tbody>
                        {filteredOrders.map((o) => {
                          const needsApprove = ['CASH_PENDING', 'PAYMENT_CLAIMED'].includes(o.status);
                          const canPrint = PENDING_STATUSES.includes(o.status) && o.status !== 'PRINTING' && o.status !== 'PAYMENT_PENDING';
                          return (
                            <tr key={o.id} className="border-b border-zinc-100/80 align-top last:border-0 hover:bg-zinc-50/60">
                              {orderTab === 'pending' && (
                                <td className="py-3.5 pr-2"><input type="checkbox" className="h-4 w-4 rounded accent-zinc-900" checked={selected.has(o.id)} onChange={() => toggleSelect(o.id)} aria-label={`Select order ${o.token}`} /></td>
                              )}
                              <td className="whitespace-nowrap py-3.5 pr-3 font-mono text-xs font-semibold tabular-nums text-[#0369A1]">#{o.token}</td>
                              <td className="py-3.5 pr-3">
                                <p className="max-w-[260px] truncate font-medium text-zinc-900">{o.fileName}</p>
                                <p className="mt-0.5 text-xs text-zinc-500">
                                  {ORDER_TYPE_BN[o.orderType] || 'ডকুমেন্ট'} · {o.paperSize} · {o.pages} পৃষ্ঠা × {o.copies} কপি · {o.colorMode === 'color' ? 'রঙিন' : 'সাদা-কালো'}{o.customerName ? ` · ${o.customerName}` : ''}{o.mobile ? ` · ${o.mobile}` : ''}
                                </p>
                              </td>
                              <td className="whitespace-nowrap py-3.5 pr-3">
                                <p className="font-semibold tabular-nums text-zinc-900">{formatTaka(o.total)}</p>
                                <p className="mt-0.5 text-xs text-zinc-400">{o.paymentMethod === 'bkash' ? 'বিকাশ' : 'ক্যাশ'}{o.tranxId ? ` · ${o.tranxId}` : ''}</p>
                              </td>
                              <td className="whitespace-nowrap py-3.5">
                                <StatusBadge status={o.status} />
                                <p className="mt-1 text-xs text-zinc-400">{new Date(o.createdAt).toLocaleString('bn-BD', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>
                                {o.queuePosition != null && o.status === 'QUEUED' && <p className="text-xs font-medium tabular-nums text-[#0369A1]">কিউতে {o.queuePosition + 1} নম্বরে</p>}
                              </td>
                              <td className="whitespace-nowrap py-3.5 text-right">
                                {orderTab === 'pending' && (
                                  <span className="inline-flex items-center gap-1.5">
                                    {(needsApprove || canPrint) && (
                                      <button type="button" disabled={busy} onClick={() => act(o, needsApprove && !canPrint ? 'approve' : 'print')} className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-gradient-to-r from-[#0284C7] to-[#0D9488] px-3 py-1.5 text-xs font-medium text-white shadow-xs transition-all duration-200 hover:from-[#0369A1] hover:to-[#0F766E] active:scale-[0.97] disabled:opacity-40">
                                        <Printer className="h-3.5 w-3.5" strokeWidth={1.75} /> {needsApprove ? 'Approve & Print' : 'Print'}
                                      </button>
                                    )}
                                    <details className="relative inline-block text-left">
                                      <summary className="grid h-8 w-8 cursor-pointer list-none place-items-center rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-500 hover:bg-zinc-50 [&::-webkit-details-marker]:hidden">•••</summary>
                                      <span className="absolute right-0 z-20 mt-1 block w-40 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg">
                                        {needsApprove && <button type="button" onClick={() => act(o, 'approve')} className="block w-full rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-800 hover:bg-zinc-50">Approve (Print ছাড়া)</button>}
                                        <button type="button" onClick={() => act(o, 'reject')} className="block w-full rounded-lg px-2.5 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50">Reject / মুছুন</button>
                                        <button type="button" onClick={() => act(o, 'cancel')} className="block w-full rounded-lg px-2.5 py-2 text-left text-xs font-medium text-zinc-600 hover:bg-zinc-50">Cancel</button>
                                      </span>
                                    </details>
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {tab === 'devices' && (
          <section className="space-y-6">
            <SectionHead
              title="ডিভাইস ও প্রিন্টার"
              subtitle="দোকানের কম্পিউটার ও প্রিন্টার/ফটোকপি মেশিন যুক্ত করুন।"
              action={
                <>
                  <a href="/api/agent/download" download="PrintKori-Agent.exe" className={btnSecondaryCls}>
                    <Download className="h-4 w-4" strokeWidth={1.75} /> এজেন্ট ডাউনলোড
                  </a>
                  <button type="button" onClick={genPairCode} className={btnPrimaryCls}>
                    + কম্পিউটার যুক্ত করুন
                  </button>
                </>
              }
            />

            <div className="grid grid-cols-3 divide-x divide-zinc-200/80 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white">
              {[
                ['মোট ডিভাইস', String(devices.length)],
                ['এখন অনলাইন', String(devices.filter((d) => Date.now() - new Date(d.lastSeenAt).getTime() < 90000).length)],
                ['চালু প্রিন্টার', `${printers.filter((p) => p.enabled).length} / ${printers.length}`],
              ].map(([label, value]) => (
                <div key={label} className="p-4 text-center sm:p-5">
                  <p className="font-bengali-head text-2xl font-semibold leading-none tabular-nums text-zinc-900">{value}</p>
                  <p className="mt-1.5 text-xs text-zinc-500">{label}</p>
                </div>
              ))}
            </div>

            {pairCode && (
              <div className="rounded-2xl border border-dashed border-[#0369A1]/40 bg-white p-5">
                <p className="text-sm font-semibold text-zinc-900">Pairing code: <span className="font-mono text-2xl tracking-[0.22em] tabular-nums text-[#0369A1]">{pairCode.code}</span></p>
                <p className="mt-1 text-xs text-zinc-500">মেয়াদ {new Date(pairCode.expiresAt).toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' })} পর্যন্ত। Agent কম্পিউটারে চালান:</p>
                <pre className="mt-3 overflow-x-auto rounded-xl bg-zinc-900 p-4 text-xs leading-relaxed text-zinc-100">{`node printkori-agent.mjs --server ${window.location.origin} --code ${pairCode.code}`}</pre>
                <p className="mt-2 text-xs text-zinc-400">Printer-less test চললে শেষে `--dry-run` যোগ করুন।</p>
              </div>
            )}

            {devices.length === 0 ? (
              <div className={`${cardCls} px-6 py-16 text-center`}>
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-zinc-100 text-zinc-500"><MonitorSmartphone className="h-6 w-6" strokeWidth={1.75} /></span>
                <h2 className="font-bengali-head mt-4 text-lg font-semibold text-zinc-900">এখনো কোনো কম্পিউটার যুক্ত হয়নি</h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-zinc-500">
                  যে কম্পিউটারে আপনার প্রিন্টারগুলো ইনস্টল করা আছে, সেখানে প্রিন্ট এজেন্ট ইন্সটল করুন। তারপর "কম্পিউটার যুক্ত করুন" চাপে কোডটি এজেন্টে দিন।
                </p>
                <button type="button" onClick={genPairCode} className={`${btnPrimaryCls} mt-5`}>+ কম্পিউটার যুক্ত করুন</button>
              </div>
            ) : (
              <div className="space-y-4">
                {devices.map((d) => (
                  <div key={d.id} className={`${cardCls} p-5`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-2 text-sm font-semibold text-zinc-900"><MonitorSmartphone className="h-4 w-4 text-[#0369A1]" strokeWidth={1.75} /> {d.name}</p>
                      <span className="text-xs text-zinc-400">সর্বশেষ heartbeat: {new Date(d.lastSeenAt).toLocaleString('bn-BD')}</span>
                    </div>
                    <ul className="mt-3 space-y-2">
                      {printers.filter((p) => p.deviceId === d.id).map((pr) => (
                        <li key={pr.id} className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5">
                          <div>
                            <p className="text-sm font-medium text-zinc-900">{pr.name}</p>
                            <p className="text-xs text-zinc-400">{pr.driver || 'Printer'}{pr.offline ? ' · offline' : ''}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button type="button" onClick={() => togglePrinter(pr, { isColor: !pr.isColor })} className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${pr.isColor ? 'border-pink-200 bg-pink-50 text-pink-700' : 'border-zinc-200 bg-white text-zinc-600'}`}>
                              {pr.isColor ? 'রঙিন' : 'সাদা-কালো'}
                            </button>
                            <button type="button" onClick={() => togglePrinter(pr, { enabled: !pr.enabled })} className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${pr.enabled ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-zinc-200 bg-white text-zinc-500'}`}>
                              <span className={`h-1.5 w-1.5 rounded-full ${pr.enabled ? 'bg-white' : 'bg-zinc-300'}`} /> {pr.enabled ? 'ON' : 'OFF'}
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'qr' && (
          <section className="space-y-6">
            <SectionHead
              title="QR কোড ও লিংক"
              subtitle="পোস্টার প্রিন্ট করে কাউন্টারে লাগান, অথবা লিংক শেয়ার করুন।"
              action={
                <>
                  <button type="button" onClick={() => copyText(publicUrl, 'লিংক copy হয়েছে ✓')} className={btnSecondaryCls}><Share2 className="h-4 w-4" strokeWidth={1.75} /> লিংক শেয়ার করুন</button>
                  <Link to={`/s/${shop.slug}`} className={btnSecondaryCls}><ExternalLink className="h-4 w-4" strokeWidth={1.75} /> লিংক খুলুন</Link>
                  <button type="button" onClick={printPoster} className={btnPrimaryCls}><Printer className="h-4 w-4" strokeWidth={1.75} /> পোস্টার প্রিন্ট করুন</button>
                </>
              }
            />

            <div className="grid items-start gap-6 lg:grid-cols-[auto_1fr]">
              <div id="qr-poster" className="mx-auto w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="bg-gradient-to-r from-[#0284C7] to-[#0D9488] px-5 py-4 text-center text-white">
                  <p className="font-bengali-head text-lg">স্ক্যান করুন, আপলোড করুন, প্রিন্ট নিন</p>
                </div>
                <div className="p-6 text-center">
                  <p className="font-bengali-head text-xl font-semibold text-slate-900">{shop.name}</p>
                  <div className="mx-auto mt-4 w-fit rounded-xl border-2 border-[#0284C7] p-2">
                    <QrCodeImage value={publicUrl} size={240} pixelWidth={720} className="block h-[240px] w-[240px]" />
                  </div>
                  <p className="mt-4 break-all text-xs text-zinc-400">{publicUrl}</p>
                  <p className="mt-2 text-xs font-medium text-zinc-600">PDF পাঠান · বিকাশ বা ক্যাশে পেমেন্ট করুন · টোকেন দেখিয়ে প্রিন্ট নিন</p>
                </div>
              </div>

              <div className={`${cardCls} space-y-4 p-5 sm:p-6`}>
                <div>
                  <h2 className="text-[15px] font-semibold text-zinc-900">কাউন্টার সেটআপ</h2>
                  <p className="mt-1 text-sm text-zinc-500">পোস্টারটি A4 কাগজে প্রিন্ট করে দোকানের কাউন্টারে রাখুন যাতে গ্রাহকরা স্ক্যান করে ফাইল পাঠাতে পারেন।</p>
                </div>
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
                  <p className="text-xs font-medium text-zinc-500">দোকানের অর্ডার লিংক</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-mono text-xs text-zinc-800">{publicUrl}</span>
                    <button type="button" onClick={() => copyText(publicUrl, 'লিংক copy হয়েছে ✓')} className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50">কপি</button>
                  </div>
                </div>
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm font-medium text-zinc-800 hover:bg-zinc-50">
                  <input type="checkbox" className="h-4 w-4 rounded accent-zinc-900" checked={qrDone} onChange={(e) => { setQrDone(e.target.checked); try { localStorage.setItem('printkori_qr_done', e.target.checked ? '1' : '0'); } catch { /* ignore */ } }} />
                  পোস্টার কাউন্টারে লাগানো হয়েছে
                </label>
              </div>
            </div>
          </section>
        )}

        {tab === 'billing' && (
          <section className="space-y-6">
            <SectionHead
              title="বিল ও পেমেন্ট"
              subtitle="সাবস্ক্রিপশনের মেয়াদ বাড়ান এবং আগের পেমেন্ট দেখুন।"
            />

            <div className="grid items-start gap-5 lg:grid-cols-[1.65fr_1fr]">
              <div className={`${cardCls} p-5 sm:p-6`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-[15px] font-semibold text-zinc-900">মেয়াদ বাড়ান</h2>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-sky-50 px-3 py-1 text-xs font-semibold tabular-nums text-[#0369A1]">
                    ফ্রি ট্রায়ালের আর {trialDaysLeft} দিন বাকি
                  </span>
                </div>

                <p className="mt-5 text-xs font-medium text-zinc-500">কত মাসের জন্য?</p>
                <div className="mt-2.5 grid gap-3 sm:grid-cols-4">
                  {PLANS.map((p) => {
                    const amt = Math.round(p.months * 300 * (1 - p.discount));
                    const active = planMonths === p.months;
                    return (
                      <button key={p.months} type="button" onClick={() => setPlanMonths(p.months)}
                        className={`relative cursor-pointer rounded-xl border px-3.5 py-3 text-left transition-all duration-200 ${active ? 'border-[#0284C7] bg-sky-50/60 shadow-xs' : 'border-slate-200 hover:border-sky-300'}`}>
                        <span className={`absolute right-2.5 top-2.5 grid h-4 w-4 place-items-center rounded-full border transition-colors ${active ? 'border-[#0284C7]' : 'border-slate-300'}`}>
                          {active && <span className="h-2 w-2 rounded-full bg-[#0284C7]" />}
                        </span>
                        <span className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900">{p.label}
                          {p.discount > 0 && <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">{Math.round(p.discount * 100)}% ছাড়</span>}
                        </span>
                        <span className="mt-1.5 block text-sm tabular-nums text-zinc-500">
                          {p.discount > 0 && <span className="mr-1.5 text-xs text-zinc-400 line-through">৳{p.months * 300}</span>}
                          <span className="text-base font-semibold text-zinc-900">৳{amt.toLocaleString('en-IN')}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                <p className="mt-6 text-xs font-medium text-zinc-500">কীভাবে পেমেন্ট করবেন?</p>
                <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 px-4 py-3.5">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#e2136e] text-sm font-bold text-white">b</span>
                  <div>
                    <p className="text-sm font-semibold text-zinc-900">বিকাশ (Send Money)</p>
                    <p className="text-xs text-zinc-500">আমাদের বিকাশ নম্বরে Send Money করে TranxID দিন</p>
                  </div>
                  <Check className="ml-auto h-5 w-5 text-zinc-900" strokeWidth={2} />
                </div>

                <form onSubmit={submitClaim} className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50/60 p-4">
                  <p className="text-sm font-medium text-zinc-900">
                    <span className="font-bengali-head text-lg font-semibold tabular-nums text-[#e2136e]">{formatTaka(planAmount)}</span> পাঠান এই নম্বরে (Send Money):{' '}
                    <button type="button" onClick={() => copyText(PLATFORM_BKASH, 'নম্বর copy হয়েছে ✓')} className="inline-flex items-center gap-1 font-mono font-semibold text-zinc-900 underline decoration-dotted underline-offset-2">{PLATFORM_BKASH} <Copy className="h-3.5 w-3.5 text-zinc-400" /></button>
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">Payment নয়, Send Money করুন। Reference-এ দোকানের নাম লিখুন। (Local setup: platform নম্বর `.env`-এ `VITE_PLATFORM_BKASH` দিয়ে বসানো হবে)</p>
                  <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
                    <div><label className="mb-1.5 block text-xs font-medium text-zinc-600" htmlFor="claimTranx">TranxID</label><input id="claimTranx" required className={inputCls} value={bill.tranxId} onChange={(e) => setBill({ ...bill, tranxId: e.target.value })} placeholder="যেমন 9AB7CDEF12" /></div>
                    <div><label className="mb-1.5 block text-xs font-medium text-zinc-600" htmlFor="claimSender">যে নম্বর থেকে পাঠিয়েছেন</label><input id="claimSender" className={inputCls} value={bill.senderNumber} onChange={(e) => setBill({ ...bill, senderNumber: e.target.value })} placeholder="01XXXXXXXXX" /></div>
                  </div>
                  <button type="submit" disabled={busy} className={`${btnPrimaryCls} mt-4`}>
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} পেমেন্ট জমা দিন
                  </button>
                </form>

                {claims.length > 0 && (
                  <div className="mt-5">
                    <h3 className="text-sm font-semibold text-zinc-900">আগের পেমেন্ট</h3>
                    <ul className="mt-2 space-y-2">
                      {claims.map((c) => (
                        <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5 text-xs font-medium tabular-nums text-zinc-800">
                          <span>{c.months} মাস · {formatTaka(c.amount)} · TranxID {c.tranxId}</span>
                          <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${c.status === 'PENDING' ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}>{c.status === 'PENDING' ? 'যাচাই বাকি' : c.status}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <div className={`${cardCls} p-5`}>
                  <h2 className="text-[15px] font-semibold text-zinc-900">সাবস্ক্রিপশন</h2>
                  <dl className="mt-4 space-y-2.5 text-sm">
                    <div className="flex justify-between"><dt className="text-zinc-500">ডিভাইস লিমিট</dt><dd className="font-semibold tabular-nums text-zinc-900">{devices.length}টি ব্যবহৃত</dd></div>
                    <div className="flex justify-between"><dt className="text-zinc-500">মাসিক ফি</dt><dd className="font-semibold tabular-nums text-zinc-900">৳300</dd></div>
                    <div className="flex justify-between"><dt className="text-zinc-500">রেফারেল বোনাস</dt><dd><button type="button" onClick={() => setTab('referral')} className="font-medium text-[#0369A1] underline underline-offset-2">রেফার করে ছাড় নিন</button></dd></div>
                    <div className="flex justify-between"><dt className="text-zinc-500">মেয়াদ আছে</dt><dd className="font-semibold text-zinc-900">{new Date(shop.trialEndsAt).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' })}</dd></div>
                  </dl>
                </div>
                <div className={`${cardCls} p-5`}>
                  <h2 className="text-[15px] font-semibold text-zinc-900">সাহায্য লাগবে?</h2>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-500">পেমেন্টে কোনো সমস্যা, কোডের মেয়াদ বা ডিভাইস লিমিট বাড়াতে চাইলে আমাদের WhatsApp-এ মেসেজ দিন।</p>
                </div>
              </div>
            </div>
          </section>
        )}

        {tab === 'referral' && referral && (
          <section className="space-y-6">
            <SectionHead
              title="রেফার করুন, ছাড় নিন"
              subtitle="অন্য দোকানকে PrintKori-তে আনুন, আপনার পরের বিলে ছাড় পান।"
            />

            <div className="grid divide-y divide-zinc-200/80 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              {[
                ['জমা বোনাস', formatTaka(referral.bonus)],
                ['মোট পেয়েছেন', formatTaka(0)],
                ['যুক্ত হওয়া দোকান', String(referral.referred.length)],
              ].map(([label, value]) => (
                <div key={label} className="p-4 sm:p-5">
                  <p className="text-xs font-medium text-zinc-500">{label}</p>
                  <p className="font-bengali-head mt-2 text-2xl font-semibold leading-none tabular-nums text-zinc-900">{value}</p>
                </div>
              ))}
            </div>

            <div className="grid items-start gap-5 lg:grid-cols-2">
              <div className={`${cardCls} p-5 sm:p-6`}>
                <h2 className="text-[15px] font-semibold text-zinc-900">আপনার লিংক ও কোড</h2>
                <p className="mt-1 text-xs text-zinc-500">লিংকে ঢুকে দোকান খুললে কোড নিজে থেকেই বসে যাবে।</p>
                <button type="button" onClick={() => copyText(referral.code, 'কোড copy হয়েছে ✓')} className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 py-4 font-mono text-2xl font-semibold tracking-[0.25em] text-zinc-900 transition-colors hover:border-[#0369A1]">
                  {referral.code} <Copy className="h-4 w-4 text-zinc-400" />
                </button>
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-zinc-200 px-3 py-2">
                  <span className="min-w-0 flex-1 truncate font-mono text-xs text-zinc-500">{`${window.location.origin}/r/${referral.code}`}</span>
                  <button type="button" onClick={() => copyText(`${window.location.origin}/r/${referral.code}`, 'রেফার লিংক copy হয়েছে ✓')} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"><Copy className="h-3.5 w-3.5" /> কপি</button>
                </div>
                <div className="mt-3.5 flex gap-2">
                  <a href={`https://wa.me/?text=${encodeURIComponent(`PrintKori দিয়ে QR প্রিন্ট শুরু করুন — আমার কোড ${referral.code}: ${window.location.origin}/r/${referral.code}`)}`} target="_blank" rel="noreferrer" className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700">WhatsApp-এ পাঠান</a>
                  <button type="button" onClick={() => copyText(`${window.location.origin}/r/${referral.code}`)} className={`${btnSecondaryCls} flex-1`}><Share2 className="h-4 w-4" strokeWidth={1.75} /> শেয়ার করুন</button>
                </div>
              </div>

              <div className={`${cardCls} p-5 sm:p-6`}>
                <h2 className="text-[15px] font-semibold text-zinc-900">কীভাবে কাজ করে</h2>
                <ol className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-600">
                  {[
                    'আপনার লিংক বা কোড অন্য প্রিন্ট বা ফটোকপি দোকানের মালিককে পাঠান।',
                    'তিনি আপনার কোড দিয়ে নতুন দোকান খুললে সাথে সাথে ৳300 বোনাস পাবেন।',
                    'তিনি প্রথমবার সাবস্ক্রিপশনের ফি দিলে আপনি পাবেন ৳300 বোনাস।',
                    'বোনাস আপনার পরের বিল থেকে নিজে থেকেই কমে যাবে। এক বিলে সর্বোচ্চ ৫০% ছাড়, বাকি বোনাস পরের বিলের জন্য জমা থাকবে।',
                  ].map((t, i) => (
                    <li key={t} className="flex gap-2.5">
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-zinc-900 text-[11px] font-semibold tabular-nums text-white">{['১', '২', '৩', '৪'][i]}</span>
                      <span>{t}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className={`${cardCls} p-5 sm:p-6`}>
              <h2 className="text-[15px] font-semibold text-zinc-900">আপনার আনা দোকান</h2>
              {referral.referred.length === 0 ? (
                <p className="py-8 text-center text-sm text-zinc-400">এখনো কেউ আপনার কোড দিয়ে যুক্ত হয়নি। লিংকটি শেয়ার করুন।</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {referral.referred.map((r) => (
                    <li key={r.id} className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5 text-sm font-medium text-zinc-900">
                      <span>{r.name}</span>
                      <span className="text-xs text-zinc-400">{new Date(r.createdAt).toLocaleDateString('bn-BD')}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {tab === 'settings' && (
          <section className="space-y-6">
            <SectionHead
              title="সেটিংস"
              subtitle="দোকানের তথ্য, প্রিন্টের দাম এবং পেমেন্ট পদ্ধতি।"
            />

            <div className="inline-flex rounded-xl border border-slate-200/90 bg-white p-1 shadow-xs">
              {[
                ['info', 'দোকানের তথ্য', Building2],
                ['pricing', 'প্রিন্টের দাম', BadgePercent],
                ['payment', 'পেমেন্ট', Wallet],
              ].map(([key, label, Icon]) => (
                <button key={key} type="button" onClick={() => setSettingsTab(key)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-all duration-200 ${settingsTab === key ? 'bg-gradient-to-r from-[#0284C7] to-[#0D9488] text-white shadow-xs' : 'text-slate-600 hover:bg-sky-50 hover:text-[#0369A1]'}`}>
                  <Icon className="h-3.5 w-3.5" strokeWidth={1.75} /> {label}
                </button>
              ))}
            </div>

            {settingsTab === 'info' && (
              <form onSubmit={(e) => saveSettings(e, { name: form.name, address: form.address, phone: form.phone })} className={`${cardCls} p-5 sm:p-6`}>
                <h2 className="text-[15px] font-semibold text-zinc-900">দোকানের তথ্য</h2>
                <p className="mt-1 text-xs text-zinc-500">গ্রাহকরা অর্ডার পেজে এই নাম, ঠিকানা ও ফোন নম্বর দেখবেন।</p>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div><label className="mb-1.5 block text-xs font-medium text-zinc-600" htmlFor="setName">দোকানের নাম</label><input id="setName" className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-zinc-600">দোকানের লিংক</span>
                    <input readOnly className={`${inputCls} bg-zinc-50 text-zinc-500`} value={`${window.location.origin}/s/${shop.slug}`} />
                  </div>
                  <div><label className="mb-1.5 block text-xs font-medium text-zinc-600" htmlFor="setAddr">ঠিকানা</label><input id="setAddr" className={inputCls} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
                  <div><label className="mb-1.5 block text-xs font-medium text-zinc-600" htmlFor="setPhone">ফোন নম্বর</label><input id="setPhone" className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
                </div>
                <button type="submit" disabled={busy} className={`${btnPrimaryCls} mt-5`}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" strokeWidth={1.75} />} Save
                </button>
              </form>
            )}

            {settingsTab === 'pricing' && (
              <form onSubmit={(e) => saveSettings(e, { pricing: form.pricing })} className={`${cardCls} p-5 sm:p-6`}>
                <h2 className="text-[15px] font-semibold text-zinc-900">প্রিন্টের দাম</h2>
                <p className="mt-1 text-xs text-zinc-500">প্রতি printed side এর দাম (৳)। Customer order page এ এই দামেই হিসাব হবে। Double-sided ছাড় {form.pricing?.duplexDiscount ?? 5}%।</p>
                <div className="mt-5 grid gap-4 sm:grid-cols-4">
                  {[
                    ['a4bw', 'A4 সাদা-কালো'], ['a4color', 'A4 রঙিন'], ['a3bw', 'A3 সাদা-কালো'], ['a3color', 'A3 রঙিন'],
                  ].map(([k, label]) => (
                    <div key={k}>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-600" htmlFor={`price-${k}`}>{label}</label>
                      <input id={`price-${k}`} type="number" min="0" step="0.5" className={`${inputCls} tabular-nums`} value={form.pricing?.[k] ?? ''}
                        onChange={(e) => setForm({ ...form, pricing: { ...form.pricing, [k]: e.target.value } })} />
                    </div>
                  ))}
                </div>
                <h3 className="font-bengali-head mt-7 text-[15px] font-semibold text-zinc-900">ছবি প্রিন্টের দাম (৳ / প্রতি প্রিন্ট)</h3>
                <p className="mt-1 text-xs text-zinc-500">Customer ছবি order এ এই দামেই হিসাব হবে। সার্টিফিকেট ডকুমেন্ট রেটে (A4/A3 × রঙিন/সাদা-কালো × কপি) হিসাব হয়।</p>
                <div className="mt-4 grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
                  {[
                    ['passportSheet', 'পাসপোর্ট শিট (4R)'], ['passportSheetA4', 'পাসপোর্ট শিট (A4)'],
                    ['stampSheet', 'স্ট্যাম্প শিট (4R)'], ['stampSheetA4', 'স্ট্যাম্প শিট (A4)'],
                    ['photoR4', '4R ছবি'], ['photoR5', '5R ছবি'], ['photoR6', '6R ছবি'],
                    ['photoR8', '8R ছবি'], ['photoA4', 'A4 ছবি'], ['photoA3', 'A3 ছবি'],
                  ].map(([k, label]) => (
                    <div key={k}>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-600" htmlFor={`price-${k}`}>{label}</label>
                      <input id={`price-${k}`} type="number" min="0" step="0.5" className={`${inputCls} tabular-nums`} value={form.pricing?.[k] ?? ''}
                        onChange={(e) => setForm({ ...form, pricing: { ...form.pricing, [k]: e.target.value } })} />
                    </div>
                  ))}
                </div>
                <button type="submit" disabled={busy} className={`${btnPrimaryCls} mt-5`}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" strokeWidth={1.75} />} Save
                </button>
              </form>
            )}

            {settingsTab === 'payment' && (
              <form onSubmit={(e) => saveSettings(e, { paymentModes: form.paymentModes, bkashNumber: form.bkashNumber, bkashAutoPrint: form.bkashAutoPrint, autoPrint: form.autoPrint })} className={`${cardCls} p-5 sm:p-6`}>
                <h2 className="text-[15px] font-semibold text-zinc-900">পেমেন্ট পদ্ধতি</h2>
                <p className="mt-1 text-xs text-zinc-500">একাধিক পদ্ধতি একসাথে চালু রাখতে পারেন — গ্রাহক order করার সময় যেকোনো একটা বেছে নেবে। কমপক্ষে একটা চালু থাকতে হবে।</p>
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  {[
                    ['cash', 'ক্যাশ', 'কাউন্টারে cash — admin approve লাগবে'],
                    ['bkash_number', 'বিকাশ নম্বর', 'মার্চেন্ট ছাড়া — TranxID flow'],
                    ['bkash_pg', 'বিকাশ মার্চেন্ট PG', 'Checkout callback এ auto-print'],
                  ].map(([v, l, d]) => (
                    <button key={v} type="button" onClick={() => setForm({ ...form, paymentModes: togglePaymentMode(form.paymentModes, v) })}
                      className={`cursor-pointer rounded-xl border px-3.5 py-3 text-left transition-all duration-200 ${form.paymentModes.includes(v) ? 'border-[#0284C7] bg-sky-50/60 shadow-xs' : 'border-slate-200 hover:border-sky-300'}`}>
                      <span className="block text-sm font-semibold text-zinc-900">{l}</span>
                      <span className="mt-0.5 block text-xs text-zinc-500">{d}</span>
                    </button>
                  ))}
                </div>
                {form.paymentModes.includes('bkash_number') && (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div><label className="mb-1.5 block text-xs font-medium text-zinc-600" htmlFor="setBkash">দোকানের বিকাশ নম্বর</label><input id="setBkash" className={inputCls} value={form.bkashNumber} onChange={(e) => setForm({ ...form, bkashNumber: e.target.value })} placeholder="01XXXXXXXXX" /></div>
                    <label className="mt-6 flex cursor-pointer items-center gap-2.5 text-sm font-medium text-zinc-700">
                      <input type="checkbox" className="h-4 w-4 rounded accent-zinc-900" checked={form.bkashAutoPrint} onChange={(e) => setForm({ ...form, bkashAutoPrint: e.target.checked })} />
                      নম্বরে বিকাশ পেলে অটো প্রিন্ট (TranxID যাচাই ছাড়া)
                    </label>
                  </div>
                )}
                <label className="mt-4 flex cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-3 text-sm font-medium text-zinc-700">
                  <input type="checkbox" className="h-4 w-4 rounded accent-zinc-900" checked={form.autoPrint} onChange={(e) => setForm({ ...form, autoPrint: e.target.checked })} />
                  অটো প্রিন্ট চালু রাখুন — বন্ধ থাকলে প্রতিটা order dashboard থেকে Print চেপে ছাড়তে হবে
                </label>
                <button type="submit" disabled={busy} className={`${btnPrimaryCls} mt-5`}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" strokeWidth={1.75} />} Save
                </button>
              </form>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
