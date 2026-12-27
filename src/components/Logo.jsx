import { Printer } from 'lucide-react';

export default function Logo({ onClick, dark = false }) {
  return (
    <span className="inline-flex items-center gap-2.5" onClick={onClick}>
      <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-lg shadow-teal-600/30">
        <Printer className="h-[21px] w-[21px]" strokeWidth={2.2} aria-hidden="true" />
        <span className="absolute -right-1 -top-1 grid h-3 w-3 place-items-center rounded-full bg-cmyk-y ring-2 ring-white">
          <span className="h-1 w-1 rounded-full bg-ink" />
        </span>
      </span>
      <span className="flex flex-col leading-none">
        <span className={`text-[18px] font-extrabold tracking-[-0.02em] font-bengali-head ${dark ? 'text-white' : 'text-ink'}`}>
          প্রিন্ট<span className="text-brand">করি</span>
        </span>
        <span className={`mt-1 text-[9px] font-bold uppercase tracking-[0.2em] ${dark ? 'text-white/60' : 'text-slate-400'}`}>
          PrintKori
        </span>
      </span>
    </span>
  );
}
