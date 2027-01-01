import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import GoogleCallbackPage from './pages/GoogleCallbackPage';
import GuidePage from './pages/GuidePage';
import CustomerOrderPage from './pages/CustomerOrderPage';
import TrackPage from './pages/TrackPage';
import DashboardPage from './pages/DashboardPage';
import ReferralPage from './pages/ReferralPage';
import NotFoundPage from './pages/NotFoundPage';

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

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/google/callback" element={<GoogleCallbackPage />} />
          <Route path="/guide" element={<GuidePage />} />
          <Route path="/s/:slug" element={<CustomerOrderPage />} />
          <Route path="/track/:token" element={<TrackPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/r/:code" element={<ReferralPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
}
