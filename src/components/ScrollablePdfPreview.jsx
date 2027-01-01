import { useEffect, useRef, useState } from 'react';
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { AlertCircle, Loader2 } from 'lucide-react';

// Self-contained worker setup (do not rely on lib/pdf.js being imported first —
// the server-exact Word conversion path skips documentConverter entirely).
GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Vertically scrollable multi-page PDF preview for mobile.
 * Pages render lazily as they scroll into view (pdf.js document loaded once),
 * so long documents stay smooth on phones. At most `pageLimit` pages are
 * mounted; the parent can note that the full file still prints.
 */
export default function ScrollablePdfPreview({ blob, maxHeight = '68vh', pageLimit = 30 }) {
  const scrollRef = useRef(null);
  const slotRefs = useRef(new Map());
  const renderedRef = useRef(new Set());
  const pdfRef = useRef(null);
  const [pdf, setPdf] = useState(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let cancelled = false;
    let loadingTask = null;
    setPdf(null);
    setStatus('loading');
    renderedRef.current = new Set();
    slotRefs.current = new Map();

    (async () => {
      try {
        const buffer = await blob.arrayBuffer();
        if (cancelled) return;
        loadingTask = getDocument({ data: new Uint8Array(buffer) });
        const document = await loadingTask.promise;
        if (cancelled) {
          document.destroy().catch(() => {});
          return;
        }
        pdfRef.current = document;
        setPdf(document);
        setStatus('ready');
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
      if (loadingTask) loadingTask.destroy().catch(() => {});
      pdfRef.current = null;
    };
  }, [blob]);

  useEffect(() => {
    if (!pdf || !scrollRef.current) return undefined;
    const root = scrollRef.current;

    const renderPage = async (pageNum) => {
      if (renderedRef.current.has(pageNum)) return;
      renderedRef.current.add(pageNum);
      const slot = slotRefs.current.get(pageNum);
      const canvas = slot?.querySelector('canvas');
      if (!slot || !canvas) return;
      try {
        const page = await pdf.getPage(pageNum);
        const targetW = Math.max(240, slot.clientWidth || root.clientWidth || 320);
        const base = page.getViewport({ scale: 1 });
        const scale = (targetW * 1.8) / base.width;
        const viewport = page.getViewport({ scale });
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d', { alpha: false });
        await page.render({ canvasContext: ctx, viewport }).promise;
        canvas.style.opacity = '1';
      } catch {
        canvas.style.opacity = '0.25';
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const pageNum = Number(entry.target.dataset.page);
            if (pageNum) renderPage(pageNum);
          }
        }
      },
      { root, rootMargin: '600px 0px', threshold: 0 },
    );

    slotRefs.current.forEach((slot, pageNum) => {
      slot.dataset.page = String(pageNum);
      observer.observe(slot);
    });
    // Render the first page immediately even before observer fires.
    renderPage(1);

    return () => observer.disconnect();
  }, [pdf]);

  if (status === 'error') {
    return (
      <div className="grid place-items-center gap-1.5 rounded-2xl bg-rose-50 p-6 text-center text-rose-600">
        <AlertCircle className="h-6 w-6" />
        <p className="text-xs font-bold">এই PDF এর preview তৈরি করা যায়নি।</p>
      </div>
    );
  }

  const pagesToShow = pdf ? Math.min(pdf.numPages, pageLimit) : 0;

  return (
    <div
      ref={scrollRef}
      className="touch-pan-y space-y-3 overflow-y-auto overscroll-contain rounded-2xl bg-slate-200/60 p-2.5"
      style={{ maxHeight, WebkitOverflowScrolling: 'touch', scrollBehavior: 'smooth' }}
      role="region"
      aria-label="Document preview — scroll করে সব পেজ দেখুন"
    >
      {status === 'loading' && (
        <div className="grid place-items-center gap-2 py-14 text-teal-700">
          <Loader2 className="h-7 w-7 animate-spin" />
          <p className="text-xs font-bold text-slate-500">Preview তৈরি হচ্ছে...</p>
        </div>
      )}
      {pdf && Array.from({ length: pagesToShow }, (_, i) => i + 1).map((pageNum) => (
        <div key={pageNum} className="relative mx-auto w-full max-w-sm">
          <div
            ref={(el) => {
              if (el) slotRefs.current.set(pageNum, el);
              else slotRefs.current.delete(pageNum);
            }}
            data-page={pageNum}
            className="overflow-hidden rounded-lg bg-white shadow-md ring-1 ring-slate-900/10"
          >
            <canvas className="block h-auto w-full opacity-0 transition-opacity duration-300" role="img" aria-label={`পেজ ${pageNum}`} />
          </div>
          <span className="absolute right-2 top-2 rounded-full bg-slate-900/70 px-2 py-0.5 text-[10px] font-extrabold text-white">
            পেজ {pageNum}
          </span>
        </div>
      ))}
      {pdf && pdf.numPages > pageLimit && (
        <p className="py-2 text-center text-[11px] font-bold text-slate-500">
          প্রথম {pageLimit} পেজ দেখানো হয়েছে — অর্ডারে পুরো {pdf.numPages} পেজই ছাপা হবে।
        </p>
      )}
    </div>
  );
}
