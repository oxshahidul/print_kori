import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  RotateCcw,
  ScanLine,
  Smartphone,
} from 'lucide-react';
import Modal from './Modal';
import { useToast } from '../context/ToastContext';
import { useLanShare } from '../lib/phonePrint';
import { useQrCode } from '../lib/useQrCode';

function isLocalhostUrl(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  } catch {
    return false;
  }
}

/**
 * Shows a scannable QR code for the current page. The link can be edited (for
 * example to swap localhost for a LAN address) and the QR updates instantly.
 */
export default function QrShareModal({ onClose, initialUrl = '' }) {
  const toast = useToast();
  const location = useLocation();
  const currentUrl = `${window.location.origin}${location.pathname}${location.search}${location.hash}`;
  const lan = useLanShare(`${location.pathname}${location.search}${location.hash}`);
  const [targetUrl, setTargetUrl] = useState(initialUrl || currentUrl);
  const [edited, setEdited] = useState(false);
  const [copied, setCopied] = useState(false);
  const resetUrl = lan.lanLink || currentUrl;

  // When the site is opened on localhost, automatically put the computer's LAN
  // address in the QR code so a phone camera opens the same page straight away.
  useEffect(() => {
    if (!edited && lan.lanLink && isLocalhostUrl(targetUrl)) {
      setTargetUrl(lan.lanLink);
    }
  }, [edited, lan.lanLink, targetUrl]);

  const cleanUrl = targetUrl.trim();
  const { src: qrSrc, error: qrError } = useQrCode(cleanUrl, 720);

  const copyLink = async () => {
    if (!cleanUrl) {
      toast.error('Enter a page link first.');
      return;
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(cleanUrl);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      try {
        const area = document.createElement('textarea');
        area.value = cleanUrl;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand('copy');
        area.remove();
        if (!ok) throw new Error('Copy failed');
      } catch {
        toast.error('Could not copy automatically. Select the link text and copy it manually.');
        return;
      }
    }
    setCopied(true);
    toast.success('Page link copied.');
    window.setTimeout(() => setCopied(false), 2200);
  };

  const downloadQr = () => {
    if (!qrSrc) return;
    const link = document.createElement('a');
    link.href = qrSrc;
    link.download = 'my-smart-print-qr.png';
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast.success('QR code image downloaded.');
  };

  const openLink = () => {
    if (!cleanUrl) return;
    try {
      const url = new URL(cleanUrl);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported protocol');
      window.open(url.href, '_blank', 'noopener,noreferrer');
    } catch {
      toast.error('Enter a full http:// or https:// link to open it.');
    }
  };

  return (
    <Modal
      onClose={onClose}
      size="md"
      title="Scan to open this page"
      subtitle="Your private QR code — works offline without any QR service."
    >
      <div className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-col items-center">
          <div className="relative rounded-[1.75rem] border border-slate-200 bg-white p-4 shadow-[0_20px_50px_-30px_rgba(15,23,42,0.45)]">
            <span className="pointer-events-none absolute left-2 top-2 h-5 w-5 rounded-tl-lg border-l-2 border-t-2 border-blue-500" aria-hidden="true" />
            <span className="pointer-events-none absolute right-2 top-2 h-5 w-5 rounded-tr-lg border-r-2 border-t-2 border-blue-500" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-2 left-2 h-5 w-5 rounded-bl-lg border-b-2 border-l-2 border-blue-500" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-2 right-2 h-5 w-5 rounded-br-lg border-b-2 border-r-2 border-blue-500" aria-hidden="true" />
            {qrSrc ? (
              <img
                src={qrSrc}
                width={224}
                height={224}
                alt={`QR code that opens ${cleanUrl}`}
                className="block h-[224px] w-[224px] rounded-xl"
                draggable={false}
              />
            ) : (
              <div className="grid h-[224px] w-[224px] place-items-center rounded-xl bg-slate-50 p-4 text-center text-xs font-semibold text-slate-500">
                {qrError || 'Creating QR code…'}
              </div>
            )}
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-center text-xs font-semibold text-slate-500">
            <ScanLine className="h-4 w-4 text-blue-600" aria-hidden="true" />
            Scan with your phone camera to open this exact page.
          </p>
        </div>

        <div>
          <label htmlFor="qr-target-url" className="label">
            Link inside this QR code
          </label>
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Link2
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="qr-target-url"
                type="url"
                value={targetUrl}
                onChange={(event) => {
                  setEdited(true);
                  setTargetUrl(event.target.value);
                }}
                placeholder="https://example.com/"
                className="input h-11 py-2 pl-9 text-xs font-medium"
                spellCheck="false"
                autoComplete="off"
              />
            </div>
            {targetUrl !== resetUrl && (
              <button
                type="button"
                className="icon-btn h-11 w-11"
                onClick={() => {
                  setEdited(false);
                  setTargetUrl(resetUrl);
                }}
                title="Reset to this page"
                aria-label="Reset QR link to this page"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <p className="mt-2 break-all rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-medium leading-relaxed text-slate-500">
            {cleanUrl || 'No link entered'}
          </p>
          {lan.lanLinks.length > 0 && (
            <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800">
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                Phone Wi-Fi {lan.lanLinks.length === 1 ? 'link' : 'links'} found for this page
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {lan.lanLinks.map((link) => (
                  <button
                    key={link}
                    type="button"
                    onClick={() => {
                      setEdited(false);
                      setTargetUrl(link);
                    }}
                    className={`max-w-full cursor-pointer truncate rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                      cleanUrl === link
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100'
                    }`}
                    title={`Use ${link} in the QR code`}
                  >
                    {link}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {isLocalhostUrl(cleanUrl) && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <p className="text-xs leading-relaxed text-amber-800">
              This link points to <strong className="font-bold">localhost</strong>, which only works
              on this computer. Run the site on the computer with{' '}
              <code className="rounded bg-white/70 px-1 py-0.5 font-mono text-[11px] font-bold">
                npm run dev
              </code>{' '}
              (it listens on your Wi-Fi automatically) and open this QR window again — your phone
              link will appear here. You can also type your computer&apos;s network address above,
              or deploy the site and scan the live link.
            </p>
          </div>
        )}

        <div className="grid gap-2.5 sm:grid-cols-3">
          <button type="button" className="btn btn-primary h-11" onClick={copyLink}>
            {copied ? (
              <Check className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
            {copied ? 'Copied' : 'Copy link'}
          </button>
          <button type="button" className="btn btn-secondary h-11" onClick={downloadQr} disabled={!qrSrc}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Download QR
          </button>
          <button type="button" className="btn btn-secondary h-11" onClick={openLink}>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            Test link
          </button>
        </div>
      </div>
    </Modal>
  );
}
