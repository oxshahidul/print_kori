import { useCallback, useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { CheckCircle2, Coins, Loader2, Printer } from 'lucide-react';
import QrCodeImage from '../components/QrCodeImage';
import { cloudApi, formatTaka, ORDER_STATUS_BN, ORDER_TYPE_BN } from '../lib/cloudApi';

const FLOW = [
  ['Order গৃহীত', ['CASH_PENDING', 'PAYMENT_CLAIMED', 'PAYMENT_PENDING', 'QUEUED', 'PRINTING', 'PRINTED']],
  ['পেমেন্ট ঠিক আছে', ['QUEUED', 'PRINTING', 'PRINTED']],
  ['কিউতে / প্রিন্ট হচ্ছে', ['QUEUED', 'PRINTING', 'PRINTED']],
  ['সম্পন্ন', ['PRINTED']],
];

export default function TrackPage() {
  const { token } = useParams();
  const location = useLocation();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [payBusy, setPayBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await cloudApi.trackOrder(token);
      setData(r); setError('');
    } catch (e) { setError(e.message); }
  }, [token]);

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [load]);

  async function onBkashDemo() {
    setPayBusy(true);
    try {
      await cloudApi.bkashCallback(token, { success: true, tranxId: `DEMO${Date.now()}` });
      await load();
    } catch (e) { setError(e.message); } finally { setPayBusy(false); }
  }

  if (error && !data) {
    return (
      <div className="paper-bg px-4 py-16">
        <div className="card-hard mx-auto max-w-md p-8 text-center">
          <h1 className="font-bengali-head text-xl">Order পাওয়া যায়নি</h1>
          <p className="mt-2 text-sm text-slate-500">{error}</p>
        </div>
      </div>
    );
  }
  if (!data) {
    return <div className="paper-bg grid min-h-[60vh] place-items-center"><Loader2 className="h-8 w-8 animate-spin text-brand" /></div>;
  }

  const o = data.order;
  const stepIdx = o.status === 'PRINTED' ? 3 : o.status === 'PRINTING' ? 2 : ['QUEUED', 'CASH_PENDING', 'PAYMENT_CLAIMED', 'PAYMENT_PENDING'].includes(o.status) ? (o.status === 'QUEUED' ? 2 : 1) : 0;

  return (
    <div className="paper-bg px-4 py-10">
      <div className="mx-auto max-w-xl">
        <div className="card-hard p-6 sm:p-8">
          <p className="text-center text-[11px] font-extrabold uppercase tracking-[0.18em] text-brand">{data.shopName || 'PrintKori'} · টোকেন</p>
          <p className="font-bengali-head mt-1 text-center text-5xl tracking-widest">#{o.token}</p>
          <p className="mt-3 text-center text-sm font-bold text-slate-600">{o.fileName}</p>
          <p className="text-center text-xs font-semibold text-slate-400">
            {ORDER_TYPE_BN[o.orderType] || 'ডকুমেন্ট (PDF)'} · {o.pages} পেজ{o.pageRange ? ` · ${o.pageRange}` : ''} · {o.colorMode === 'color' ? 'রঙিন' : 'সাদা-কালো'} · {o.paperSize} · {o.copies} কপি{o.duplex ? ' · দুই পাশে' : ''}
          </p>

          <div className="mt-6 flex items-center justify-between rounded-xl border-2 border-ink bg-paper px-4 py-3">
            <span className="text-sm font-bold text-slate-600">দিতে হবে</span>
            <span className="font-bengali-head text-2xl">{formatTaka(o.total)}</span>
          </div>
          <p className="mt-2 text-center text-xs font-bold text-slate-500">
            {o.paymentMethod === 'bkash' ? 'বিকাশ পেমেন্ট' : 'ক্যাশ (কাউন্টারে)'} · {ORDER_STATUS_BN[o.status] || o.status}
            {o.queuePosition != null && o.status === 'QUEUED' && ` · আপনার আগে ${o.queuePosition}টা order`}
            {o.queuePosition === 0 && o.status === 'PRINTING' && ' · এখনই আপনারটা প্রিন্ট হচ্ছে'}
          </p>

          {o.downloadToken && !o.fileDeleted && !['REJECTED', 'CANCELLED'].includes(o.status) && (
            <div className="mt-5 rounded-3xl border border-teal-900/10 bg-white p-4 text-center shadow-sm">
              <p className="font-bengali-head text-[15px] text-teal-950">ফোনে এই file টা নিন</p>
              <p className="mt-1 text-xs font-semibold leading-relaxed text-slate-500">
                QR টা ফোনের ক্যামেরা দিয়ে স্ক্যান করুন — file সরাসরি ফোনে ডাউনলোড হবে। প্রিন্ট শেষ হলে privacy র জন্য file মুছে যাবে।
              </p>
              <div className="mx-auto mt-3 w-fit rounded-2xl border border-teal-900/10 p-2">
                <QrCodeImage value={`${window.location.origin}/download/${o.token}/${o.downloadToken}`} size={168} pixelWidth={560} className="block h-[168px] w-[168px]" />
              </div>
            </div>
          )}

          {o.status === 'PAYMENT_PENDING' && (
            <div className="mt-5 rounded-xl border-2 border-cmyk-m bg-cmyk-m/10 p-4 text-center">
              <p className="text-sm font-extrabold">বিকাশ checkout বাকি আছে</p>
              <p className="mt-1 text-xs font-semibold leading-relaxed text-slate-600">
                {location.state?.payment?.demo
                  ? 'Local demo mode: payment সম্পন্ন হলে নিচের বাটনে confirm করুন — সঙ্গে সঙ্গে প্রিন্ট কিউতে যাবে। Production এ এখানে bKash PG checkout খুলবে।'
                  : 'bKash checkout সম্পন্ন করুন — success হলে নিজে থেকেই প্রিন্ট কিউতে যাবে।'}
              </p>
              <button type="button" onClick={onBkashDemo} disabled={payBusy} className="btn-hard mt-3 !bg-cmyk-m">
                {payBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />} বিকাশ পেমেন্ট সম্পন্ন (Demo)
              </button>
            </div>
          )}

          <ol className="mt-7 space-y-3">
            {FLOW.map(([label, statuses], i) => {
              const done = statuses.includes(o.status) && (i < stepIdx || o.status === 'PRINTED' || (i === 0));
              const current = i === stepIdx && o.status !== 'PRINTED';
              return (
                <li key={label} className="flex items-center gap-3">
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-ink text-xs font-extrabold ${done || current ? 'bg-emerald-400' : 'bg-white text-slate-400'}`}>
                    {done && !current ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
                  </span>
                  <span className={`text-sm font-extrabold ${current ? 'text-ink' : done ? 'text-slate-700' : 'text-slate-400'}`}>{label}</span>
                  {current && <Loader2 className="h-4 w-4 animate-spin text-brand" />}
                </li>
              );
            })}
          </ol>

          {o.status === 'PRINTED' && (
            <div className="mt-6 rounded-xl border-2 border-ink bg-emerald-100 p-4 text-center">
              <Printer className="mx-auto h-6 w-6 text-emerald-700" />
              <p className="font-bengali-head mt-2">প্রিন্ট সম্পন্ন!</p>
              <p className="mt-1 text-xs font-semibold text-slate-600">টোকেন <strong>#{o.token}</strong> দেখিয়ে কাগজ নিয়ে যান। আপনার file মুছে দেওয়া হয়েছে।</p>
            </div>
          )}
          {o.status === 'FAILED' && (
            <div className="mt-6 rounded-xl border-2 border-rose-300 bg-rose-50 p-4 text-center text-sm font-bold text-rose-700">
              প্রিন্ট ব্যর্থ হয়েছে — কাউন্টারে জানান, আবার প্রিন্ট করে দেওয়া হবে।
            </div>
          )}
          <p className="mt-5 text-center text-[11px] font-semibold text-slate-400">এই পেজটা খোলা রাখুন — status নিজে থেকে update হবে।</p>
        </div>
      </div>
    </div>
  );
}
