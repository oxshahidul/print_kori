import { Loader2, QrCode } from 'lucide-react';
import { useQrCode } from '../lib/useQrCode';

export default function QrCodeImage({ value, size = 220, pixelWidth = 640, className = '' }) {
  const { src, error } = useQrCode(value, pixelWidth);

  if (src) {
    return (
      <img
        src={src}
        width={size}
        height={size}
        alt={`QR code that opens ${value}`}
        className={className}
        draggable={false}
      />
    );
  }

  return (
    <div
      className={`grid place-items-center rounded-2xl bg-slate-50 text-slate-400 ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={error || 'Generating QR code'}
    >
      {error ? (
        <span className="flex flex-col items-center gap-2 px-4 text-center text-[11px] font-semibold">
          <QrCode className="h-6 w-6" aria-hidden="true" />
          {error}
        </span>
      ) : (
        <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
      )}
    </div>
  );
}
