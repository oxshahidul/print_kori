import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import Logo from './Logo';

// Present-system layout: every page uses the Bangla public header/footer
// (the old English desk header/nav was removed). The SaaS dashboard keeps
// its own sidebar layout and renders bare.
export default function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [hdrScrolled, setHdrScrolled] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => setHdrScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (location.pathname.startsWith('/dashboard')) {
    return <Outlet />;
  }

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
