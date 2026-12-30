import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Award,
  Brush,
  Camera,
  Files,
  LayoutDashboard,
  Menu,
  QrCode,
  ReceiptText,
  ShieldCheck,
  X,
} from 'lucide-react';
import Logo from './Logo';
import QrShareModal from './QrShareModal';
import LanguageToggle from './LanguageToggle';
import { useApp } from '../context/AppContext';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/documents', label: 'Documents', icon: Files },
  { to: '/photos', label: 'Photos', icon: Camera },
  { to: '/editor', label: 'Editor', icon: Brush },
  { to: '/certificates', label: 'Certificates', icon: Award },
  { to: '/orders', label: 'Orders', icon: ReceiptText },
];

function NavItem({ item, onNavigate, mobile = false }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        [
          'relative inline-flex items-center gap-1.5 rounded-xl text-[13px] font-semibold transition-all duration-200 xl:gap-2 xl:text-sm',
          mobile ? 'w-full px-4 py-3' : 'px-2 py-2 xl:px-3',
          isActive
            ? 'bg-blue-50 text-blue-700'
            : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900',
        ].join(' ')
      }
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      {item.label}
    </NavLink>
  );
}

export default function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [hdrScrolled, setHdrScrolled] = useState(false);
  const location = useLocation();
  const { orders } = useApp();
  const activeOrders = orders.filter((order) => ['pending', 'printing'].includes(order.status)).length;

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => setHdrScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isPublic = location.pathname === '/'
    || location.pathname.startsWith('/login')
    || location.pathname.startsWith('/guide')
    || location.pathname.startsWith('/s/')
    || location.pathname.startsWith('/track/')
    || location.pathname.startsWith('/dashboard');

  if (location.pathname.startsWith('/dashboard')) {
    return <Outlet />;
  }

  if (isPublic) {
    const onLanding = location.pathname === '/';
    return (
      <div className="paper-bg flex min-h-dvh flex-col text-ink">
        <header className={`sticky top-0 z-50 bg-white/85 backdrop-blur-xl transition-all duration-300 ${hdrScrolled ? 'border-b border-[#d5e6e1] shadow-[0_12px_30px_-26px_rgba(6,48,46,0.55)]' : 'border-b border-transparent'}`}>
          <div className={`mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 transition-all duration-300 sm:px-6 ${hdrScrolled ? 'h-16' : 'h-20'}`}>
            <Link to="/" aria-label="PrintKori home"><Logo /></Link>
            <nav className="ld-public-nav hidden items-center gap-6 text-sm font-bold text-slate-600 lg:flex" aria-label="Public navigation">
              {onLanding ? (
                <>
                  <a href="#how" className="hover:text-teal-700">কীভাবে চলবে</a>
                  <a href="#pay" className="hover:text-teal-700">পেমেন্ট</a>
                  <a href="#feat" className="hover:text-teal-700">সুবিধা</a>
                  <a href="#cost" className="hover:text-teal-700">খরচ</a>
                  <a href="#faq" className="hover:text-teal-700">জিজ্ঞাসা</a>
                </>
              ) : null}
              <Link to="/guide" className="hover:text-teal-700">এজেন্ট গাইড</Link>
            </nav>
            <div className="flex items-center gap-2 sm:gap-3">
              <Link to="/dashboard" className="hidden px-2 py-2 text-sm font-extrabold text-slate-600 hover:text-teal-700 sm:inline">ড্যাশবোর্ড</Link>
              <Link to="/login" className="hidden px-2 py-2 text-sm font-extrabold text-slate-600 hover:text-teal-700 sm:inline">লগইন</Link>
              <Link to="/login" className="btn-hard !px-5 !py-2.5 text-sm">ফ্রি দোকান খুলুন</Link>
              <button
                type="button"
                className="grid h-11 w-11 place-items-center rounded-xl bg-teal-50 text-teal-950 lg:hidden"
                aria-label="মেনু"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(!menuOpen)}
              >
                <Menu className="h-5 w-5" />
              </button>
            </div>
          </div>
          {menuOpen && (
            <nav className="border-t border-[#d5e6e1] bg-white px-4 py-3 lg:hidden" aria-label="Mobile navigation">
              <div className="mx-auto grid max-w-6xl gap-1 text-[15px] font-bold text-slate-700">
                {onLanding && (
                  <>
                    <a className="rounded-xl px-3 py-2.5 hover:bg-teal-50" href="#how" onClick={() => setMenuOpen(false)}>কীভাবে চলবে</a>
                    <a className="rounded-xl px-3 py-2.5 hover:bg-teal-50" href="#pay" onClick={() => setMenuOpen(false)}>পেমেন্ট</a>
                    <a className="rounded-xl px-3 py-2.5 hover:bg-teal-50" href="#feat" onClick={() => setMenuOpen(false)}>সুবিধা</a>
                    <a className="rounded-xl px-3 py-2.5 hover:bg-teal-50" href="#cost" onClick={() => setMenuOpen(false)}>খরচ</a>
                    <a className="rounded-xl px-3 py-2.5 hover:bg-teal-50" href="#faq" onClick={() => setMenuOpen(false)}>জিজ্ঞাসা</a>
                  </>
                )}
                <Link className="rounded-xl px-3 py-2.5 hover:bg-teal-50" to="/guide" onClick={() => setMenuOpen(false)}>এজেন্ট গাইড</Link>
                <Link className="rounded-xl px-3 py-2.5 hover:bg-teal-50" to="/dashboard" onClick={() => setMenuOpen(false)}>ড্যাশবোর্ড</Link>
                <Link className="rounded-xl px-3 py-2.5 hover:bg-teal-50" to="/login" onClick={() => setMenuOpen(false)}>লগইন</Link>
              </div>
            </nav>
          )}
        </header>
        <main className="flex-1"><Outlet /></main>
        <footer className="bg-teal-950 text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-7 sm:px-6">
            <span className="inline-flex items-center gap-2.5"><Logo dark /> <span className="text-xs font-semibold text-white/50">© {new Date().getFullYear()} PrintKori · QR প্রিন্ট দোকানের জন্য</span></span>
            <span className="flex flex-wrap gap-5 text-sm font-bold text-white/70">
              <Link to="/guide" className="hover:text-emerald-300">এজেন্ট গাইড</Link>
              <Link to="/dashboard" className="hover:text-emerald-300">ড্যাশবোর্ড</Link>
              <Link to="/login" className="hover:text-emerald-300">লগইন</Link>
            </span>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="rounded-xl" aria-label="PrintKori home">
            <Logo />
          </Link>

          <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => (
              <span key={item.to} className="relative">
                <NavItem item={item} />
                {item.to === '/orders' && activeOrders > 0 && (
                  <span className="pointer-events-none absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                    {activeOrders}
                  </span>
                )}
              </span>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <LanguageToggle />
            <button
              type="button"
              className="icon-btn h-10 w-10"
              onClick={() => setQrOpen(true)}
              aria-label="Show QR code for this page"
              title="Scan QR to open this page"
            >
              <QrCode className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            <button
              type="button"
              className="icon-btn lg:hidden"
              onClick={() => setMenuOpen((value) => !value)}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div
            id="mobile-menu"
            className="animate-fade-in absolute inset-x-0 top-full border-b border-slate-200 bg-white/97 px-4 pb-5 pt-3 shadow-[0_24px_40px_-24px_rgba(15,23,42,0.3)] backdrop-blur-xl lg:hidden"
          >
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => (
                <span key={item.to} className="flex items-center justify-between">
                  <NavItem item={item} mobile onNavigate={() => setMenuOpen(false)} />
                  {item.to === '/orders' && activeOrders > 0 && (
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                      {activeOrders} active
                    </span>
                  )}
                </span>
              ))}
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-auto border-t border-slate-200/80 bg-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.3fr_1fr_1fr] lg:px-8">
          <div>
            <Logo />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-500">
              A private print desk for your own documents, passport photos and certificates. Upload,
              choose your settings, see the cost instantly, print directly and keep every job
              organised.
            </p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Explore</p>
            <ul className="mt-3 space-y-2 text-sm font-medium text-slate-600">
              <li>
                <Link to="/dashboard" className="transition hover:text-blue-600">
                  PrintKori dashboard
                </Link>
              </li>
              <li>
                <Link to="/documents" className="transition hover:text-blue-600">
                  My documents
                </Link>
              </li>
              <li>
                <Link to="/photos" className="transition hover:text-blue-600">
                  Passport &amp; press photos
                </Link>
              </li>
              <li>
                <Link to="/editor" className="transition hover:text-blue-600">
                  Visual editor studio
                </Link>
              </li>
              <li>
                <Link to="/document-editor" className="transition hover:text-blue-600">
                  Document editor studio
                </Link>
              </li>
              <li>
                <Link to="/certificates" className="transition hover:text-blue-600">
                  Certificate studio
                </Link>
              </li>
              <li>
                <Link to="/orders" className="transition hover:text-blue-600">
                  Print orders
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Privacy</p>
            <div className="mt-3 flex gap-3 rounded-2xl border border-blue-100 bg-blue-50/60 p-3.5">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
              <p className="text-xs leading-relaxed text-slate-600">
                Files, photos, orders and prices stay in this browser using IndexedDB. Nothing is
                uploaded to an external server — even the QR code is generated on your device.
              </p>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-100">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <span>© {new Date().getFullYear()} My Smart Print. Personal use only.</span>
            <span>Built for one person, one printer, zero clutter.</span>
          </div>
        </div>
      </footer>

      {qrOpen && <QrShareModal onClose={() => setQrOpen(false)} />}
    </div>
  );
}
