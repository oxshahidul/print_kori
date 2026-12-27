import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AlertCircle, Loader2, Printer, RefreshCw } from 'lucide-react';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import PrintPage from './pages/PrintPage';
import PhotoPrintPage from './pages/PhotoPrintPage';
import GroupPhotoPage from './pages/GroupPhotoPage';
import CertificatePage from './pages/CertificatePage';
import EditorPage from './pages/EditorPage';
import DocumentEditorPage from './pages/DocumentEditorPage';
import OrdersPage from './pages/OrdersPage';
import PrintSheetPage from './pages/PrintSheetPage';
import AdminPage from './pages/AdminPage';
import NotFoundPage from './pages/NotFoundPage';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import GuidePage from './pages/GuidePage';
import CustomerOrderPage from './pages/CustomerOrderPage';
import TrackPage from './pages/TrackPage';
import DashboardPage from './pages/DashboardPage';
import ReferralPage from './pages/ReferralPage';
import { useApp } from './context/AppContext';

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const element = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  return null;
}

function BootScreen({ error }) {
  return (
    <div className="hero-glow grid min-h-dvh place-items-center px-4">
      <div className="card w-full max-w-md p-8 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-[0_18px_36px_-14px_rgba(37,99,235,0.9)]">
          {error ? (
            <AlertCircle className="h-7 w-7" aria-hidden="true" />
          ) : (
            <Printer className="h-7 w-7" aria-hidden="true" />
          )}
        </span>
        <h1 className="mt-5 text-xl font-extrabold tracking-tight text-slate-900">
          {error ? 'Could not open your print desk' : 'Opening your print desk…'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          {error ||
            'Loading your documents, orders and prices from this browser. Nothing leaves your device.'}
        </p>
        {error ? (
          <button type="button" className="btn btn-primary mt-6" onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Reload page
          </button>
        ) : (
          <div className="mt-6 flex items-center justify-center gap-2 text-sm font-semibold text-blue-600">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading local data
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const { ready, bootError } = useApp();

  if (!ready) return <BootScreen error={bootError} />;

  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/print-sheet" element={<PrintSheetPage />} />
        <Route element={<Layout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/desk" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/guide" element={<GuidePage />} />
          <Route path="/s/:slug" element={<CustomerOrderPage />} />
          <Route path="/track/:token" element={<TrackPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/r/:code" element={<ReferralPage />} />
          <Route path="/documents" element={<PrintPage />} />
          <Route path="/photos" element={<PhotoPrintPage />} />
          <Route path="/photos/mix" element={<GroupPhotoPage />} />
          <Route path="/editor" element={<EditorPage />} />
          <Route path="/document-editor" element={<DocumentEditorPage />} />
          <Route path="/certificates" element={<CertificatePage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
}
