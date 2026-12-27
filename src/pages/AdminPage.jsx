import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Files,
  IndianRupee,
  LayoutDashboard,
  Loader2,
  Lock,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import AdminLogin from '../components/AdminLogin';
import AdminOverview from '../components/AdminOverview';
import AdminPricing from '../components/AdminPricing';
import AdminBackup from '../components/AdminBackup';
import DocumentLibrary from '../components/DocumentLibrary';
import OrdersManager from '../components/OrdersManager';
import { useToast } from '../context/ToastContext';
import { getAdminAuth, isAdminUnlocked, lockAdmin } from '../lib/auth';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'documents', label: 'Documents', icon: Files },
  { id: 'orders', label: 'Orders', icon: ReceiptText },
  { id: 'pricing', label: 'Pricing', icon: IndianRupee },
  { id: 'backup', label: 'Backup & security', icon: ShieldCheck },
];

export default function AdminPage() {
  const toast = useToast();
  const [authed, setAuthed] = useState(() => isAdminUnlocked());
  const [authInfo, setAuthInfo] = useState(null);
  const [checking, setChecking] = useState(true);
  const [authError, setAuthError] = useState('');
  const [tab, setTab] = useState('overview');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const auth = await getAdminAuth();
        if (!alive) return;
        setAuthInfo(auth);
        setChecking(false);
      } catch (error) {
        if (!alive) return;
        setAuthError(error?.message || 'Could not load admin access.');
        setChecking(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const handleUnlocked = () => {
    setAuthed(true);
    setTab('overview');
    toast.success('Welcome back. Admin console unlocked.');
  };

  const handleLock = () => {
    lockAdmin();
    setAuthed(false);
    setTab('overview');
    toast.info('Admin console locked.');
  };

  if (checking) {
    return (
      <div className="grid min-h-[60vh] place-items-center bg-slate-50 px-4">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin text-blue-600" aria-hidden="true" />
          <p className="text-sm font-semibold">Preparing your private console…</p>
        </div>
      </div>
    );
  }

  if (authError) {
    return (
      <div className="grid min-h-[60vh] place-items-center bg-slate-50 px-4 py-12">
        <div className="card max-w-md p-7 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose-50 text-rose-600">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-lg font-extrabold text-slate-900">
            Admin access could not be loaded
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">{authError}</p>
          <button type="button" className="btn btn-primary mt-5" onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (!authed) {
    return <AdminLogin authInfo={authInfo} onUnlocked={handleUnlocked} />;
  }

  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <section className="mx-auto max-w-7xl px-4 py-7 sm:px-6 sm:py-9 lg:px-8">
        {/* Dashboard header */}
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-slate-900 via-[#0d214d] to-blue-900 p-6 text-white shadow-[0_36px_80px_-40px_rgba(15,23,42,0.85)] sm:p-8">
          <div
            className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-blue-500/35 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-sky-400/20 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="bg-dots-soft pointer-events-none absolute bottom-4 right-8 h-24 w-32 opacity-20"
            aria-hidden="true"
          />

          <div className="relative flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/10 text-sky-300 ring-1 ring-white/15">
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-sky-300">
                  Owner workspace
                </p>
                <h1 className="mt-1 text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">
                  Admin console
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
                  Welcome back. Everything you need to run your personal print desk is right here.
                </p>
                <p className="mt-2 text-[11px] font-medium text-slate-400">{today}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLock}
              className="btn h-10 shrink-0 self-start border border-white/15 bg-white/10 px-4 text-xs text-white backdrop-blur transition hover:bg-white/20 xl:self-center"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Lock console
            </button>
          </div>
        </div>

        {authInfo?.isDefault && (
          <div className="animate-fade-in mt-4 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-xs font-medium leading-relaxed text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              You are using the default admin PIN{' '}
              <strong className="font-mono font-extrabold">2580</strong>. Change it to keep your
              dashboard private.
            </p>
            <button
              type="button"
              className="btn h-8 shrink-0 self-start bg-white px-3 text-xs text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100 sm:self-auto"
              onClick={() => setTab('backup')}
            >
              Update PIN
            </button>
          </div>
        )}

        {/* Tabs */}
        <div
          className="no-scrollbar mt-5 flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-sm"
          role="tablist"
          aria-label="Admin sections"
        >
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-[13px] font-bold transition-all duration-200 xl:flex-1 ${
                  active
                    ? 'bg-blue-600 text-white shadow-[0_10px_22px_-12px_rgba(37,99,235,0.9)]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Tab content */}
        <div key={tab} className="animate-fade-in mt-5">
          {tab === 'overview' && <AdminOverview onNavigate={setTab} />}
          {tab === 'documents' && <DocumentLibrary />}
          {tab === 'orders' && <OrdersManager />}
          {tab === 'pricing' && <AdminPricing />}
          {tab === 'backup' && (
            <AdminBackup authInfo={authInfo} onAuthChange={setAuthInfo} />
          )}
        </div>
      </section>
    </div>
  );
}
