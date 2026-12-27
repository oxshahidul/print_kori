import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

const modalStack = [];

const SIZE_CLASSES = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-xl',
  lg: 'sm:max-w-3xl',
  xl: 'sm:max-w-4xl',
  '2xl': 'sm:max-w-5xl',
  '3xl': 'sm:max-w-6xl',
};

export default function Modal({
  open = true,
  onClose,
  title,
  subtitle,
  headerContent,
  children,
  size = 'lg',
  bodyClassName = '',
}) {
  const idRef = useRef(Symbol('modal'));
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const id = idRef.current;
    modalStack.push(id);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (event) => {
      if (event.key === 'Escape' && modalStack[modalStack.length - 1] === id) {
        event.preventDefault();
        closeRef.current?.();
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      const index = modalStack.lastIndexOf(id);
      if (index >= 0) modalStack.splice(index, 1);
      window.removeEventListener('keydown', handleKey);
      if (modalStack.length === 0) document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={typeof title === 'string' ? title : 'Dialog'}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close dialog"
        className="animate-fade-in absolute inset-0 h-full w-full cursor-default bg-slate-950/45 backdrop-blur-[3px]"
        onClick={() => closeRef.current?.()}
      />
      <div
        className={`animate-modal-in relative z-10 flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-[0_32px_80px_-24px_rgba(15,23,42,0.55)] sm:rounded-3xl ${
          SIZE_CLASSES[size] || SIZE_CLASSES.lg
        }`}
      >
        {(title || headerContent) && (
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6 sm:py-5">
            {headerContent || (
              <div className="min-w-0">
                <h2 className="truncate text-lg font-bold tracking-tight text-slate-900">{title}</h2>
                {subtitle && <p className="mt-0.5 truncate text-sm text-slate-500">{subtitle}</p>}
              </div>
            )}
            <button
              type="button"
              onClick={() => closeRef.current?.()}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close dialog"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}
        <div className={`thin-scrollbar min-h-0 flex-1 overflow-y-auto ${bodyClassName}`}>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
