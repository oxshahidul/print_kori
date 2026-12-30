import { useRef, useState } from 'react';
import { CloudUpload, FolderOpen, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { DOCUMENT_FORMAT_DETAILS } from '../lib/documentConverter';
import { openPicker } from '../lib/filePicker';

export default function UploadZone({ compact = false }) {
  const { uploadDocuments } = useApp();
  const toast = useToast();
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, name: '' });

  const handleFiles = async (fileList) => {
    if (busy) return;
    const files = Array.from(fileList || []);
    if (!files.length) return;

    setBusy(true);
    setProgress({ done: 0, total: files.length, name: files[0]?.name || '' });
    try {
      const { added, errors } = await uploadDocuments(files, (done, total, name) => {
        setProgress({ done, total, name });
      });

      if (added.length > 0) {
        toast.success(
          `${added.length} document${added.length === 1 ? '' : 's'} added. ${
            added.length === 1 ? 'It is' : 'They are'
          } ready to print or edit.`,
        );
      }
      errors.slice(0, 3).forEach((item) => {
        toast.error(`${item.name}: ${item.message}`);
      });
      if (errors.length > 3) {
        toast.error(`${errors.length - 3} more file(s) could not be added.`);
      }
    } catch (error) {
      toast.error(error?.message || 'Upload failed. Please try again.');
    } finally {
      setBusy(false);
      setProgress({ done: 0, total: 0, name: '' });
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const onDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    if (!busy) handleFiles(event.dataTransfer?.files);
  };

  const onDragOver = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!busy) setDragging(true);
  };

  const onDragLeave = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
  };

  const openUploadPicker = () => {
    if (busy) return;
    void openPicker({
      input: inputRef.current,
      multiple: true,
      onFiles: (files) => handleFiles(files),
    });
  };

  const percent = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragEnter={onDragOver}
      onDragLeave={onDragLeave}
      className={`relative overflow-hidden rounded-3xl border-2 border-dashed bg-white transition-all duration-300 ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-7'
      } ${
        dragging
          ? 'scale-[1.006] border-blue-500 bg-blue-50/80 shadow-[0_20px_50px_-24px_rgba(37,99,235,0.5)]'
          : 'border-blue-200/90 hover:border-blue-400 hover:bg-blue-50/30'
      }`}
    >
      <div
        className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-blue-100/50 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 left-1/4 h-48 w-48 rounded-full bg-sky-100/50 blur-3xl"
        aria-hidden="true"
      />

      {/* Fallback input for browsers without the File System Access picker
          (see lib/filePicker.js — that picker opens in front of the window). */}
      <input
        ref={inputRef}
        type="file"
        multiple
        disabled={busy}
        className="sr-only"
        onChange={(event) => {
          handleFiles(event.target.files);
        }}
        aria-label="Upload any document format: PDF, Word, Excel, PowerPoint, images, text and more"
      />

      <button
        type="button"
        onClick={openUploadPicker}
        disabled={busy}
        className="group relative flex w-full cursor-pointer flex-col items-center gap-4 text-center disabled:cursor-wait sm:flex-row sm:text-left"
      >
        <span
          className={`relative grid shrink-0 place-items-center rounded-2xl transition-all duration-300 ${
            compact ? 'h-14 w-14' : 'h-16 w-16'
          } ${
            dragging
              ? 'bg-blue-600 text-white shadow-[0_16px_30px_-12px_rgba(37,99,235,0.8)]'
              : 'bg-gradient-to-br from-blue-50 to-blue-100 text-blue-600 group-hover:from-blue-600 group-hover:to-blue-700 group-hover:text-white group-hover:shadow-[0_16px_30px_-12px_rgba(37,99,235,0.8)]'
          }`}
        >
          {busy ? (
            <Loader2 className={compact ? 'h-6 w-6 animate-spin' : 'h-7 w-7 animate-spin'} aria-hidden="true" />
          ) : (
            <CloudUpload className={compact ? 'h-6 w-6' : 'h-7 w-7'} strokeWidth={2} aria-hidden="true" />
          )}
        </span>

        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold tracking-tight text-slate-900 sm:text-lg">
            {busy
              ? 'Getting your documents ready…'
              : dragging
                ? 'Drop them right here'
                : 'Drop your documents here'}
          </span>
          <span className="mt-1 block text-sm text-slate-500">
            {busy
              ? `File ${Math.min(progress.done + 1, Math.max(progress.total, 1))} of ${progress.total || 1} · ${progress.name}`
              : `${DOCUMENT_FORMAT_DETAILS} · multiple files welcome`}
          </span>
          {busy && (
            <span className="mt-3 block max-w-md">
              <span className="block h-1.5 w-full overflow-hidden rounded-full bg-blue-100">
                <span
                  className="animate-pulse-soft block h-full rounded-full bg-gradient-to-r from-blue-500 to-sky-400 transition-all duration-300"
                  style={{ width: `${Math.max(percent, 8)}%` }}
                />
              </span>
              <span className="mt-1.5 block text-xs font-medium text-blue-600">
                Converting to print-ready pages &amp; saving privately on this device
              </span>
            </span>
          )}
        </span>

        <span
          className={`btn pointer-events-none w-full shrink-0 sm:w-auto ${
            busy ? 'btn-secondary' : 'btn-primary'
          }`}
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Uploading
            </>
          ) : (
            <>
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
              Browse files
            </>
          )}
        </span>
      </button>
    </div>
  );
}
