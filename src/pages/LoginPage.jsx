import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, Printer } from 'lucide-react';
import { cloudApi, setOwnerToken } from '../lib/cloudApi';

export default function LoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState('login'); // login | register
  const [form, setForm] = useState({
    email: '', password: '', shopName: '', phone: '', address: '',
    bkashNumber: '', paymentMode: 'cash_only',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [googleNote, setGoogleNote] = useState('');
  const [googleClientId, setGoogleClientId] = useState('');

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function onGoogle() {
    setError(''); setGoogleNote('');
    if (!googleClientId) {
      setGoogleNote('Google login ekhono configure hoy nai — email/password diye login korun.');
      return;
    }
    // Redirect OAuth flow (no popup): Google returns to /auth/google/callback?code=...
    const state = window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    try { sessionStorage.setItem('google_oauth_state', state); } catch { /* ignore */ }
    const params = new URLSearchParams({
      client_id: googleClientId,
      redirect_uri: `${window.location.origin}/auth/google/callback`,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    });
    window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  // Load Google Client ID (if configured on the server).
  useEffect(() => {
    let alive = true;
    fetch('/api/auth/google').then((x) => x.json())
      .then((res) => { if (alive && res?.clientId) setGoogleClientId(res.clientId); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      let referralCode = '';
      try { referralCode = localStorage.getItem('printkori_ref') || ''; } catch { /* ignore */ }
      const payload = mode === 'register'
        ? {
            email: form.email, password: form.password, shopName: form.shopName,
            phone: form.phone, address: form.address, bkashNumber: form.bkashNumber,
            paymentMode: form.paymentMode, bkashAutoPrint: form.paymentMode !== 'cash_only',
            referralCode: referralCode || undefined,
          }
        : { email: form.email, password: form.password };
      const res = mode === 'register' ? await cloudApi.register(payload) : await cloudApi.login(payload);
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
              <h1 className="font-bengali-head text-xl leading-none">দোকান মালিক লগইন</h1>
              <p className="mt-1.5 text-xs font-semibold text-slate-500">Gmail দিয়ে এক ক্লিকে, অথবা email/password দিয়ে শুরু করুন।</p>
            </div>
          </div>

          <button type="button" onClick={onGoogle} className="btn-hard-outline mt-6 w-full">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-white font-extrabold text-[#DB4437] ring-1 ring-slate-200">G</span>
            Google দিয়ে লগইন করুন
          </button>
          {googleNote && <p className="mt-3 rounded-lg border-2 border-dashed border-ink/30 bg-paper p-3 text-xs font-semibold leading-relaxed text-slate-600">{googleNote}</p>}

          <div className="my-5 flex items-center gap-3 text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
            <span className="h-px flex-1 bg-ink/15" /> অথবা email দিয়ে <span className="h-px flex-1 bg-ink/15" />
          </div>

          <div className="grid grid-cols-2 rounded-lg border-2 border-ink p-1">
            {[['login', 'লগইন'], ['register', 'নতুন দোকান']].map(([m, label]) => (
              <button key={m} type="button" onClick={() => { setMode(m); setError(''); }}
                className={`rounded-md py-2 text-sm font-extrabold transition ${mode === m ? 'bg-ink text-white' : 'text-slate-600 hover:bg-paper'}`}>
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={onSubmit} className="mt-5 space-y-3.5">
            {mode === 'register' && (
              <>
                <div><label className="label" htmlFor="shopName">দোকানের নাম *</label><input id="shopName" required className={inputCls} value={form.shopName} onChange={(e) => set('shopName', e.target.value)} placeholder="যেমন: রহিম প্রিন্ট হাউস" /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="label" htmlFor="phone">মোবাইল</label><input id="phone" className={inputCls} value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="01XXX-XXXXXX" /></div>
                  <div><label className="label" htmlFor="address">ঠিকানা</label><input id="address" className={inputCls} value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="বাজার, জেলা" /></div>
                </div>
                <div>
                  <span className="label">পেমেন্ট মোড</span>
                  <div className="grid grid-cols-3 gap-2">
                    {[['cash_only', 'শুধু ক্যাশ'], ['bkash_number', 'বিকাশ নম্বর'], ['bkash_pg', 'বিকাশ মার্চেন্ট']].map(([v, label]) => (
                      <button key={v} type="button" onClick={() => set('paymentMode', v)}
                        className={`rounded-lg border-2 border-ink px-2 py-2 text-[12px] font-extrabold ${form.paymentMode === v ? 'bg-cmyk-y shadow-hard-sm' : 'bg-white'}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11px] font-semibold leading-relaxed text-slate-500">
                    {form.paymentMode === 'cash_only' && 'গ্রাহক ক্যাশ দেবে, আপনি approve করলেই প্রিন্ট।'}
                    {form.paymentMode === 'bkash_number' && 'মার্চেন্ট লাগবে না — দোকানের বিকাশ নম্বর দিন। TranxID দেওয়া বিকাশ অর্ডার dashboard থেকে auto-print চালু থাকলে সরাসরি কিউতে যাবে।'}
                    {form.paymentMode === 'bkash_pg' && 'বিকাশ মার্চেন্ট PG checkout — callback success হলেই auto print (production এ merchant credential লাগবে, local এ demo mode)।'}
                  </p>
                </div>
                {form.paymentMode === 'bkash_number' && (
                  <div><label className="label" htmlFor="bkashNumber">দোকানের বিকাশ নম্বর</label><input id="bkashNumber" className={inputCls} value={form.bkashNumber} onChange={(e) => set('bkashNumber', e.target.value)} placeholder="01XXX-XXXXXX" /></div>
                )}
              </>
            )}
            <div><label className="label" htmlFor="email">Email *</label><input id="email" type="email" required className={inputCls} value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="you@gmail.com" /></div>
            <div><label className="label" htmlFor="password">Password *</label><input id="password" type="password" required minLength={6} className={inputCls} value={form.password} onChange={(e) => set('password', e.target.value)} placeholder="কমপক্ষে ৬ অক্ষর" /></div>
            {error && <p className="rounded-lg border-2 border-rose-300 bg-rose-50 p-3 text-sm font-bold text-rose-700">{error}</p>}
            <button type="submit" disabled={busy} className="btn-hard w-full">
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
              {mode === 'register' ? 'দোকান তৈরি করুন — ১৪ দিন ফ্রি' : 'Dashboard এ ঢুকুন'}
            </button>
          </form>
          <p className="mt-4 text-center text-[11px] font-semibold leading-relaxed text-slate-400">
            Login করার মাধ্যমে আপনি সেবার শর্তাবলীতে সম্মত হচ্ছেন। নতুন হলে ১৪ দিন ফ্রি ট্রায়াল।
          </p>
        </div>
        <p className="mt-4 text-center text-xs font-bold text-slate-500">
          Owner tools (photo/certificate/editor) আগের মতোই — <Link to="/photos" className="text-brand underline underline-offset-2">Photo Studio</Link> বা <Link to="/documents" className="text-brand underline underline-offset-2">Documents</Link> থেকে খুলতে পারবেন।
        </p>
      </div>
    </div>
  );
}
