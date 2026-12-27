import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/**
 * Generates a high-resolution PNG data URL for the supplied link using the
 * bundled qrcode library — no external QR service or network request is used.
 */
export function useQrCode(value, pixelWidth = 640) {
  const [state, setState] = useState({ src: '', error: '' });

  useEffect(() => {
    let alive = true;
    const text = String(value || '').trim();
    if (!text) {
      setState({ src: '', error: 'Enter a page link to create a QR code.' });
      return undefined;
    }
    setState((current) => ({ ...current, error: '' }));
    QRCode.toDataURL(text, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: Math.max(240, Math.min(1200, Number(pixelWidth) || 640)),
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((src) => {
        if (alive) setState({ src, error: '' });
      })
      .catch(() => {
        if (alive) setState({ src: '', error: 'Could not create a QR code for this link.' });
      });
    return () => {
      alive = false;
    };
  }, [value, pixelWidth]);

  return state;
}
