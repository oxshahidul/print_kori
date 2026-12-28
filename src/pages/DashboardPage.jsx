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
    CASH_PENDING: 'bg-amber-100 text-amber-800', PAYMENT_CLAIMED: 'bg-amber-100 text-amber-800',
    PAYMENT_PENDING: 'bg-pink-100 text-pink-700', QUEUED: 'bg-blue-100 text-blue-700',
    PRINTING: 'bg-blue-600 text-white', PRINTED: 'bg-emerald-100 text-emerald-700',
    FAILED: 'bg-rose-100 text-rose-700', REJECTED: 'bg-slate-200 text-slate-600', CANCELLED: 'bg-slate-200 text-slate-600',
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-extrabold ${map[status] || 'bg-slate-100'}`}>{ORDER_STATUS_BN[status] || status}</span>;
}

function IconBox({ icon: Icon }) {
  return <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-lg shadow-teal-600/25"><Icon className="h-5 w-5" /></span>;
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
          bkashNumber: r.shop.bkashNumber || '', paymentMode: r.shop.paymentMode,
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
    return <div className="grid min-h-dvh place-items-center bg-slate-50"><Loader2 className="h-8 w-8 animate-spin text-brand" /></div>;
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

  const inputCls = 'input !border-slate-300 focus:!border-brand focus:!ring-brand/15 rounded-lg';

  return (
    <div className="flex min-h-dvh bg-slate-50 font-sans text-slate-900">
      {/* Sidebar */}
      {sidebarOpen && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setSidebarOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col bg-gradient-to-b from-slate-950 via-teal-950 to-teal-900 text-white shadow-2xl shadow-teal-950/30 transition-transform lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-[68px] items-center px-5"><Link to="/"><Logo dark /></Link></div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Dashboard">
          {NAV.map(([key, label, Icon, badge]) => (
            <button key={key} type="button" onClick={() => { setTab(key); setSidebarOpen(false); }}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold transition ${tab === key ? 'bg-gradient-to-r from-teal-400 to-emerald-500 text-white shadow-lg shadow-teal-900/50' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}>
              <Icon className="h-[18px] w-[18px] shrink-0" /> {label}
              {badge > 0 && <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[11px] font-extrabold text-white">{badge}</span>}
            </button>
          ))}
          <div className="my-3 border-t border-white/10" />
          <Link to="/desk" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-300 hover:bg-white/10 hover:text-white">
            <Store className="h-[18px] w-[18px]" /> Studio Tools
          </Link>
        </nav>
        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-2.5 rounded-xl px-2 py-1.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-teal-400 to-emerald-500 text-xs font-extrabold text-white">
              {email.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-extrabold leading-none text-white">{shop.name}</p>
              <p className="mt-1 truncate text-[11px] font-semibold text-slate-400">{email}</p>
            </div>
            <button type="button" title="Logout" onClick={() => { setOwnerToken(''); navigate('/login', { replace: true }); }} className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-rose-300">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[52px] items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
          <button type="button" onClick={() => setSidebarOpen(true)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="Menu"><Menu className="h-5 w-5" /></button>
          <span className="hidden text-sm font-semibold text-slate-400 sm:block">দোকান ড্যাশবোর্ড</span>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-extrabold text-brand">
            ট্রায়াল: {trialDaysLeft} দিন বাকি
          </span>
          <button type="button" onClick={loadAll} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand" title="Refresh"><RefreshCw className="h-4 w-4" /></button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
          {msg && <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800">{msg}</p>}

          {tab === 'overview' && (
            <section>
              <div className="flex items-center gap-3.5">
                <IconBox icon={LayoutGrid} />
                <div>
                  <h1 className="font-bengali-head text-2xl leading-none">সারসংক্ষেপ</h1>
                  <p className="mt-1.5 text-sm font-semibold text-slate-500">আজকের অর্ডার, আয় এবং প্রিন্টারের অবস্থা।</p>
                </div>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  [ListOrdered, 'bg-blue-50 border-blue-100', 'bg-brand', 'আজকের অর্ডার', String(todayOrders.length)],
                  [ArrowUpRight, 'bg-emerald-50 border-emerald-100', 'bg-emerald-600', 'আজকের আয়', formatTaka(todayRevenue)],
                  [Printer, 'bg-purple-50 border-purple-100', 'bg-purple-600', 'অনলাইন প্রিন্টার', `${enabledPrinters.length} / ${printers.length}`],
                  [Wallet, 'bg-orange-50 border-orange-100', 'bg-orange-500', 'আজ ক্যাশে নিতে হবে', formatTaka(cashDue)],
                ].map(([Icon, cardCls, boxCls, label, value]) => (
                  <div key={label} className={`flex items-center gap-3.5 rounded-xl border bg-white p-4 ${cardCls}`}>
                    <IconBox icon={Icon} className={boxCls} />
                    <div>
                      <p className="text-[13px] font-semibold text-slate-500">{label}</p>
                      <p className="font-bengali-head mt-0.5 text-2xl leading-none">{value}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-6 grid gap-5 lg:grid-cols-[1.7fr_1fr]">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="flex items-center gap-2.5 text-[15px] font-extrabold">
                      <span className="grid h-8 w-8 place-items-center rounded-md bg-purple-50 text-purple-600"><ListOrdered className="h-4 w-4" /></span>
                      সাম্প্রতিক অর্ডার
                    </h2>
                    <button type="button" onClick={() => setTab('orders')} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold hover:bg-slate-50">সব দেখুন</button>
                  </div>
                  {orders.length === 0 ? (
                    <p className="py-10 text-center text-sm font-semibold text-slate-400">এখনো কোনো অর্ডার নেই — QR পোস্টার লাগিয়ে প্রথম অর্ডার নিন।</p>
                  ) : (
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead><tr className="border-b border-slate-100 text-xs font-bold text-slate-400">
                          <th className="pb-2.5 pr-3">টোকেন</th><th className="pb-2.5 pr-3">ফাইল</th><th className="pb-2.5 pr-3">ধরন</th><th className="pb-2.5 pr-3">মূল্য</th><th className="pb-2.5">অবস্থা</th>
                        </tr></thead>
                        <tbody>
                          {orders.slice(0, 6).map((o) => (
                            <tr key={o.id} className="border-b border-slate-50 last:border-0">
                              <td className="py-3 pr-3 font-bold text-brand">#{o.token}</td>
                              <td className="max-w-[180px] truncate py-3 pr-3 font-semibold">{o.fileName}</td>
                              <td className="py-3 pr-3 text-slate-500">{ORDER_TYPE_BN[o.orderType] || 'ডকুমেন্ট'} · {o.colorMode === 'color' ? 'রঙিন' : 'সাদা-কালো'}</td>
                              <td className="py-3 pr-3 font-bold">{formatTaka(o.total)}</td>
                              <td className="py-3"><StatusBadge status={o.status} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="h-fit rounded-xl border border-indigo-100 bg-indigo-50/50 p-5">
                  <h2 className="flex items-center gap-2.5 text-[15px] font-extrabold">
                    <span className="grid h-8 w-8 place-items-center rounded-md bg-brand text-white"><Rocket className="h-4 w-4" /></span>
                    শুরু করার ধাপ
                  </h2>
                  <p className="mt-1.5 text-xs font-semibold leading-relaxed text-slate-500">অর্ডার নেওয়া শুরু করতে এগুলো শেষ করুন</p>
                  <p className="mt-4 text-xs font-bold text-slate-500">৪টির মধ্যে {doneCount}টি সম্পন্ন</p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-indigo-100">
                    <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(doneCount / 4) * 100}%` }} />
                  </div>
                  <ul className="mt-4 space-y-3">
                    {checklist.map((c, i) => (
                      <li key={c.label}>
                        <button type="button" onClick={() => setTab(c.tab)} className="flex w-full items-start gap-2.5 text-left text-[13px] font-bold leading-snug text-slate-700 hover:text-brand">
                          {c.done
                            ? <Check className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-600" />
                            : <span className="mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-2 border-slate-300 text-[9px] text-slate-400">{i + 1}</span>}
                          <span className={c.done ? 'text-slate-400 line-through' : ''}>{c.label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {qrDone && <p className="mt-3 text-[11px] font-semibold text-slate-400">(QR ধাপটি নিজে mark করা — পোস্টার লাগানো হলে tick দিন QR tab থেকে)</p>}
                </div>
              </div>
            </section>
          )}

          {tab === 'orders' && (
            <section>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <IconBox icon={ListOrdered} className="bg-purple-600" />
                  <div>
                    <h1 className="font-bengali-head text-2xl leading-none">প্রিন্ট অর্ডার</h1>
                    <p className="mt-1.5 text-sm font-semibold text-slate-500">ফাইল বাছাই করে Print চাপুন। আপনি না চাপলে ক্যাশ অর্ডার প্রিন্ট হবে না — বিকাশ অর্ডার auto-print চালু থাকলে নিজে থেকেই হবে।</p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <button type="button" onClick={toggleAutoPrint} disabled={busy} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1.5 pl-3 pr-1.5 text-xs font-extrabold shadow-sm" aria-pressed={form.autoPrint}>
                    অটো প্রিন্ট <span className={form.autoPrint ? 'text-emerald-600' : 'text-slate-400'}>{form.autoPrint ? 'চালু' : 'বন্ধ'}</span>
                    <span className={`relative h-6 w-11 rounded-full transition ${form.autoPrint ? 'bg-emerald-500' : 'bg-slate-200'}`}>
                      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${form.autoPrint ? 'left-[22px]' : 'left-0.5'}`} />
                    </span>
                  </button>
                  <Link to={`/s/${shop.slug}`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold shadow-sm hover:bg-slate-50">
                    <Printer className="h-4 w-4" /> কাউন্টার অর্ডার
                  </Link>
                </div>
              </div>

              {enabledPrinters.length === 0 && (
                <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-amber-100 text-amber-600"><AlertTriangle className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-amber-900">কোনো প্রিন্টার চালু নেই</p>
                    <p className="text-xs font-semibold text-amber-700">প্রিন্ট করতে দোকানের কম্পিউটার ও প্রিন্টার চালু করুন।</p>
                  </div>
                  <button type="button" onClick={() => setTab('devices')} className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold shadow-sm hover:bg-slate-50">ডিভাইস দেখুন</button>
                </div>
              )}

              <div className="mt-6 flex gap-6 border-b border-slate-200">
                {[
                  ['pending', 'প্রিন্ট বাকি', Printer, PENDING_STATUSES.filter((s) => orders.some((o) => o.status === s)).length],
                  ['done', 'সম্পন্ন', Check, null],
                  ['cancelled', 'বাতিল', X, null],
                ].map(([key, label, Icon, count]) => (
                  <button key={key} type="button" onClick={() => { setOrderTab(key); setSelected(new Set()); }}
                    className={`relative inline-flex items-center gap-1.5 pb-3 text-sm font-extrabold ${orderTab === key ? 'text-brand after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-brand' : 'text-slate-500 hover:text-slate-800'}`}>
                    <Icon className="h-4 w-4" /> {label}
                    {key === 'pending' && orders.filter((o) => PENDING_STATUSES.includes(o.status)).length > 0 && (
                      <span className="grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-[11px] text-white">{orders.filter((o) => PENDING_STATUSES.includes(o.status)).length}</span>
                    )}
                  </button>
                ))}
              </div>

              <div className="mt-5 rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-purple-50 text-purple-600"><Printer className="h-4 w-4" /></span>
                    <div>
                      <h2 className="text-[15px] font-extrabold leading-none">{orderTab === 'pending' ? 'প্রিন্ট বাকি' : orderTab === 'done' ? 'সম্পন্ন' : 'বাতিল'}</h2>
                      <p className="mt-1 text-xs font-semibold text-slate-400">নতুন অর্ডার সবার উপরে। ২৪ ঘণ্টায় প্রিন্ট না করলে অর্ডার বাতিল হয়ে যাবে।</p>
                    </div>
                  </div>
                  <label className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="টোকেন, নাম বা ফোন নম্বর" className="w-64 rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/10" />
                  </label>
                </div>

                {orderTab === 'pending' && (
                  <div className="mt-5 flex flex-wrap items-center gap-2.5 border-y border-slate-100 py-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-bold text-slate-600">
                      <input type="checkbox" className="h-4.5 w-4.5 accent-[#2447e0]" checked={filteredOrders.length > 0 && selected.size === filteredOrders.length} onChange={toggleSelectAll} />
                      সব বাছাই করুন ({selected.size})
                    </label>
                    <span className="ml-auto flex gap-2">
                      <button type="button" disabled={busy || !selected.size} onClick={bulkCancel} className="rounded-lg border border-rose-200 px-3.5 py-2 text-sm font-bold text-rose-600 disabled:opacity-40 hover:bg-rose-50">বাতিল</button>
                      <button type="button" disabled={busy || !selected.size} onClick={bulkPrint} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-bold text-white shadow-sm disabled:opacity-40 hover:bg-brand-dark">
                        <Printer className="h-4 w-4" /> Print
                      </button>
                    </span>
                  </div>
                )}

                {filteredOrders.length === 0 ? (
                  <p className="py-12 text-center text-sm font-semibold text-slate-400">এই তালিকায় কোনো অর্ডার নেই।</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-sm">
                      <thead><tr className="border-b border-slate-100 text-xs font-bold text-slate-400">
                        {orderTab === 'pending' && <th className="w-8 pb-3" />}
                        <th className="pb-3 pr-3">টোকেন</th><th className="pb-3 pr-3">ফাইল</th><th className="pb-3 pr-3">পেমেন্ট</th><th className="pb-3">অবস্থা</th><th className="w-28 pb-3" />
                      </tr></thead>
                      <tbody>
                        {filteredOrders.map((o) => {
                          const needsApprove = ['CASH_PENDING', 'PAYMENT_CLAIMED'].includes(o.status);
                          const canPrint = PENDING_STATUSES.includes(o.status) && o.status !== 'PRINTING' && o.status !== 'PAYMENT_PENDING';
                          return (
                            <tr key={o.id} className="border-b border-slate-50 align-top last:border-0 hover:bg-slate-50/60">
                              {orderTab === 'pending' && (
                                <td className="py-3.5 pr-2"><input type="checkbox" className="h-4.5 w-4.5 accent-[#2447e0]" checked={selected.has(o.id)} onChange={() => toggleSelect(o.id)} aria-label={`Select order ${o.token}`} /></td>
                              )}
                              <td className="whitespace-nowrap py-3.5 pr-3 font-extrabold text-brand">#{o.token}</td>
                              <td className="py-3.5 pr-3">
                                <p className="max-w-[260px] truncate font-bold">{o.fileName}</p>
                                <p className="mt-0.5 text-xs font-semibold text-slate-400">
                                  {ORDER_TYPE_BN[o.orderType] || 'ডকুমেন্ট'} · {o.paperSize} · {o.pages} পৃষ্ঠা × {o.copies} কপি · {o.colorMode === 'color' ? 'রঙিন' : 'সাদা-কালো'}{o.customerName ? ` · ${o.customerName}` : ''}{o.mobile ? ` · ${o.mobile}` : ''}
                                </p>
                              </td>
                              <td className="whitespace-nowrap py-3.5 pr-3">
                                <p className="font-extrabold">{formatTaka(o.total)}</p>
                                <p className="mt-0.5 text-xs font-semibold text-slate-400">{o.paymentMethod === 'bkash' ? 'বিকাশ' : 'ক্যাশ'}{o.tranxId ? ` · ${o.tranxId}` : ''}</p>
                              </td>
                              <td className="whitespace-nowrap py-3.5">
                                <StatusBadge status={o.status} />
                                <p className="mt-1 text-[11px] font-semibold text-slate-400">{new Date(o.createdAt).toLocaleString('bn-BD', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>
                                {o.queuePosition != null && o.status === 'QUEUED' && <p className="text-[11px] font-bold text-brand">কিউতে {o.queuePosition + 1} নম্বরে</p>}
                              </td>
                              <td className="whitespace-nowrap py-3.5 text-right">
                                {orderTab === 'pending' && (
                                  <span className="inline-flex items-center gap-1.5">
                                    {(needsApprove || canPrint) && (
                                      <button type="button" disabled={busy} onClick={() => act(o, needsApprove && !canPrint ? 'approve' : 'print')} className="inline-flex items-center gap-1 rounded-lg bg-brand px-3 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-brand-dark disabled:opacity-40">
                                        <Printer className="h-3.5 w-3.5" /> {needsApprove ? 'Approve & Print' : 'Print'}
                                      </button>
                                    )}
                                    <details className="relative inline-block text-left">
                                      <summary className="grid h-8 w-8 cursor-pointer list-none place-items-center rounded-lg border border-slate-200 bg-white text-xs font-extrabold text-slate-500 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">•••</summary>
                                      <span className="absolute right-0 z-20 mt-1 block w-40 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg">
                                        {needsApprove && <button type="button" onClick={() => act(o, 'approve')} className="block w-full rounded-md px-2.5 py-2 text-left text-xs font-bold hover:bg-slate-50">Approve (Print ছাড়া)</button>}
                                        <button type="button" onClick={() => act(o, 'reject')} className="block w-full rounded-md px-2.5 py-2 text-left text-xs font-bold text-rose-600 hover:bg-rose-50">Reject / মুছুন</button>
                                        <button type="button" onClick={() => act(o, 'cancel')} className="block w-full rounded-md px-2.5 py-2 text-left text-xs font-bold text-slate-600 hover:bg-slate-50">Cancel</button>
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
            </section>
          )}

          {tab === 'devices' && (
            <section>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <IconBox icon={Printer} className="bg-emerald-600" />
                  <div>
                    <h1 className="font-bengali-head text-2xl leading-none">ডিভাইস</h1>
                    <p className="mt-1.5 text-sm font-semibold text-slate-500">দোকানের কম্পিউটার ও প্রিন্টার/ফটোকপি মেশিন যুক্ত করুন।</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <a href="/api/agent/download" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold shadow-sm hover:bg-slate-50">
                    <Download className="h-4 w-4" /> এজেন্ট ডাউনলোড
                  </a>
                  <button type="button" onClick={genPairCode} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-brand-dark">
                    + কম্পিউটার যুক্ত করুন
                  </button>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-3">
                {[
                  ['মোট ডিভাইস', String(devices.length)],
                  ['এখন অনলাইন', String(devices.filter((d) => Date.now() - new Date(d.lastSeenAt).getTime() < 90000).length)],
                  ['চালু প্রিন্টার', `${printers.filter((p) => p.enabled).length} / ${printers.length}`],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-slate-200 bg-white p-3.5 text-center shadow-sm">
                    <p className="font-bengali-head text-xl leading-none text-teal-900">{value}</p>
                    <p className="mt-1.5 text-[11px] font-bold text-slate-400">{label}</p>
                  </div>
                ))}
              </div>

              {pairCode && (
                <div className="mt-5 rounded-xl border-2 border-dashed border-brand/50 bg-blue-50/60 p-5">
                  <p className="text-sm font-extrabold">Pairing code: <span className="font-mono text-2xl tracking-[0.3em] text-brand">{pairCode.code}</span></p>
                  <p className="mt-1 text-xs font-semibold text-slate-500">মেয়াদ {new Date(pairCode.expiresAt).toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' })} পর্যন্ত। Agent কম্পিউটারে চালান:</p>
                  <pre className="mt-3 overflow-x-auto rounded-lg bg-ink p-4 text-xs leading-relaxed text-white/85">{`node printkori-agent.mjs --server ${window.location.origin} --code ${pairCode.code}`}</pre>
                  <p className="mt-2 text-[11px] font-semibold text-slate-400">Printer-less test চললে শেষে `--dry-run` যোগ করুন।</p>
                </div>
              )}

              {devices.length === 0 ? (
                <div className="mt-6 rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
                  <span className="mx-auto grid h-12 w-12 place-items-center rounded-lg bg-slate-100 text-slate-500"><MonitorSmartphone className="h-6 w-6" /></span>
                  <h2 className="font-bengali-head mt-4">এখনো কোনো কম্পিউটার যুক্ত হয়নি</h2>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-500">
                    যে কম্পিউটারে আপনার প্রিন্টারগুলো ইনস্টল করা আছে, সেখানে প্রিন্ট এজেন্ট ইন্সটল করুন। তারপর "কম্পিউটার যুক্ত করুন" চাপে কোডটি এজেন্টে দিন।
                  </p>
                  <button type="button" onClick={genPairCode} className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-brand-dark">+ কম্পিউটার যুক্ত করুন</button>
                </div>
              ) : (
                <div className="mt-6 space-y-4">
                  {devices.map((d) => (
                    <div key={d.id} className="rounded-xl border border-slate-200 bg-white p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="flex items-center gap-2 text-sm font-extrabold"><MonitorSmartphone className="h-4 w-4 text-brand" /> {d.name}</p>
                        <span className="text-xs font-semibold text-slate-400">সর্বশেষ heartbeat: {new Date(d.lastSeenAt).toLocaleString('bn-BD')}</span>
                      </div>
                      <ul className="mt-3 space-y-2">
                        {printers.filter((p) => p.deviceId === d.id).map((pr) => (
                          <li key={pr.id} className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                            <div>
                              <p className="text-sm font-bold">{pr.name}</p>
                              <p className="text-[11px] font-semibold text-slate-400">{pr.driver || 'Printer'}{pr.offline ? ' · offline' : ''}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button type="button" onClick={() => togglePrinter(pr, { isColor: !pr.isColor })} className={`rounded-md border px-2.5 py-1.5 text-[11px] font-extrabold ${pr.isColor ? 'border-pink-200 bg-pink-50 text-pink-700' : 'border-slate-200 bg-white text-slate-600'}`}>
                                {pr.isColor ? 'রঙিন' : 'সাদা-কালো'}
                              </button>
                              <button type="button" onClick={() => togglePrinter(pr, { enabled: !pr.enabled })} className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-extrabold ${pr.enabled ? 'border-emerald-200 bg-emerald-500 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-500'}`}>
                                <span className={`h-2 w-2 rounded-full ${pr.enabled ? 'bg-white' : 'bg-slate-300'}`} /> {pr.enabled ? 'ON' : 'OFF'}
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
            <section>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <IconBox icon={QrIcon} className="bg-orange-500" />
                  <div>
                    <h1 className="font-bengali-head text-2xl leading-none">QR কোড ও লিংক</h1>
                    <p className="mt-1.5 text-sm font-semibold text-slate-500">পোস্টার প্রিন্ট করে কাউন্টারে লাগান, অথবা লিংক শেয়ার করুন।</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => copyText(publicUrl, 'লিংক copy হয়েছে ✓')} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold shadow-sm hover:bg-slate-50"><Share2 className="h-4 w-4" /> লিংক শেয়ার করুন</button>
                  <Link to={`/s/${shop.slug}`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold shadow-sm hover:bg-slate-50"><ExternalLink className="h-4 w-4" /> লিংক খুলুন</Link>
                  <button type="button" onClick={printPoster} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-brand-dark"><Printer className="h-4 w-4" /> পোস্টার প্রিন্ট করুন</button>
                </div>
              </div>

              <div id="qr-poster" className="mx-auto mt-8 w-full max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="bg-brand px-5 py-4 text-center text-white">
                  <p className="font-bengali-head text-lg">স্ক্যান করুন, আপলোড করুন, প্রিন্ট নিন</p>
                </div>
                <div className="p-6 text-center">
                  <p className="font-bengali-head text-xl">{shop.name}</p>
                  <div className="mx-auto mt-4 w-fit rounded-lg border-2 border-brand p-2">
                    <QrCodeImage value={publicUrl} size={240} pixelWidth={720} className="block h-[240px] w-[240px]" />
                  </div>
                  <p className="mt-4 break-all text-[11px] font-semibold text-slate-400">{publicUrl}</p>
                  <p className="mt-2 text-xs font-bold text-slate-500">PDF পাঠান · বিকাশ বা ক্যাশে পেমেন্ট করুন · টোকেন দেখিয়ে প্রিন্ট নিন</p>
                </div>
              </div>

              <label className="mx-auto mt-5 flex w-fit cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold shadow-sm">
                <input type="checkbox" className="h-4.5 w-4.5 accent-[#2447e0]" checked={qrDone} onChange={(e) => { setQrDone(e.target.checked); try { localStorage.setItem('printkori_qr_done', e.target.checked ? '1' : '0'); } catch { /* ignore */ } }} />
                পোস্টার কাউন্টারে লাগানো হয়েছে
              </label>
            </section>
          )}

          {tab === 'billing' && (
            <section>
              <div className="flex items-center gap-3.5">
                <IconBox icon={Wallet} className="bg-emerald-600" />
                <div>
                  <h1 className="font-bengali-head text-2xl leading-none">বিল ও পেমেন্ট</h1>
                  <p className="mt-1.5 text-sm font-semibold text-slate-500">সাবস্ক্রিপশনের মেয়াদ বাড়ান এবং আগের পেমেন্ট দেখুন।</p>
                </div>
              </div>

              <div className="mt-6 grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]">
                <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                  <h2 className="flex items-center gap-2.5 text-[15px] font-extrabold">
                    <span className="grid h-8 w-8 place-items-center rounded-md bg-blue-50 text-brand"><Wallet className="h-4 w-4" /></span> মেয়াদ বাড়ান
                  </h2>
                  <div className="mt-4 flex items-center gap-3 rounded-full bg-blue-600 px-4 py-2.5 text-white w-fit">
                    <span className="font-bengali-head text-xl leading-none">{trialDaysLeft}</span>
                    <span className="text-xs font-bold">দিন ফ্রি ট্রায়ালের আর {trialDaysLeft} দিন বাকি</span>
                  </div>

                  <p className="mt-6 text-xs font-extrabold uppercase tracking-wide text-slate-400">কত মাসের জন্য?</p>
                  <div className="mt-2.5 grid gap-3 sm:grid-cols-4">
                    {PLANS.map((p) => {
                      const amt = Math.round(p.months * 300 * (1 - p.discount));
                      const active = planMonths === p.months;
                      return (
                        <button key={p.months} type="button" onClick={() => setPlanMonths(p.months)}
                          className={`relative rounded-xl border-2 px-3.5 py-3 text-left transition ${active ? 'border-brand bg-blue-50/60' : 'border-slate-200 hover:border-slate-300'}`}>
                          <span className={`absolute right-2.5 top-2.5 grid h-4 w-4 place-items-center rounded-full border-2 ${active ? 'border-brand' : 'border-slate-300'}`}>
                            {active && <span className="h-2 w-2 rounded-full bg-brand" />}
                          </span>
                          <span className="flex items-center gap-1.5 text-sm font-extrabold">{p.label}
                            {p.discount > 0 && <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700">{Math.round(p.discount * 100)}% ছাড়</span>}
                          </span>
                          <span className="mt-1.5 block text-sm font-bold text-slate-500">
                            {p.discount > 0 && <span className="mr-1.5 text-xs text-slate-400 line-through">৳{p.months * 300}</span>}
                            <span className="text-base font-extrabold text-slate-900">৳{amt.toLocaleString('en-IN')}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <p className="mt-6 text-xs font-extrabold uppercase tracking-wide text-slate-400">কীভাবে পেমেন্ট করবেন?</p>
                  <div className="mt-2.5 flex items-center gap-3 rounded-xl border-2 border-brand bg-pink-50/50 px-4 py-3.5">
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-cmyk-m text-sm font-extrabold italic text-white">b</span>
                    <div>
                      <p className="text-sm font-extrabold">বিকাশ (Send Money)</p>
                      <p className="text-xs font-semibold text-slate-500">আমাদের বিকাশ নম্বরে Send Money করে TranxID দিন</p>
                    </div>
                    <Check className="ml-auto h-5 w-5 text-brand" />
                  </div>

                  <form onSubmit={submitClaim} className="mt-5 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                    <p className="text-sm font-bold">
                      <span className="font-bengali-head text-lg text-cmyk-m">{formatTaka(planAmount)}</span> পাঠান এই নম্বরে (Send Money):{' '}
                      <button type="button" onClick={() => copyText(PLATFORM_BKASH, 'নম্বর copy হয়েছে ✓')} className="inline-flex items-center gap-1 font-mono font-extrabold text-slate-900 underline decoration-dotted underline-offset-2">{PLATFORM_BKASH} <Copy className="h-3.5 w-3.5 text-slate-400" /></button>
                    </p>
                    <p className="mt-1 text-[11px] font-semibold text-slate-400">Payment নয়, Send Money করুন। Reference-এ দোকানের নাম লিখুন। (Local setup: platform নম্বর `.env`-এ `VITE_PLATFORM_BKASH` দিয়ে বসানো হবে)</p>
                    <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
                      <div><label className="label" htmlFor="claimTranx">TranxID</label><input id="claimTranx" required className={inputCls} value={bill.tranxId} onChange={(e) => setBill({ ...bill, tranxId: e.target.value })} placeholder="যেমন 9AB7CDEF12" /></div>
                      <div><label className="label" htmlFor="claimSender">যে নম্বর থেকে পাঠিয়েছেন</label><input id="claimSender" className={inputCls} value={bill.senderNumber} onChange={(e) => setBill({ ...bill, senderNumber: e.target.value })} placeholder="01XXXXXXXXX" /></div>
                    </div>
                    <button type="submit" disabled={busy} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-brand-dark disabled:opacity-50">
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} পেমেন্ট জমা দিন
                    </button>
                  </form>

                  {claims.length > 0 && (
                    <div className="mt-5">
                      <h3 className="text-sm font-extrabold">আগের পেমেন্ট</h3>
                      <ul className="mt-2 space-y-2">
                        {claims.map((c) => (
                          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs font-bold">
                            <span>{c.months} মাস · {formatTaka(c.amount)} · TranxID {c.tranxId}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${c.status === 'PENDING' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>{c.status === 'PENDING' ? 'যাচাই বাকি' : c.status}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <h2 className="flex items-center gap-2.5 text-[15px] font-extrabold">
                      <span className="grid h-8 w-8 place-items-center rounded-md bg-emerald-50 text-emerald-600"><Wallet className="h-4 w-4" /></span> সাবস্ক্রিপশন
                    </h2>
                    <dl className="mt-4 space-y-2.5 text-sm">
                      <div className="flex justify-between"><dt className="font-semibold text-slate-400">ডিভাইস লিমিট</dt><dd className="font-extrabold">{devices.length}টি ব্যবহৃত</dd></div>
                      <div className="flex justify-between"><dt className="font-semibold text-slate-400">মাসিক ফি</dt><dd className="font-extrabold">৳300</dd></div>
                      <div className="flex justify-between"><dt className="font-semibold text-slate-400">রেফারেল বোনাস</dt><dd><button type="button" onClick={() => setTab('referral')} className="font-extrabold text-brand underline underline-offset-2">রেফার করে ছাড় নিন</button></dd></div>
                      <div className="flex justify-between"><dt className="font-semibold text-slate-400">মেয়াদ আছে</dt><dd className="font-extrabold">{new Date(shop.trialEndsAt).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' })}</dd></div>
                    </dl>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <h2 className="flex items-center gap-2.5 text-[15px] font-extrabold">
                      <span className="grid h-8 w-8 place-items-center rounded-md bg-emerald-50 text-emerald-600"><BadgePercent className="h-4 w-4" /></span> সাহায্য লাগবে?
                    </h2>
                    <p className="mt-2 text-xs font-semibold leading-relaxed text-slate-500">পেমেন্টে কোনো সমস্যা, কোডের মেয়াদ বা ডিভাইস লিমিট বাড়াতে চাইলে আমাদের WhatsApp-এ মেসেজ দিন।</p>
                  </div>
                </div>
              </div>
            </section>
          )}

          {tab === 'referral' && referral && (
            <section>
              <div className="flex items-center gap-3.5">
                <IconBox icon={Gift} className="bg-rose-500" />
                <div>
                  <h1 className="font-bengali-head text-2xl leading-none">রেফার করুন, ছাড় নিন</h1>
                  <p className="mt-1.5 text-sm font-semibold text-slate-500">অন্য দোকানকে PrintKori-তে আনুন, আপনার পরের বিলে ছাড় পান।</p>
                </div>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-3">
                {[
                  [Wallet, 'bg-emerald-600', 'জমা বোনাস', formatTaka(referral.bonus)],
                  [ArrowUpRight, 'bg-orange-500', 'মোট পেয়েছেন', formatTaka(0)],
                  [Store, 'bg-purple-600', 'যুক্ত হওয়া দোকান', String(referral.referred.length)],
                ].map(([Icon, cls, label, value]) => (
                  <div key={label} className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white p-4">
                    <IconBox icon={Icon} className={cls} />
                    <div><p className="text-[13px] font-semibold text-slate-500">{label}</p><p className="font-bengali-head mt-0.5 text-2xl leading-none">{value}</p></div>
                  </div>
                ))}
              </div>

              <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                  <h2 className="flex items-center gap-2.5 text-[15px] font-extrabold">
                    <span className="grid h-8 w-8 place-items-center rounded-md bg-rose-50 text-rose-600"><Share2 className="h-4 w-4" /></span> আপনার লিংক ও কোড
                  </h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-500">লিংকে ঢুকে দোকান খুললে কোড নিজে থেকেই বসে যাবে।</p>
                  <button type="button" onClick={() => copyText(referral.code, 'কোড copy হয়েছে ✓')} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-brand/40 bg-blue-50/50 px-4 py-4 font-mono text-2xl font-extrabold tracking-[0.35em] text-brand hover:bg-blue-50">
                    {referral.code} <Copy className="h-4 w-4 text-slate-400" />
                  </button>
                  <div className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-500">{`${window.location.origin}/r/${referral.code}`}</span>
                    <button type="button" onClick={() => copyText(`${window.location.origin}/r/${referral.code}`, 'রেফার লিংক copy হয়েছে ✓')} className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-bold hover:bg-slate-50"><Copy className="h-3.5 w-3.5" /> কপি</button>
                  </div>
                  <div className="mt-3.5 flex gap-2">
                    <a href={`https://wa.me/?text=${encodeURIComponent(`PrintKori দিয়ে QR প্রিন্ট শুরু করুন — আমার কোড ${referral.code}: ${window.location.origin}/r/${referral.code}`)}`} target="_blank" rel="noreferrer" className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700">WhatsApp-এ পাঠান</a>
                    <button type="button" onClick={() => copyText(`${window.location.origin}/r/${referral.code}`)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold hover:bg-slate-50"><Share2 className="h-4 w-4" /> শেয়ার করুন</button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                  <h2 className="flex items-center gap-2.5 text-[15px] font-extrabold">
                    <span className="grid h-8 w-8 place-items-center rounded-md bg-blue-50 text-brand"><ListOrdered className="h-4 w-4" /></span> কীভাবে কাজ করে
                  </h2>
                  <ol className="mt-4 space-y-3 text-sm font-semibold leading-relaxed text-slate-600">
                    {[
                      'আপনার লিংক বা কোড অন্য প্রিন্ট বা ফটোকপি দোকানের মালিককে পাঠান।',
                      'তিনি আপনার কোড দিয়ে নতুন দোকান খুললে সাথে সাথে ৳300 বোনাস পাবেন।',
                      'তিনি প্রথমবার সাবস্ক্রিপশনের ফি দিলে আপনি পাবেন ৳300 বোনাস।',
                      'বোনাস আপনার পরের বিল থেকে নিজে থেকেই কমে যাবে। এক বিলে সর্বোচ্চ ৫০% ছাড়, বাকি বোনাস পরের বিলের জন্য জমা থাকবে।',
                    ].map((t, i) => (
                      <li key={t} className="flex gap-2.5">
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand text-[10px] font-extrabold text-white">{['১', '২', '৩', '৪'][i]}</span>
                        <span>{t}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                <h2 className="flex items-center gap-2.5 text-[15px] font-extrabold">
                  <span className="grid h-8 w-8 place-items-center rounded-md bg-purple-50 text-purple-600"><Store className="h-4 w-4" /></span> আপনার আনা দোকান
                </h2>
                {referral.referred.length === 0 ? (
                  <p className="py-8 text-center text-sm font-semibold text-slate-400">এখনো কেউ আপনার কোড দিয়ে যুক্ত হয়নি। লিংকটি শেয়ার করুন।</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {referral.referred.map((r) => (
                      <li key={r.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-sm font-bold">
                        <span>{r.name}</span>
                        <span className="text-xs font-semibold text-slate-400">{new Date(r.createdAt).toLocaleDateString('bn-BD')}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}

          {tab === 'settings' && (
            <section>
              <div className="flex items-center gap-3.5">
                <IconBox icon={Settings2} className="bg-sky-500" />
                <div>
                  <h1 className="font-bengali-head text-2xl leading-none">সেটিংস</h1>
                  <p className="mt-1.5 text-sm font-semibold text-slate-500">দোকানের তথ্য, প্রিন্টের দাম এবং পেমেন্ট পদ্ধতি।</p>
                </div>
              </div>

              <div className="mt-6 flex gap-6 border-b border-slate-200">
                {[
                  ['info', 'দোকানের তথ্য', Building2],
                  ['pricing', 'প্রিন্টের দাম', BadgePercent],
                  ['payment', 'পেমেন্ট', Wallet],
                ].map(([key, label, Icon]) => (
                  <button key={key} type="button" onClick={() => setSettingsTab(key)}
                    className={`relative inline-flex items-center gap-1.5 pb-3 text-sm font-extrabold ${settingsTab === key ? 'text-brand after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-brand' : 'text-slate-500 hover:text-slate-800'}`}>
                    <Icon className="h-4 w-4" /> {label}
                  </button>
                ))}
              </div>

              {settingsTab === 'info' && (
                <form onSubmit={(e) => saveSettings(e, { name: form.name, address: form.address, phone: form.phone })} className="mt-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                  <h2 className="flex items-center gap-2.5 text-[15px] font-extrabold">
                    <span className="grid h-8 w-8 place-items-center rounded-md bg-blue-50 text-brand"><Building2 className="h-4 w-4" /></span> দোকানের তথ্য
                  </h2>
                  <p className="mt-1 text-xs font-semibold text-slate-400">গ্রাহকরা অর্ডার পেজে এই নাম, ঠিকানা ও ফোন নম্বর দেখবেন।</p>
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <div><label className="label" htmlFor="setName">দোকানের নাম</label><input id="setName" className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                    <div>
                      <span className="label">দোকানের লিংক</span>
                      <input readOnly className={`${inputCls} bg-slate-50 text-slate-500`} value={`${window.location.origin}/s/${shop.slug}`} />
                    </div>
                    <div><label className="label" htmlFor="setAddr">ঠিকানা</label><input id="setAddr" className={inputCls} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
                    <div><label className="label" htmlFor="setPhone">ফোন নম্বর</label><input id="setPhone" className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
                  </div>
                  <button type="submit" disabled={busy} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-brand-dark disabled:opacity-50">
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save
                  </button>
                </form>
              )}

              {settingsTab === 'pricing' && (
                <form onSubmit={(e) => saveSettings(e, { pricing: form.pricing })} className="mt-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                  <h2 className="flex items-center gap-2.5 text-[15px] font-extrabold">
                    <span className="grid h-8 w-8 place-items-center rounded-md bg-blue-50 text-brand"><BadgePercent className="h-4 w-4" /></span> প্রিন্টের দাম
                  </h2>
                  <p className="mt-1 text-xs font-semibold text-slate-400">প্রতি printed side এর দাম (৳)। Customer order page এ এই দামেই হিসাব হবে। Double-sided ছাড় {form.pricing?.duplexDiscount ?? 5}%।</p>
                  <div className="mt-5 grid gap-4 sm:grid-cols-4">
                    {[
                      ['a4bw', 'A4 সাদা-কালো'], ['a4color', 'A4 রঙিন'], ['a3bw', 'A3 সাদা-কালো'], ['a3color', 'A3 রঙিন'],
                    ].map(([k, label]) => (
                      <div key={k}>
                        <label className="label" htmlFor={`price-${k}`}>{label}</label>
                        <input id={`price-${k}`} type="number" min="0" step="0.5" className={inputCls} value={form.pricing?.[k] ?? ''}
                          onChange={(e) => setForm({ ...form, pricing: { ...form.pricing, [k]: e.target.value } })} />
                      </div>
                    ))}
                  </div>
                  <h3 className="font-bengali-head mt-7 text-[15px] text-slate-800">ছবি প্রিন্টের দাম (৳ / প্রতি প্রিন্ট)</h3>
                  <p className="mt-1 text-xs font-semibold text-slate-400">Customer ছবি order এ এই দামেই হিসাব হবে। সার্টিফিকেট ডকুমেন্ট রেটে (A4/A3 × রঙিন/সাদা-কালো × কপি) হিসাব হয়।</p>
                  <div className="mt-4 grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
                    {[
                      ['passportSheet', 'পাসপোর্ট শিট (4R)'], ['passportSheetA4', 'পাসপোর্ট শিট (A4)'],
                      ['stampSheet', 'স্ট্যাম্প শিট (4R)'], ['stampSheetA4', 'স্ট্যাম্প শিট (A4)'],
                      ['photoR4', '4R ছবি'], ['photoR5', '5R ছবি'], ['photoR6', '6R ছবি'],
                      ['photoR8', '8R ছবি'], ['photoA4', 'A4 ছবি'], ['photoA3', 'A3 ছবি'],
                    ].map(([k, label]) => (
                      <div key={k}>
                        <label className="label" htmlFor={`price-${k}`}>{label}</label>
                        <input id={`price-${k}`} type="number" min="0" step="0.5" className={inputCls} value={form.pricing?.[k] ?? ''}
                          onChange={(e) => setForm({ ...form, pricing: { ...form.pricing, [k]: e.target.value } })} />
                      </div>
                    ))}
                  </div>
                  <button type="submit" disabled={busy} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-brand-dark disabled:opacity-50">
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save
                  </button>
                </form>
              )}

              {settingsTab === 'payment' && (
                <form onSubmit={(e) => saveSettings(e, { paymentMode: form.paymentMode, bkashNumber: form.bkashNumber, bkashAutoPrint: form.bkashAutoPrint, autoPrint: form.autoPrint })} className="mt-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                  <h2 className="flex items-center gap-2.5 text-[15px] font-extrabold">
                    <span className="grid h-8 w-8 place-items-center rounded-md bg-blue-50 text-brand"><Wallet className="h-4 w-4" /></span> পেমেন্ট পদ্ধতি
                  </h2>
                  <p className="mt-1 text-xs font-semibold text-slate-400">মার্চেন্ট থাকুক বা না থাকুক, দুইভাবেই চলবে — নিচে থেকে বেছে নিন।</p>
                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    {[
                      ['cash_only', 'শুধু ক্যাশ', 'সব order admin approve লাগবে'],
                      ['bkash_number', 'বিকাশ নম্বর', 'মার্চেন্ট ছাড়া — TranxID flow'],
                      ['bkash_pg', 'বিকাশ মার্চেন্ট PG', 'Checkout callback এ auto-print'],
                    ].map(([v, l, d]) => (
                      <button key={v} type="button" onClick={() => setForm({ ...form, paymentMode: v })}
                        className={`rounded-xl border-2 px-3.5 py-3 text-left transition ${form.paymentMode === v ? 'border-brand bg-blue-50/60' : 'border-slate-200 hover:border-slate-300'}`}>
                        <span className="block text-sm font-extrabold">{l}</span>
                        <span className="mt-0.5 block text-[11px] font-semibold text-slate-500">{d}</span>
                      </button>
                    ))}
                  </div>
                  {form.paymentMode === 'bkash_number' && (
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <div><label className="label" htmlFor="setBkash">দোকানের বিকাশ নম্বর</label><input id="setBkash" className={inputCls} value={form.bkashNumber} onChange={(e) => setForm({ ...form, bkashNumber: e.target.value })} placeholder="01XXXXXXXXX" /></div>
                      <label className="mt-6 flex cursor-pointer items-center gap-2.5 text-sm font-bold text-slate-700">
                        <input type="checkbox" className="h-5 w-5 accent-[#2447e0]" checked={form.bkashAutoPrint} onChange={(e) => setForm({ ...form, bkashAutoPrint: e.target.checked })} />
                        নম্বরে বিকাশ পেলে অটো প্রিন্ট (TranxID যাচাই ছাড়া)
                      </label>
                    </div>
                  )}
                  <label className="mt-4 flex cursor-pointer items-center gap-2.5 rounded-lg bg-slate-50 px-3.5 py-3 text-sm font-bold text-slate-700">
                    <input type="checkbox" className="h-5 w-5 accent-[#2447e0]" checked={form.autoPrint} onChange={(e) => setForm({ ...form, autoPrint: e.target.checked })} />
                    অটো প্রিন্ট চালু রাখুন — বন্ধ থাকলে প্রতিটা order dashboard থেকে Print চেপে ছাড়তে হবে
                  </label>
                  <button type="submit" disabled={busy} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-brand-dark disabled:opacity-50">
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save
                  </button>
                </form>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
