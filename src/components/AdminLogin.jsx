import { useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { verifyAdminPin, unlockAdmin } from '../lib/auth';

export default function AdminLogin({ authInfo, onUnlocked }) {
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!pin) {
      setError('Enter your admin PIN to continue.');
      setShakeKey((key) => key + 1);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const valid = await verifyAdminPin(pin, authInfo);
      if (valid) {
        unlockAdmin();
        onUnlocked();
      } else {
        setError('That PIN is not correct. Please try again.');
        setShakeKey((key) => key + 1);
        setPin('');
      }
    } catch (err) {
      setError(err?.message || 'Could not verify your PIN. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="hero-glow relative flex min-h-[calc(100dvh-69px)] items-center justify-center overflow-hidden px-4 py-14 sm:px-6">
      <div className="bg-grid-soft pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -right-20 top-16 h-72 w-72 rounded-full bg-blue-200/40 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -left-24 bottom-10 h-64 w-64 rounded-full bg-sky-200/40 blur-3xl"
        aria-hidden="true"
      />

      <div className="animate-slide-up relative w-full max-w-md">
        <div className="card p-6 sm:p-8">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-[0_18px_36px_-14px_rgba(37,99,235,0.9)]">
            <Lock className="h-7 w-7" aria-hidden="true" />
          </div>

          <div className="mt-5 text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-600">
              Owner only
            </p>
            <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Private admin access
            </h1>
            <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-slate-500">
              Enter your admin PIN to manage documents, orders, prices and backups.
            </p>
          </div>

          <div key={shakeKey} className={shakeKey > 0 ? 'animate-shake' : ''}>
            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="admin-pin"
                  className="label text-center !text-slate-500"
                >
                  Admin PIN
                </label>
                <div className="relative">
                  <KeyRound
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-pin"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="current-password"
                    maxLength={8}
                    value={pin}
                    onChange={(event) => {
                      setPin(event.target.value.replace(/\D/g, '').slice(0, 8));
                      if (error) setError('');
                    }}
                    placeholder="4–8 digit PIN"
                    autoFocus
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? 'admin-pin-error' : undefined}
                    className={`input h-12 pl-10 pr-11 text-center text-lg font-bold tracking-[0.35em] placeholder:text-sm placeholder:font-medium placeholder:tracking-normal ${
                      error
                        ? '!border-rose-300 focus:!border-rose-400 focus:!ring-rose-500/10'
                        : ''
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((value) => !value)}
                    className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                    aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                  >
                    {showPin ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {error && (
                  <p
                    id="admin-pin-error"
                    role="alert"
                    className="mt-2 flex items-start gap-1.5 text-xs font-medium text-rose-600"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {error}
                  </p>
                )}
              </div>

              <button type="submit" className="btn btn-primary h-12 w-full text-[15px]" disabled={busy}>
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Verifying PIN…
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Unlock dashboard
                  </>
                )}
              </button>
            </form>
          </div>

          {authInfo?.isDefault && (
            <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-blue-100 bg-blue-50/70 p-3.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
              <p className="text-xs leading-relaxed text-slate-600">
                First time here? Your default PIN is{' '}
                <strong className="font-mono text-sm font-extrabold tracking-wider text-blue-700">
                  2580
                </strong>
                . Change it after unlocking in{' '}
                <strong className="font-semibold text-slate-700">Backup &amp; security</strong>.
              </p>
            </div>
          )}
        </div>

        <p className="mt-4 text-center text-xs leading-relaxed text-slate-400">
          The console stays unlocked for this browser tab only. Lock it any time from the dashboard.
        </p>
      </div>
    </section>
  );
}
