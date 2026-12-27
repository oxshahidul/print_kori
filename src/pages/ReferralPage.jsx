import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

export default function ReferralPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  useEffect(() => {
    if (code) {
      try { localStorage.setItem('printkori_ref', String(code).toUpperCase()); } catch { /* ignore */ }
    }
    navigate('/login', { replace: true });
  }, [code, navigate]);
  return null;
}
