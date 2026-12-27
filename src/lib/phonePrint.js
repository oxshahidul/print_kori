import { useEffect, useState } from 'react';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function isLocalHostUrl(url) {
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Phones/tablets (and touch devices with a compact screen) get the dedicated
 * print sheet so the print button is a direct, reliable tap target.
 */
export function prefersPrintSheet() {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua)) return true;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  return Boolean(coarse && window.innerWidth <= 1024);
}

export function printSheetPath(orderId) {
  return `/print-sheet?order=${encodeURIComponent(orderId)}`;
}

/**
 * Finds the LAN address of the computer running this Vite dev/preview server.
 * The phone link keeps the current page path so scanning opens the same page.
 */
export function useLanShare(pathSuffix = '') {
  const local = typeof window !== 'undefined' && isLocalHostUrl(window.location.href);
  const [state, setState] = useState({ urls: [], checked: !local });

  useEffect(() => {
    if (!local) {
      setState({ urls: [], checked: true });
      return undefined;
    }
    let alive = true;
    setState((current) => ({ ...current, checked: false }));
    fetch('/__print-bridge/lan-urls', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null;
        const type = response.headers.get('content-type') || '';
        if (!type.includes('json')) return null;
        return response.json();
      })
      .then((data) => {
        if (!alive) return;
        const urls = Array.isArray(data?.urls)
          ? data.urls.filter((url) => typeof url === 'string' && /^https?:\/\//i.test(url))
          : [];
        setState({ urls, checked: true });
      })
      .catch(() => {
        if (alive) setState({ urls: [], checked: true });
      });
    return () => {
      alive = false;
    };
  }, [local]);

  const path = pathSuffix || `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const links = state.urls.map((base) => `${base.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`);
  return {
    local,
    checked: state.checked,
    lanUrls: state.urls,
    lanLinks: links,
    lanLink: links[0] || '',
  };
}
