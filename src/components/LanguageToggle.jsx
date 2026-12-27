import { Languages } from 'lucide-react';
import { useLanguage } from '../lib/i18n';

/**
 * Small header switch between English and Bangla. The control itself is never
 * translated so it always shows the language you will switch to.
 */
export default function LanguageToggle({ className = '' }) {
  const { language, toggleLanguage } = useLanguage();
  const isBangla = language === 'bn';
  const targetLabel = isBangla ? 'English' : 'বাংলা';
  return (
    <button
      type="button"
      onClick={toggleLanguage}
      data-no-translate
      translate="no"
      className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 ${className}`}
      aria-label={isBangla ? 'Switch language to English' : 'ভাষা বাংলায় বদলান'}
      title={isBangla ? 'Switch to English' : 'বাংলায় দেখুন'}
    >
      <Languages className="hidden h-4 w-4 text-blue-600 sm:block" aria-hidden="true" />
      <span>{targetLabel}</span>
    </button>
  );
}
