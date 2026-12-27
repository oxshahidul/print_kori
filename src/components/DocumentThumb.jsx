import { useEffect, useState } from 'react';
import { FileText, Image as ImageIcon } from 'lucide-react';
import PdfPageView from './PdfPageView';

/**
 * Visual thumbnail for a stored document — first PDF page rendered by pdf.js,
 * or the image itself via an object URL.
 */
export default function DocumentThumb({ doc }) {
  const isPdf = doc.kind === 'pdf';
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (isPdf || !doc.blob) {
      setUrl(null);
      return undefined;
    }
    const objectUrl = URL.createObjectURL(doc.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [doc.blob, isPdf]);

  if (isPdf) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-gradient-to-b from-blue-50 via-slate-100 to-slate-200/80">
        <div className="absolute left-1/2 top-3 w-[66%] -translate-x-1/2 overflow-hidden rounded-md bg-white shadow-[0_10px_28px_-10px_rgba(15,23,42,0.35)] ring-1 ring-slate-200/70">
          <PdfPageView blob={doc.blob} pageNumber={1} quality={0.7} compact />
        </div>
      </div>
    );
  }

  if (!url || failed) {
    return (
      <div className="grid h-full w-full place-items-center bg-gradient-to-br from-slate-100 to-blue-50">
        <div className="flex flex-col items-center gap-1.5 text-slate-400">
          {isPdf ? <FileText className="h-8 w-8" /> : <ImageIcon className="h-8 w-8" />}
          {!url && !failed && <span className="text-[11px] font-medium">Loading preview…</span>}
          {failed && <span className="text-[11px] font-medium">Preview unavailable</span>}
        </div>
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={`Preview of ${doc.name}`}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
    />
  );
}
