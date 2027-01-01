import { Link } from 'react-router-dom';
import { ArrowLeft, FileQuestion } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="paper-bg grid min-h-[60vh] place-items-center px-4 py-16">
      <div className="card-hard max-w-md p-8 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-teal-50 text-teal-700">
          <FileQuestion className="h-6 w-6" aria-hidden="true" />
        </span>
        <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-teal-700">404</p>
        <h1 className="font-bengali-head mt-1.5 text-2xl tracking-tight text-slate-900">
          পেজটি পাওয়া যায়নি
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          আপনি যে পেজটি খুঁজছেন তা নেই। PrintKori হোমপেজে ফিরে যান।
        </p>
        <Link to="/" className="btn-hard mt-6">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          হোমে ফিরুন
        </Link>
      </div>
    </div>
  );
}
