import { useEffect, useRef, useState } from 'react';
import { getDocument } from 'pdfjs-dist';
import { AlertCircle, Loader2 } from 'lucide-react';

/**
 * Renders one page of a PDF blob onto a canvas using pdf.js.
 * `quality` controls the canvas pixel density relative to the 72-dpi PDF page.
 */
export default function PdfPageView({
  blob,
  pageNumber = 1,
  renderScale = 1,
  quality = 1.8,
  className = '',
  compact = false,
}) {
  const canvasRef = useRef(null);
  const [pdf, setPdf] = useState(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let cancelled = false;
    let loadingTask = null;
    setPdf(null);
    setStatus('loading');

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
        setPdf(document);
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
      if (loadingTask) loadingTask.destroy().catch(() => {});
    };
  }, [blob]);

  useEffect(() => {
    if (!pdf) return undefined;
    let cancelled = false;
    let renderTask = null;

    (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale: renderScale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext('2d', { alpha: false });
        canvas.width = Math.max(1, Math.floor(viewport.width * quality));
        canvas.height = Math.max(1, Math.floor(viewport.height * quality));
        renderTask = page.render({
          canvasContext: context,
          viewport,
          transform: quality !== 1 ? [quality, 0, 0, quality, 0, 0] : null,
        });
        await renderTask.promise;
        if (!cancelled) setStatus('ready');
      } catch (error) {
        if (!cancelled && error?.name !== 'RenderingCancelledException') {
          setStatus('error');
        }
      }
    })();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // Rendering already finished.
        }
      }
    };
  }, [pdf, pageNumber, renderScale, quality]);

  return (
    <div className={`relative overflow-hidden bg-white ${className}`}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`PDF page ${pageNumber}`}
        className={`block h-auto w-full bg-white transition-opacity duration-300 ${
          status === 'ready' ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {status === 'loading' && (
        <div className="absolute inset-0 grid min-h-32 place-items-center bg-slate-50/90">
          {compact ? (
            <Loader2 className="h-6 w-6 animate-spin text-blue-500" aria-hidden="true" />
          ) : (
            <div className="flex flex-col items-center gap-2 text-blue-500">
              <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
              <span className="text-xs font-semibold text-slate-500">Rendering page…</span>
            </div>
          )}
        </div>
      )}

      {status === 'error' && (
        <div className="absolute inset-0 grid min-h-32 place-items-center bg-slate-50 p-4 text-center">
          <div className="flex flex-col items-center gap-1.5 text-slate-500">
            <AlertCircle className="h-6 w-6 text-rose-400" aria-hidden="true" />
            <span className="text-xs font-medium">Preview unavailable for this page.</span>
          </div>
        </div>
      )}
    </div>
  );
}
