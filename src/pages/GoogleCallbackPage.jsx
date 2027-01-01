import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, Printer } from 'lucide-react';
import { cloudApi, setOwnerToken } from '../lib/cloudApi';
import { togglePaymentMode } from '../lib/paymentModes';

// Google OAuth redirect callback: exchanges the ?code=... authorization code
// via the backend. Module-level cache guards against React StrictMode
// double-invoking the effect (codes are single-use).
let exchangeCache = { code: '', promise: null };

export default function GoogleCallbackPage() {
  const navigate = useNavigate();
  const [stage, setStage] = useState('working'); // working | needs_shop | error
  const [error, setError] = useState('');
  const [pending, setPending] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ shopName: '', phone: '', address: '', paymentModes: ['cash'], bkashNumber: '' });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('error')) {
      setError('Google login বাতিল হয়েছে বা ব্যর্থ হয়েছে। আবার চেষ্টা করুন।');
      setStage('error');
      return;
    }
    const code = params.get('code') || '';
    try {
      const expectedState = sessionStorage.getItem('google_oauth_state') || '';
      sessionStorage.removeItem('google_oauth_state');
      if (expectedState && params.get('state') !== expectedState) {
        setError('Google login state mismatch — আবার চেষ্টা করুন।');
        setStage('error');
        return;
      }
    } catch { /* ignore */ }
    if (!code) {
      setError('Google code পাওয়া যায়নি। আবার চেষ্টা করুন।');
      setStage('error');
      return;
    }
    if (exchangeCache.code !== code) {
      exchangeCache = {
        code,
        promise: cloudApi.googleLogin({ code, redirectUri: `${window.location.origin}/auth/google/callback` }),
      };
    }
    exchangeCache.promise
      .then((res) => {
        setOwnerToken(res.token);
        navigate('/dashboard', { replace: true });
      })
      .catch((err) => {
        if (err.code === 'needs_shop' && err.pendingCredential) {
          setPending(err.pendingCredential);
          setStage('needs_shop');
        } else {
          setError(err.message || 'Google login ব্যর্থ হয়েছে।');
          setStage('error');
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onSubmitShop(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      let referralCode = '';
      try { referralCode = localStorage.getItem('printkori_ref') || ''; } catch { /* ignore */ }
      const res = await cloudApi.googleLogin({
        credential: pending,
        shopName: form.shopName, phone: form.phone, address: form.address,
        bkashNumber: form.bkashNumber, paymentModes: form.paymentModes,
        bkashAutoPrint: form.paymentModes.includes('bkash_number'),
        referralCode: referralCode || undefined,
      });
      setOwnerToken(res.token);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'কিছু একটা ভুল হয়েছে।');
    } finally { setBusy(false); }
  }

  const inputCls = 'input !border-2 !border-ink/70 focus:!border-brand focus:!ring-brand/20 rounded-lg';

  return (
    <div className="paper-bg min-h-[70vh] px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="card-hard p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-lg border-2 border-ink bg-brand text-white shadow-hard-sm"><Printer className="h-6 w-6" /></span>
            <div>
              <h1 className="font-bengali-head text-xl leading-none">Google login</h1>
              <p className="mt-1.5 text-xs font-semibold text-slate-500">Gmail দিয়ে সাইন-ইন সম্পন্ন হচ্ছে…</p>
            </div>
          </div>

          {stage === 'working' && (
            <p className="mt-8 flex items-center justify-center gap-2 text-sm font-bold text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin" /> Google যাচাই হচ্ছে…
            </p>
          )}

          {stage === 'needs_shop' && (
            <form onSubmit={onSubmitShop} className="mt-6 space-y-3.5">
              <p className="rounded-lg border-2 border-dashed border-ink/30 bg-paper p-3 text-xs font-semibold leading-relaxed text-slate-600">
                আপনার Gmail দিয়ে নতুন অ্যাকাউন্ট তৈরি হচ্ছে — দোকানের তথ্য দিন, তারপর dashboard খুলবে।
              </p>
              <div><label className="label" htmlFor="shopName">দোকানের নাম *</label><input id="shopName" required className={inputCls} value={form.shopName} onChange={(e) => set('shopName', e.target.value)} placeholder="যেমন: রহিম প্রিন্ট হাউস" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label" htmlFor="phone">মোবাইল</label><input id="phone" className={inputCls} value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="01XXX-XXXXXX" /></div>
                <div><label className="label" htmlFor="address">ঠিকানা</label><input id="address" className={inputCls} value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="বাজার, জেলা" /></div>
              </div>
              <div>
                <span className="label">পেমেন্ট মোড (একাধিক বাছতে পারেন)</span>
                <div className="grid grid-cols-3 gap-2">
                  {[['cash', 'ক্যাশ'], ['bkash_number', 'বিকাশ নম্বর'], ['bkash_pg', 'বিকাশ মার্চেন্ট']].map(([v, label]) => (
                    <button key={v} type="button" onClick={() => set('paymentModes', togglePaymentMode(form.paymentModes, v))}
                      className={`rounded-lg border-2 border-ink px-2 py-2 text-[12px] font-extrabold ${form.paymentModes.includes(v) ? 'bg-cmyk-y shadow-hard-sm' : 'bg-white'}`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {form.paymentModes.includes('bkash_number') && (
                <div><label className="label" htmlFor="bkashNumber">দোকানের বিকাশ নম্বর</label><input id="bkashNumber" className={inputCls} value={form.bkashNumber} onChange={(e) => set('bkashNumber', e.target.value)} placeholder="01XXX-XXXXXX" /></div>
              )}
              {error && <p className="rounded-lg border-2 border-rose-300 bg-rose-50 p-3 text-sm font-bold text-rose-700">{error}</p>}
              <button type="submit" disabled={busy} className="btn-hard w-full">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
                দোকান তৈরি করুন — ১৪ দিন ফ্রি
              </button>
            </form>
          )}

          {stage === 'error' && (
            <div className="mt-6">
              <p className="rounded-lg border-2 border-rose-300 bg-rose-50 p-3 text-sm font-bold text-rose-700">{error}</p>
              <Link to="/login" className="btn-hard mt-4 block w-full text-center">লগইন পেজে ফিরুন</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
