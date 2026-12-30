import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  Download,
  FilePenLine,
  FileText,
  FolderOpen,
  Highlighter,
  Image as ImageIcon,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Palette,
  PenLine,
  Plus,
  Printer,
  Redo2,
  RemoveFormatting,
  Save,
  SeparatorHorizontal,
  ShieldCheck,
  Sparkles,
  Strikethrough,
  Table2,
  Underline,
  Undo2,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { usePrint } from '../context/PrintContext';
import { useToast } from '../context/ToastContext';
import { blobToDataUrl, downloadBlob } from '../lib/format';
import { openPicker, PICKER_TYPES } from '../lib/filePicker';
import { htmlToPdf, prepareDocumentFile } from '../lib/documentConverter';
import { stageEditorSource, takeDocumentDraft } from '../lib/editorSession';
import { buildDocumentPrintJob } from '../lib/printJobs';
import { renderPdfPageToBlob } from '../lib/pdf';

function stripPdfExtension(name) {
  return String(name || 'Untitled Document').replace(/\.pdf$/i, '').trim() || 'Untitled Document';
}

function countWords(html) {
  const text = String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return 0;
  return text.split(' ').length;
}

function ToolButton({ onClick, title, disabled = false, active = false, className = '', children }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border text-slate-600 transition disabled:cursor-not-allowed disabled:opacity-40 ${
        active
          ? 'border-blue-200 bg-blue-50 text-blue-700'
          : 'border-transparent hover:border-slate-200 hover:bg-white hover:text-slate-900'
      } ${className}`}
    >
      {children}
    </button>
  );
}

function StartScreen({ onBlank, onDoc, onUpload, busy }) {
  const { documents } = useApp();
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const editableDocs = documents.filter((doc) => doc.editableHtml).slice(0, 6);
  const otherDocs = documents.filter((doc) => !doc.editableHtml).slice(0, 4);

  const handleDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    if (busy) return;
    const file = Array.from(event.dataTransfer?.files || [])[0];
    if (file) onUpload(file);
  };

  const openDocPicker = () => {
    if (busy) return;
    void openPicker({
      input: inputRef.current,
      onFiles: (files) => {
        if (files[0]) onUpload(files[0]);
      },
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
                <FilePenLine className="h-3.5 w-3.5" aria-hidden="true" />
                Document Editor
              </p>
              <h1 className="mt-4 text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl lg:text-[42px]">
                Edit document text like a word processor
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-blue-100/85 sm:text-[15px]">
                Open any Word, Excel, PowerPoint, text, Markdown or HTML document from your
                library, edit the content and formatting, then save a new print-ready PDF.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {[
                  'Bold, headings, colours & alignment',
                  'Tables, images & signatures',
                  'Page breaks & A4 portrait/landscape',
                  'Save as a new PDF in your library',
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
              Everything stays in this browser. Saving always creates a new document — your original
              file is never overwritten.
            </div>
          </div>
        </div>

        <div className="grid gap-6 p-5 sm:p-8 lg:grid-cols-[1.15fr_1fr]">
          <section>
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-blue-50 text-blue-600">
                <FolderOpen className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-base font-extrabold tracking-tight text-slate-900">
                Open any file
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Word, Excel, PowerPoint, OpenDocument, text, Markdown, CSV, HTML, RTF, PDF or images
            </p>

            <button
              type="button"
              onClick={openDocPicker}
              onDragOver={(event) => {
                event.preventDefault();
                if (!busy) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              disabled={Boolean(busy)}
              className={`mt-4 flex min-h-[176px] w-full flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed px-5 py-7 text-center transition ${
                dragging
                  ? 'border-blue-500 bg-blue-50/80'
                  : 'border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/40'
              } disabled:cursor-wait disabled:opacity-70`}
            >
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white text-blue-600 shadow-[0_12px_26px_-16px_rgba(37,99,235,0.8)] ring-1 ring-blue-100">
                {busy ? (
                  <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-6 w-6" aria-hidden="true" />
                )}
              </span>
              <span className="text-sm font-extrabold text-slate-800">
                {busy ? 'Converting your document…' : 'Click to choose a file or drag and drop it here'}
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                Office &amp; text files open here for editing · PDFs &amp; images open in the visual
                editor
              </span>
            </button>
            <input
              id="doc-editor-file-input"
              ref={inputRef}
              type="file"
              className="sr-only"
              disabled={Boolean(busy)}
              aria-label="Choose a file to open in the document editor"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) onUpload(file);
              }}
            />

            <div className="mt-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-[0.12em] text-slate-500">
                  Editable documents
                </h3>
                <Link
                  to="/documents"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700"
                >
                  All documents
                </Link>
              </div>
              {editableDocs.length > 0 ? (
                <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                  {editableDocs.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => onDoc(doc)}
                      disabled={Boolean(busy)}
                      className="group flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-[0_16px_32px_-24px_rgba(37,99,235,0.8)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600">
                        <FilePenLine className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-extrabold text-slate-800">
                          {doc.name}
                        </span>
                        <span className="mt-0.5 block truncate text-[10px] font-medium text-slate-400">
                          {doc.pages} page{doc.pages === 1 ? '' : 's'} ·{' '}
                          {doc.convertedFrom
                            ? `from ${doc.convertedFrom.replace('DOCUMENT EDITOR', 'editor')}`
                            : 'editable'}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-4 text-[11px] leading-relaxed text-slate-500">
                  No editable documents yet. Upload a Word, Excel, PowerPoint, text, Markdown or
                  HTML file above, or upload any format from the Documents page.
                </p>
              )}

              {otherDocs.length > 0 && (
                <div className="mt-4">
                  <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400">
                    PDFs &amp; images · open in visual editor
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {otherDocs.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => onDoc(doc)}
                        disabled={Boolean(busy)}
                        className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-60"
                        title={doc.name}
                      >
                        {doc.kind === 'pdf' ? (
                          <FileText className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
                        ) : (
                          <ImageIcon className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                        )}
                        <span className="truncate">{doc.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200/80 bg-slate-50/70 p-5">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-violet-50 text-violet-600">
                <Plus className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-base font-extrabold tracking-tight text-slate-900">
                Start a blank document
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Type a letter, application, CV, notice or notes from scratch.
            </p>

            <button
              type="button"
              onClick={() => onBlank('portrait')}
              disabled={Boolean(busy)}
              className="mt-4 flex w-full items-center gap-3 rounded-2xl border border-blue-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-[0_16px_34px_-24px_rgba(37,99,235,0.85)] disabled:opacity-60"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-600 text-white">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-extrabold text-slate-900">
                  Blank A4 · Portrait
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  Standard letter / application page
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => onBlank('landscape')}
              disabled={Boolean(busy)}
              className="mt-2 flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-blue-300 disabled:opacity-60"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-extrabold text-slate-900">
                  Blank A4 · Landscape
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  Certificates, notices &amp; wide tables
                </span>
              </span>
            </button>

            <div className="mt-5 space-y-2.5 rounded-2xl border border-blue-100 bg-blue-50/50 p-4 text-[11px] leading-relaxed text-slate-600">
              <p className="flex items-start gap-2">
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" aria-hidden="true" />
                <span>
                  Use the toolbar to add headings, tables, colours, images, a signature, page
                  breaks and more.
                </span>
              </p>
              <p className="flex items-start gap-2">
                <Printer className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" aria-hidden="true" />
                <span>Save creates a new PDF in Documents — then print with all paper options.</span>
              </p>
              <p className="flex items-start gap-2">
                <FilePenLine
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600"
                  aria-hidden="true"
                />
                <span>
                  Need to annotate a PDF or image?{' '}
                  <Link to="/editor" className="font-bold text-blue-700 hover:underline">
                    Open the visual editor
                  </Link>
                  .
                </span>
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function DocumentEditorPage() {
  const { documents, saveEditableDocument } = useApp();
  const { printJob } = usePrint();
  const toast = useToast();
  const navigate = useNavigate();

  const [loadingDraft, setLoadingDraft] = useState(true);
  const [editor, setEditor] = useState({
    open: false,
    key: 0,
    name: 'Untitled Document',
    html: '',
    orientation: 'portrait',
    sourceId: null,
    convertedFrom: '',
    originalName: 'Untitled Document',
    originalSize: undefined,
  });
  const [busy, setBusy] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [wordCount, setWordCount] = useState(0);
  const [sheetHeight, setSheetHeight] = useState(1123);
  const [scale, setScale] = useState(1);
  const [lastPages, setLastPages] = useState(0);
  const [textColor, setTextColor] = useState('#0f172a');
  const [highlightColor, setHighlightColor] = useState('#fef08a');

  const sheetRef = useRef(null);
  const viewportRef = useRef(null);
  const imageInputRef = useRef(null);
  const htmlRef = useRef('');
  const savedRangeRef = useRef(null);
  const loadedKeyRef = useRef(null);
  const draftTriedRef = useRef(false);

  const openDocument = useCallback((payload) => {
    const html = payload.html || '<p><br></p>';
    htmlRef.current = html;
    savedRangeRef.current = null;
    loadedKeyRef.current = null;
    setDirty(false);
    setLastPages(0);
    setWordCount(countWords(html));
    setEditor({
      open: true,
      key: Date.now(),
      name: payload.name || 'Untitled Document',
      html,
      orientation: payload.orientation === 'landscape' ? 'landscape' : 'portrait',
      sourceId: payload.sourceId || null,
      convertedFrom: payload.convertedFrom || '',
      originalName: payload.originalName || payload.name || 'Untitled Document',
      originalSize: payload.originalSize,
    });
  }, []);

  // Pick up a document handed over from the library/preview.
  useEffect(() => {
    if (draftTriedRef.current) return;
    draftTriedRef.current = true;
    (async () => {
      try {
        const draft = await takeDocumentDraft();
        if (draft?.html !== undefined) {
          openDocument(draft);
        }
      } catch {
        // No staged draft is fine; show the start screen.
      } finally {
        setLoadingDraft(false);
      }
    })();
  }, [openDocument]);

  // Load the staged HTML into the contentEditable sheet once it mounts.
  useEffect(() => {
    if (!editor.open) return;
    const sheet = sheetRef.current;
    if (!sheet) return;
    if (loadedKeyRef.current === editor.key) return;
    loadedKeyRef.current = editor.key;
    sheet.innerHTML = editor.html || '<p><br></p>';
    htmlRef.current = sheet.innerHTML;
    setSheetHeight(Math.max(sheet.offsetHeight, editor.orientation === 'landscape' ? 794 : 1123));
  }, [editor.open, editor.key, editor.html, editor.orientation]);

  // Keep the scaled A4 preview responsive.
  useEffect(() => {
    if (!editor.open) return undefined;
    const viewport = viewportRef.current;
    if (!viewport) return undefined;
    const update = () => {
      const baseWidth = editor.orientation === 'landscape' ? 1123 : 794;
      const available = Math.max(260, viewport.clientWidth - 24);
      setScale(Math.min(1, Math.max(0.32, available / baseWidth)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [editor.open, editor.orientation]);

  useEffect(() => {
    if (!editor.open) return undefined;
    const sheet = sheetRef.current;
    if (!sheet) return undefined;
    const updateHeight = () => {
      setSheetHeight(
        Math.max(sheet.offsetHeight, editor.orientation === 'landscape' ? 794 : 1123),
      );
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [editor.open, editor.key, editor.orientation]);

  useEffect(() => {
    if (!dirty) return undefined;
    const handler = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  // Remember the caret/selection while focus moves to toolbar controls.
  useEffect(() => {
    if (!editor.open) return undefined;
    const handleSelection = () => {
      const sheet = sheetRef.current;
      const selection = window.getSelection();
      if (!sheet || !selection || !selection.rangeCount) return;
      const range = selection.getRangeAt(0);
      if (sheet.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
      }
    };
    document.addEventListener('selectionchange', handleSelection);
    return () => document.removeEventListener('selectionchange', handleSelection);
  }, [editor.open]);

  const refreshCounts = useCallback(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    const html = sheet.innerHTML;
    htmlRef.current = html;
    setWordCount(countWords(html));
    setSheetHeight(
      Math.max(sheet.offsetHeight, editor.orientation === 'landscape' ? 794 : 1123),
    );
  }, [editor.orientation]);

  const handleInput = useCallback(() => {
    setDirty(true);
    refreshCounts();
  }, [refreshCounts]);

  const saveSelection = useCallback(() => {
    const sheet = sheetRef.current;
    const selection = window.getSelection();
    if (!sheet || !selection || !selection.rangeCount) return;
    const range = selection.getRangeAt(0);
    if (sheet.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  }, []);

  const restoreSelection = useCallback(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    sheet.focus({ preventScroll: true });
    const selection = window.getSelection();
    if (!selection) return;
    const stored = savedRangeRef.current;
    if (stored && sheet.contains(stored.commonAncestorContainer)) {
      selection.removeAllRanges();
      selection.addRange(stored);
      return;
    }
    if (!selection.rangeCount || !sheet.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      const range = document.createRange();
      range.selectNodeContents(sheet);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
      savedRangeRef.current = range.cloneRange();
    }
  }, []);

  const runCommand = useCallback(
    (command, value = null) => {
      restoreSelection();
      try {
        document.execCommand('styleWithCSS', false, true);
        document.execCommand(command, false, value);
      } catch {
        toast.error('That formatting action is not available in this browser.');
      }
      saveSelection();
      handleInput();
    },
    [handleInput, restoreSelection, saveSelection, toast],
  );

  const execute = useCallback(
    (command, value = null) => {
      if (!editor.open || busy) return;
      runCommand(command, value);
    },
    [busy, editor.open, runCommand],
  );

  const insertHtml = useCallback(
    (html) => {
      runCommand('insertHTML', html);
    },
    [runCommand],
  );

  const handleInsertImage = async (file) => {
    if (!file) return;
    if (!/^image\//i.test(file.type || '') && !/\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file.name || '')) {
      toast.error('Choose an image file (PNG, JPG, WebP, GIF, BMP or SVG).');
      return;
    }
    try {
      const dataUrl = await blobToDataUrl(file);
      restoreSelection();
      document.execCommand('insertHTML', false, `<img src="${dataUrl}" alt="${String(file.name || 'Image').replace(/"/g, '&quot;')}" style="max-width:100%;height:auto;">`);
      saveSelection();
      handleInput();
      toast.success('Image added to the document.');
    } catch {
      toast.error('Could not add that image.');
    }
  };

  const handleStartUpload = useCallback(
    async (file) => {
      if (!file || busy) return;
      setBusy('upload');
      try {
        const prepared = await prepareDocumentFile(file);
        if (prepared.editableHtml) {
          openDocument({
            html: prepared.editableHtml,
            name: prepared.originalName || file.name || 'Untitled Document',
            orientation: prepared.editableOrientation || 'portrait',
            sourceId: null,
            convertedFrom: prepared.convertedFrom || '',
            originalName: prepared.originalName || file.name || 'Untitled Document',
            originalSize: prepared.originalSize || file.size,
          });
          toast.success(
            prepared.convertedFrom
              ? `${prepared.originalName || file.name} converted and opened for editing.`
              : 'Document opened for editing.',
          );
        } else if (prepared.kind === 'pdf') {
          const pageBlob = await renderPdfPageToBlob(prepared.blob, 1, {
            targetWidth: 2000,
            quality: 0.95,
          });
          await stageEditorSource({
            blob: pageBlob,
            name: `${stripPdfExtension(prepared.originalName || file.name)}-page-1.png`,
            kind: 'document',
            source: 'upload',
            returnTo: '/document-editor',
          });
          navigate('/editor');
        } else {
          await stageEditorSource({
            blob: prepared.blob,
            name: prepared.originalName || file.name || 'Image',
            kind: 'document',
            source: 'upload',
            returnTo: '/document-editor',
          });
          navigate('/editor');
        }
      } catch (error) {
        toast.error(error?.message || 'Could not open this file.');
      } finally {
        setBusy(null);
      }
    },
    [busy, navigate, openDocument, toast],
  );

  const handleOpenLibraryDoc = useCallback(
    async (doc) => {
      if (!doc || busy) return;
      if (doc.editableHtml) {
        openDocument({
          html: doc.editableHtml,
          name: doc.name,
          orientation: doc.editableOrientation || 'portrait',
          sourceId: doc.id,
          convertedFrom: doc.convertedFrom || '',
          originalName: doc.originalName || doc.name,
          originalSize: doc.originalSize || doc.size,
        });
        return;
      }
      setBusy('upload');
      try {
        let blob = doc.blob;
        let name = doc.name;
        if (doc.kind === 'pdf') {
          blob = await renderPdfPageToBlob(doc.blob, 1, { targetWidth: 2000, quality: 0.95 });
          name = `${stripPdfExtension(doc.name)}-page-1.png`;
        }
        await stageEditorSource({
          blob,
          name,
          kind: 'document',
          source: 'document',
          sourceId: doc.id,
          returnTo: '/documents',
        });
        navigate('/editor');
      } catch (error) {
        toast.error(error?.message || 'Could not open this document in the visual editor.');
      } finally {
        setBusy(null);
      }
    },
    [busy, navigate, openDocument, toast],
  );

  const handleBlank = useCallback(
    (orientation) => {
      openDocument({
        html: '<p><br></p>',
        name: 'Untitled Document',
        orientation,
        sourceId: null,
        convertedFrom: '',
        originalName: 'Untitled Document',
      });
    },
    [openDocument],
  );

  const generatePdf = useCallback(async () => {
    const sheet = sheetRef.current;
    if (!sheet) throw new Error('The document is not ready yet.');
    const html = sheet.innerHTML;
    const orientation = editor.orientation;
    const { blob, pages } = await htmlToPdf(html, {
      title: stripPdfExtension(editor.name),
      orientation,
    });
    return { blob, pages, html, orientation };
  }, [editor.name, editor.orientation]);

  const handleSave = async () => {
    if (busy || !editor.open) return;
    setBusy('save');
    try {
      const { blob, pages, html, orientation } = await generatePdf();
      const doc = await saveEditableDocument({
        name: editor.name,
        blob,
        pages,
        editableHtml: html,
        orientation,
        sourceId: editor.sourceId,
        convertedFrom: editor.convertedFrom || 'DOCUMENT EDITOR',
        originalName: editor.originalName,
        originalSize: editor.originalSize,
      });
      setDirty(false);
      setLastPages(pages);
      setEditor((current) => ({ ...current, sourceId: doc.id }));
      toast.success(
        `Saved as “${doc.name}” · ${pages} page${pages === 1 ? '' : 's'} in your documents.`,
      );
    } catch (error) {
      toast.error(error?.message || 'Could not save this document.');
    } finally {
      setBusy(null);
    }
  };

  const handleDownload = async () => {
    if (busy || !editor.open) return;
    setBusy('download');
    try {
      const { blob, pages } = await generatePdf();
      const fileName = `${stripPdfExtension(editor.name)}.pdf`;
      downloadBlob(blob, fileName, 'application/pdf');
      setLastPages(pages);
      toast.success(`Downloading “${fileName}”.`);
    } catch (error) {
      toast.error(error?.message || 'Could not export this document.');
    } finally {
      setBusy(null);
    }
  };

  const handlePrint = async () => {
    if (busy || !editor.open) return;
    setBusy('print');
    try {
      const { blob, pages } = await generatePdf();
      setLastPages(pages);
      const job = await buildDocumentPrintJob({
        doc: {
          blob,
          kind: 'pdf',
          pages,
          name: stripPdfExtension(editor.name),
        },
        options: { paperSize: 'A4', colorMode: 'color', copies: 1 },
      });
      await printJob(job.element, { pageCss: job.pageCss });
    } catch (error) {
      toast.error(error?.message || 'Could not prepare the print job.');
    } finally {
      setBusy(null);
    }
  };

  const handleBack = () => {
    if (dirty && !window.confirm('You have unsaved changes. Leave the document editor anyway?')) {
      return;
    }
    navigate('/documents');
  };

  const handleOrientationChange = (next) => {
    const orientation = next === 'landscape' ? 'landscape' : 'portrait';
    if (orientation === editor.orientation) return;
    setEditor((current) => ({ ...current, orientation }));
    setDirty(true);
  };

  const handleNameChange = (name) => {
    setEditor((current) => ({ ...current, name }));
    setDirty(true);
  };

  const pageLabel = editor.orientation === 'landscape' ? 'A4 Landscape' : 'A4 Portrait';
  const baseWidth = editor.orientation === 'landscape' ? 1123 : 794;
  const editableDocCount = useMemo(
    () => documents.filter((doc) => doc.editableHtml).length,
    [documents],
  );

  if (loadingDraft) {
    return (
      <div className="grid min-h-[50vh] place-items-center px-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Opening document editor…
        </div>
      </div>
    );
  }

  if (!editor.open) {
    return (
      <StartScreen
        onBlank={handleBlank}
        onDoc={handleOpenLibraryDoc}
        onUpload={handleStartUpload}
        busy={busy}
      />
    );
  }

  return (
    <div className="min-h-dvh bg-slate-200/70">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="icon-btn h-10 w-10 shrink-0"
              title="Back to documents"
              aria-label="Back to documents"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-600">
                Document Editor
              </p>
              <input
                type="text"
                value={editor.name}
                onChange={(event) => handleNameChange(event.target.value)}
                aria-label="Document name"
                className="mt-0.5 w-full max-w-xl truncate rounded-lg border border-transparent bg-transparent px-1 py-0.5 text-lg font-extrabold tracking-tight text-slate-900 outline-none transition hover:border-slate-200 focus:border-blue-300 focus:bg-blue-50/40"
                placeholder="Document name"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                dirty
                  ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
                  : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${dirty ? 'bg-amber-500' : 'bg-emerald-500'}`} />
              {dirty ? 'Unsaved changes' : lastPages ? 'Saved as new copy' : 'Ready'}
            </span>
            <button
              type="button"
              className="btn btn-secondary h-10 px-3 text-xs"
              onClick={handleDownload}
              disabled={Boolean(busy)}
            >
              {busy === 'download' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              Download PDF
            </button>
            <button
              type="button"
              className="btn btn-secondary h-10 px-3 text-xs"
              onClick={handlePrint}
              disabled={Boolean(busy)}
            >
              {busy === 'print' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Printer className="h-4 w-4" aria-hidden="true" />
              )}
              Print
            </button>
            <button
              type="button"
              className="btn btn-primary h-10 px-4 text-xs"
              onClick={handleSave}
              disabled={Boolean(busy)}
            >
              {busy === 'save' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              {busy === 'save' ? 'Saving…' : 'Save as new PDF'}
            </button>
          </div>
        </div>

        {/* Formatting toolbar */}
        <div className="border-t border-slate-100 bg-slate-50/80">
          <div className="mx-auto flex max-w-[1500px] items-center gap-1 overflow-x-auto px-2 py-2 sm:px-4 lg:px-6">
            <ToolButton title="Undo (Ctrl+Z)" onClick={() => execute('undo')}>
              <Undo2 className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton title="Redo (Ctrl+Y)" onClick={() => execute('redo')}>
              <Redo2 className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <span className="mx-1 h-6 w-px shrink-0 bg-slate-200" />

            <select
              aria-label="Paragraph style"
              defaultValue=""
              onChange={(event) => {
                const value = event.target.value;
                event.target.value = '';
                if (value) execute('formatBlock', value);
              }}
              className="h-9 shrink-0 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-600 outline-none focus:border-blue-400"
            >
              <option value="">Style</option>
              <option value="p">Paragraph</option>
              <option value="h1">Heading 1</option>
              <option value="h2">Heading 2</option>
              <option value="h3">Heading 3</option>
              <option value="blockquote">Quote</option>
              <option value="pre">Code block</option>
            </select>

            <select
              aria-label="Font family"
              defaultValue=""
              onChange={(event) => {
                const value = event.target.value;
                event.target.value = '';
                if (value) execute('fontName', value);
              }}
              className="h-9 w-[128px] shrink-0 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-600 outline-none focus:border-blue-400"
            >
              <option value="">Font</option>
              <option value="Plus Jakarta Sans Variable">Plus Jakarta Sans</option>
              <option value="Nirmala UI">Nirmala UI (Bangla)</option>
              <option value="Segoe UI">Segoe UI</option>
              <option value="Arial">Arial</option>
              <option value="Georgia">Georgia</option>
              <option value="Times New Roman">Times New Roman</option>
              <option value="Courier New">Courier New</option>
            </select>

            <select
              aria-label="Font size"
              defaultValue=""
              onChange={(event) => {
                const value = event.target.value;
                event.target.value = '';
                if (value) execute('fontSize', value);
              }}
              className="h-9 w-[82px] shrink-0 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-600 outline-none focus:border-blue-400"
            >
              <option value="">Size</option>
              <option value="1">10 px</option>
              <option value="2">13 px</option>
              <option value="3">16 px</option>
              <option value="4">18 px</option>
              <option value="5">24 px</option>
              <option value="6">32 px</option>
              <option value="7">48 px</option>
            </select>

            <select
              aria-label="Page orientation"
              value={editor.orientation}
              onChange={(event) => handleOrientationChange(event.target.value)}
              className="h-9 shrink-0 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-600 outline-none focus:border-blue-400"
            >
              <option value="portrait">A4 Portrait</option>
              <option value="landscape">A4 Landscape</option>
            </select>

            <span className="mx-1 h-6 w-px shrink-0 bg-slate-200" />

            <ToolButton title="Bold (Ctrl+B)" onClick={() => execute('bold')}>
              <Bold className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton title="Italic (Ctrl+I)" onClick={() => execute('italic')}>
              <Italic className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton title="Underline (Ctrl+U)" onClick={() => execute('underline')}>
              <Underline className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton title="Strikethrough" onClick={() => execute('strikeThrough')}>
              <Strikethrough className="h-4 w-4" aria-hidden="true" />
            </ToolButton>

            <span className="mx-1 h-6 w-px shrink-0 bg-slate-200" />

            <ToolButton title="Bulleted list" onClick={() => execute('insertUnorderedList')}>
              <List className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton title="Numbered list" onClick={() => execute('insertOrderedList')}>
              <ListOrdered className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton title="Align left" onClick={() => execute('justifyLeft')}>
              <AlignLeft className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton title="Align center" onClick={() => execute('justifyCenter')}>
              <AlignCenter className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton title="Align right" onClick={() => execute('justifyRight')}>
              <AlignRight className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton title="Justify" onClick={() => execute('justifyFull')}>
              <AlignJustify className="h-4 w-4" aria-hidden="true" />
            </ToolButton>

            <span className="mx-1 h-6 w-px shrink-0 bg-slate-200" />

            <label
              className="relative grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-transparent text-slate-600 transition hover:border-slate-200 hover:bg-white hover:text-slate-900"
              title="Text colour"
            >
              <Palette className="h-4 w-4" aria-hidden="true" />
              <span
                className="absolute bottom-1.5 right-1.5 h-2 w-2 rounded-full border border-white ring-1 ring-slate-300"
                style={{ backgroundColor: textColor }}
                aria-hidden="true"
              />
              <input
                type="color"
                value={textColor}
                aria-label="Text colour"
                className="sr-only"
                onChange={(event) => {
                  const color = event.target.value;
                  setTextColor(color);
                  execute('foreColor', color);
                }}
              />
            </label>

            <label
              className="relative grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-transparent text-slate-600 transition hover:border-slate-200 hover:bg-white hover:text-slate-900"
              title="Highlight colour"
            >
              <Highlighter className="h-4 w-4" aria-hidden="true" />
              <span
                className="absolute bottom-1.5 right-1.5 h-2 w-2 rounded-full border border-white ring-1 ring-slate-300"
                style={{ backgroundColor: highlightColor }}
                aria-hidden="true"
              />
              <input
                type="color"
                value={highlightColor}
                aria-label="Highlight colour"
                className="sr-only"
                onChange={(event) => {
                  const color = event.target.value;
                  setHighlightColor(color);
                  restoreSelection();
                  try {
                    document.execCommand('styleWithCSS', false, true);
                    if (!document.execCommand('hiliteColor', false, color)) {
                      document.execCommand('backColor', false, color);
                    }
                  } catch {
                    // Highlight is best effort across browsers.
                  }
                  saveSelection();
                  handleInput();
                }}
              />
            </label>

            <ToolButton title="Clear formatting" onClick={() => execute('removeFormat')}>
              <RemoveFormatting className="h-4 w-4" aria-hidden="true" />
            </ToolButton>

            <span className="mx-1 h-6 w-px shrink-0 bg-slate-200" />

            <ToolButton
              title="Insert table (3 × 3)"
              onClick={() =>
                insertHtml(
                  `<table><thead><tr><th>Header 1</th><th>Header 2</th><th>Header 3</th></tr></thead><tbody>${'<tr><td><br></td><td><br></td><td><br></td></tr>'.repeat(
                    3,
                  )}</tbody></table><p><br></p>`,
                )
              }
            >
              <Table2 className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton
              title="Insert image"
              onClick={() => {
                saveSelection();
                void openPicker({
                  input: imageInputRef.current,
                  types: PICKER_TYPES.imageAny,
                  onFiles: (files) => {
                    if (files[0]) handleInsertImage(files[0]);
                  },
                });
              }}
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton
              title="Insert signature"
              onClick={() =>
                insertHtml(
                  '<p style="text-align:right;font-family:\'Brush Script MT\',\'Segoe Script\',cursive;font-size:30px;color:#1d4ed8;">Signature</p><p><br></p>',
                )
              }
            >
              <PenLine className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton
              title="Insert horizontal line"
              onClick={() => insertHtml('<hr><p><br></p>')}
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
            <ToolButton
              title="Insert page break"
              onClick={() =>
                insertHtml(
                  '<div class="msp-doc-page-break" data-page-break="true"></div><p><br></p>',
                )
              }
            >
              <SeparatorHorizontal className="h-4 w-4" aria-hidden="true" />
            </ToolButton>
          </div>
        </div>
      </div>

      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) handleInsertImage(file);
        }}
      />

      <div className="mx-auto max-w-[1500px] px-3 py-6 sm:px-6 lg:px-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="rounded-full bg-white px-2.5 py-1 text-slate-600 shadow-sm ring-1 ring-slate-200">
              {pageLabel}
            </span>
            <span>{wordCount} word{wordCount === 1 ? '' : 's'}</span>
            {lastPages > 0 && (
              <span className="text-emerald-700">
                Last export: {lastPages} page{lastPages === 1 ? '' : 's'}
              </span>
            )}
          </span>
          <span className="hidden sm:inline">
            Tip: select text, then use the toolbar. Saving creates a new PDF copy in Documents.
          </span>
        </div>

        <div
          ref={viewportRef}
          className="flex min-h-[420px] w-full justify-center overflow-x-auto rounded-3xl border border-slate-300/70 bg-slate-300/40 p-3 sm:p-5"
        >
          <div
            className="relative shrink-0"
            style={{ width: `${Math.round(baseWidth * scale)}px`, height: `${Math.round(sheetHeight * scale)}px` }}
          >
            <div
              ref={sheetRef}
              contentEditable
              suppressContentEditableWarning
              spellCheck="true"
              role="textbox"
              aria-multiline="true"
              aria-label="Document content"
              translate="no"
              data-no-translate="true"
              onInput={handleInput}
              onBlur={saveSelection}
              onMouseUp={saveSelection}
              onKeyUp={saveSelection}
              className={`msp-doc-sheet absolute left-0 top-0 rounded-sm shadow-[0_22px_70px_-28px_rgba(15,23,42,0.55)] ring-1 ring-slate-300/70 ${
                editor.orientation === 'landscape' ? 'landscape' : ''
              }`}
              style={{
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
              }}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            {editableDocCount > 0
              ? `${editableDocCount} editable document${editableDocCount === 1 ? '' : 's'} in your library`
              : 'Upload Word, Excel, PowerPoint or text files to edit them here'}
          </span>
          <Link
            to="/editor"
            className="inline-flex items-center gap-1 font-bold text-blue-700 hover:underline"
          >
            <FilePenLine className="h-3.5 w-3.5" aria-hidden="true" />
            Visual editor for photos, PDFs &amp; certificates
          </Link>
        </div>
      </div>
    </div>
  );
}
