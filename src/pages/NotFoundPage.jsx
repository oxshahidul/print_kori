import { Link } from 'react-router-dom';
import { ArrowLeft, FileQuestion } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="grid min-h-[60vh] place-items-center bg-slate-50 px-4 py-16">
      <div className="card max-w-md p-8 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-blue-600">
          <FileQuestion className="h-6 w-6" aria-hidden="true" />
        </span>
        <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-blue-600">404</p>
        <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900">
          This page slipped off the tray
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          The page you were looking for does not exist. Head back to your print desk.
        </p>
        <Link to="/" className="btn btn-primary mt-6">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to home
        </Link>
      </div>
    </div>
  );
}
