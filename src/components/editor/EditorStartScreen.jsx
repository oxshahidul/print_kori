import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Brush,
  FileImage,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import DocumentThumb from '../DocumentThumb';
import { useApp } from '../../context/AppContext';
import { EDITOR_PAPER_PRESETS } from '../../lib/visualEditor';
import { openPicker } from '../../lib/filePicker';

function MiniPhoto({ photo, onPick, disabled }) {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    if (!photo?.blob) {
      setUrl(null);
      return undefined;
    }
    const objectUrl = URL.createObjectURL(photo.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo?.blob]);

  return (
    <button
      type="button"
      onClick={() => onPick(photo)}
      disabled={disabled}
      className="group overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-[0_16px_32px_-24px_rgba(37,99,235,0.8)] disabled:cursor-not-allowed disabled:opacity-60"
      title={`Edit ${photo.name}`}
    >
      <span className="block aspect-[4/3] w-full overflow-hidden bg-slate-100">
        {url ? (
          <img
            src={url}
            alt={photo.name}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]"
          />
        ) : (
          <span className="grid h-full w-full place-items-center text-slate-300">
            <ImageIcon className="h-5 w-5" aria-hidden="true" />
          </span>
        )}
      </span>
      <span className="block truncate px-2.5 py-2 text-[11px] font-bold text-slate-700">
        {photo.name}
      </span>
    </button>
  );
}

export default function EditorStartScreen({
  onFile,
  onPickPhoto,
  onPickDocument,
  onBlank,
  busy,
}) {
  const { photos, documents } = useApp();
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const disabled = Boolean(busy);
  const imageDocs = documents.filter((doc) => doc.blob).slice(0, 6);
  const recentPhotos = photos.filter((photo) => photo.blob).slice(0, 6);

  const handleFiles = (fileList) => {
    const file = Array.from(fileList || [])[0];
    if (file) onFile(file);
  };

  const openEditorPicker = () => {
    if (disabled) return;
    void openPicker({
      input: inputRef.current,
      onFiles: (files) => handleFiles(files),
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-[0_28px_70px_-45px_rgba(15,23,42,0.45)]">
        <div className="relative overflow-hidden border-b border-slate-200/70 bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 px-6 py-9 text-white sm:px-10 sm:py-11">
          <div
            className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-blue-500/30 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-cyan-400/20 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-blue-100">
                <Brush className="h-3.5 w-3.5" aria-hidden="true" />
                Visual Editor Studio
              </p>
              <h1 className="mt-4 text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl lg:text-[42px]">
                A full editing studio for photos, documents and certificates
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-blue-100/85 sm:text-[15px]">
                Edit photos, documents and certificates with a full brush, crop, text, shape and
                cleanup toolbox. Everything stays private in this browser.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {[
                  'Brush, crop, text & shapes',
                  'Whiteout, redact & sign documents',
                  'Add logos & stamps to certificates',
                  'Export PNG, JPG or PDF',
                ].map((item) => (
                  <span
                    key={item}
                    className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-blue-50"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>
            <div className="hidden shrink-0 rounded-2xl border border-white/15 bg-white/10 p-4 text-xs leading-relaxed text-blue-100/85 lg:block lg:max-w-[240px]">
              <ShieldCheck className="mb-2 h-5 w-5 text-emerald-300" aria-hidden="true" />
              Your edits stay on this device. Originals are never overwritten — saving creates a
              new copy in your library.
            </div>
          </div>
        </div>

        <div className="grid gap-6 p-5 sm:p-8 lg:grid-cols-[1.15fr_1fr]">
          {/* Upload */}
          <section>
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-blue-50 text-blue-600">
                <FolderOpen className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-base font-extrabold tracking-tight text-slate-900">
                Open a file
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Word, Excel, PowerPoint &amp; text open for editing · PDFs &amp; images open on the
              canvas
            </p>

            <button
              type="button"
              onClick={openEditorPicker}
              onDragOver={(event) => {
                event.preventDefault();
                if (!disabled) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                if (!disabled) handleFiles(event.dataTransfer?.files);
              }}
              disabled={disabled}
              className={`mt-4 flex min-h-[190px] w-full flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed px-5 py-8 text-center transition ${
                dragging
                  ? 'border-blue-500 bg-blue-50/80'
                  : 'border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/40'
              } disabled:cursor-wait disabled:opacity-70`}
            >
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white text-blue-600 shadow-[0_12px_26px_-16px_rgba(37,99,235,0.8)] ring-1 ring-blue-100">
                {disabled ? (
                  <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-6 w-6" aria-hidden="true" />
                )}
              </span>
              <span className="text-sm font-extrabold text-slate-800">
                {disabled ? 'Opening…' : 'Click to choose a file or drag and drop it here'}
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                Any format accepted: PDF, Word, Excel, PowerPoint, images, text &amp; more
              </span>
            </button>
            <input
              id="editor-file-input"
              ref={inputRef}
              type="file"
              className="sr-only"
              disabled={disabled}
              aria-label="Choose a file to open in the visual editor"
              onChange={(event) => {
                handleFiles(event.target.files);
                event.target.value = '';
              }}
            />

            {/* Libraries */}
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-[0.12em] text-slate-500">
                    Choose from photos
                  </h3>
                  <Link
                    to="/photos"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700"
                  >
                    Photos
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
                {recentPhotos.length > 0 ? (
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {recentPhotos.map((photo) => (
                      <MiniPhoto
                        key={photo.id}
                        photo={photo}
                        onPick={onPickPhoto}
                        disabled={disabled}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="mt-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-4 text-[11px] leading-relaxed text-slate-500">
                    No photos yet. Upload one above or in the Photos studio.
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-[0.12em] text-slate-500">
                    Choose from documents
                  </h3>
                  <Link
                    to="/documents"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700"
                  >
                    Documents
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
                {imageDocs.length > 0 ? (
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {imageDocs.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => onPickDocument(doc)}
                        disabled={disabled}
                        className="group overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-[0_16px_32px_-24px_rgba(37,99,235,0.8)] disabled:cursor-not-allowed disabled:opacity-60"
                        title={
                          doc.kind === 'pdf'
                            ? `Edit first page of ${doc.name}`
                            : `Edit ${doc.name}`
                        }
                      >
                        <span className="relative block h-[76px] w-full overflow-hidden bg-slate-100">
                          <DocumentThumb doc={doc} />
                          <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-md bg-white/95 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-slate-700 shadow-sm ring-1 ring-slate-200">
                            {doc.kind === 'pdf' ? (
                              <FileText className="h-2.5 w-2.5 text-rose-500" aria-hidden="true" />
                            ) : (
                              <FileImage className="h-2.5 w-2.5 text-sky-600" aria-hidden="true" />
                            )}
                            {doc.kind === 'pdf' ? 'PDF' : 'Image'}
                          </span>
                        </span>
                        <span className="block truncate px-2.5 py-2 text-[11px] font-bold text-slate-700">
                          {doc.name}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-4 text-[11px] leading-relaxed text-slate-500">
                    No documents yet. Upload one above or in Documents.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Blank pages + certificate */}
          <section className="rounded-3xl border border-slate-200/80 bg-slate-50/70 p-5">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-violet-50 text-violet-600">
                <Plus className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-base font-extrabold tracking-tight text-slate-900">
                Start with a blank page
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Pick a ready page size for a document, poster or certificate.
            </p>

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {EDITOR_PAPER_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => onBlank(preset)}
                  disabled={disabled}
                  className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-left transition hover:border-blue-300 hover:bg-blue-50/30 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span
                    className="grid shrink-0 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400"
                    style={{
                      width: preset.width >= preset.height ? 34 : 25,
                      height: preset.height > preset.width ? 34 : 25,
                    }}
                    aria-hidden="true"
                  >
                    <Sparkles className="h-3 w-3" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-extrabold text-slate-800">
                      {preset.label}
                    </span>
                    <span className="mt-0.5 block text-[10px] font-medium text-slate-400">
                      {preset.width} × {preset.height} px
                    </span>
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-5 rounded-2xl border border-violet-200/70 bg-gradient-to-br from-violet-50 to-white p-4">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-600 text-white shadow-[0_12px_24px_-14px_rgba(124,58,237,0.9)]">
                  <Award className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Create a certificate design
                  </h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                    Tip: Build a certificate in the studio, then press Edit in visual editor to add
                    logos, signatures and stamps.
                  </p>
                  <Link
                    to="/certificates"
                    className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-bold text-violet-700 transition hover:gap-2.5 hover:text-violet-800"
                  >
                    Open certificate studio
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
