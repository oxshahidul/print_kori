import { HardDrive, ShieldCheck } from 'lucide-react';
import DocumentLibrary from '../components/DocumentLibrary';

export default function PrintPage() {
  return (
    <div className="bg-slate-50">
      <section className="border-b border-slate-200/70 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-600">
                Print studio
              </p>
              <h1 className="mt-1.5 text-3xl font-extrabold tracking-[-0.03em] text-slate-900 sm:text-4xl">
                My documents
              </h1>
              <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-500">
                Drop any document format — PDF, Word, Excel, PowerPoint, text, images and more — and
                it is converted privately into print-ready pages. Tap{' '}
                <span className="font-semibold text-slate-700">Print options</span> to build an
                order, or edit the text or pages before printing.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                Stored on this device only
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                <HardDrive className="h-3.5 w-3.5 text-blue-500" aria-hidden="true" />
                All formats · auto-converted
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <DocumentLibrary />
      </section>
    </div>
  );
}
