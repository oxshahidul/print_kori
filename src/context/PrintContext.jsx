import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const PrintContext = createContext(null);
let jobSeq = 0;

/**
 * Hosts a temporary print-only DOM tree on <body>, waits for every page image
 * and font to settle, then opens the browser's print dialog. The normal app is
 * hidden at print time through the @media print rules in index.css.
 */
export function PrintProvider({ children }) {
  const [job, setJob] = useState(null);
  const activeRef = useRef(null);

  const printJob = useCallback(
    (element, options = {}) =>
      new Promise((resolve, reject) => {
        const previous = activeRef.current;
        if (previous) previous.reject(new Error('Printing was replaced by a newer job.'));
        const next = {
          id: (jobSeq += 1),
          element,
          pageCss: options.pageCss || '',
          resolve,
          reject,
        };
        activeRef.current = next;
        setJob(next);
      }),
    [],
  );

  useEffect(() => {
    if (!job) return undefined;
    let cancelled = false;
    let finished = false;

    const finish = (error) => {
      if (finished || cancelled) return;
      finished = true;
      window.removeEventListener('afterprint', handleAfterPrint);
      if (activeRef.current?.id === job.id) activeRef.current = null;
      setJob((current) => (current && current.id === job.id ? null : current));
      if (error) job.reject(error);
      else job.resolve({ ok: true });
    };

    const handleAfterPrint = () => finish();

    const run = async () => {
      try {
        // Let React commit the portal and the browser apply the print styles.
        await new Promise((resolve) => {
          window.requestAnimationFrame(() => window.requestAnimationFrame(resolve));
        });

        const root = document.querySelector(`.print-root[data-print-job="${job.id}"]`);
        if (!root) throw new Error('The print sheet could not be prepared. Please try again.');

        const images = Array.from(root.querySelectorAll('img'));
        await Promise.all(
          images.map(
            (img) =>
              new Promise((resolve, reject) => {
                if (img.complete && img.naturalWidth > 0) {
                  resolve();
                  return;
                }
                let timer = null;
                const cleanup = () => {
                  if (timer) window.clearTimeout(timer);
                  img.removeEventListener('load', onLoad);
                  img.removeEventListener('error', onError);
                };
                const onLoad = () => {
                  cleanup();
                  resolve();
                };
                const onError = () => {
                  cleanup();
                  reject(new Error('A page image could not be loaded for printing.'));
                };
                timer = window.setTimeout(() => {
                  cleanup();
                  reject(new Error('Preparing the print sheet took too long. Please try again.'));
                }, 10000);
                img.addEventListener('load', onLoad);
                img.addEventListener('error', onError);
                if (img.complete && img.naturalWidth > 0) {
                  cleanup();
                  resolve();
                }
              }),
          ),
        );

        if (cancelled) return;
        if (document.fonts?.ready) {
          try {
            await document.fonts.ready;
          } catch {
            // Font loading is best-effort.
          }
        }
        // A tiny pause makes sure freshly decoded data-URL images are paintable.
        await new Promise((resolve) => window.setTimeout(resolve, 40));
        if (cancelled) return;

        window.addEventListener('afterprint', handleAfterPrint, { once: true });
        window.print();
        // Some browsers return from window.print() before the dialog closes and
        // fire afterprint later. Keep the print tree around briefly, then tidy up.
        await new Promise((resolve) => window.setTimeout(resolve, 350));
        if (!cancelled && !finished) finish();
      } catch (error) {
        if (!cancelled) finish(error);
      }
    };

    run();

    return () => {
      cancelled = true;
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [job]);

  return (
    <PrintContext.Provider value={{ printJob }}>
      {children}
      {job
        ? createPortal(
            <div className="print-root" data-print-job={job.id} aria-hidden="true">
              <style>{job.pageCss}</style>
              {job.element}
            </div>,
            document.body,
          )
        : null}
    </PrintContext.Provider>
  );
}

export function usePrint() {
  const context = useContext(PrintContext);
  if (!context) throw new Error('usePrint must be used inside PrintProvider.');
  return context;
}
