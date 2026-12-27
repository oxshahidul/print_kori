import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Brush,
  Download,
  Eye,
  FilePenLine,
  FileText,
  Image as ImageIcon,
  Loader2,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import UploadZone from './UploadZone';
import DocumentThumb from './DocumentThumb';
import PreviewModal from './PreviewModal';
import ConfigureModal from './ConfigureModal';
import ConfirmDialog from './ConfirmDialog';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { stageDocumentDraft, stageEditorSource } from '../lib/editorSession';
import { downloadBlob, formatBytes, formatDate } from '../lib/format';
import { renderPdfPageToBlob } from '../lib/pdf';
import { fileTypeLabel } from '../lib/print';

function DocumentCard({
  doc,
  index,
  onPreview,
  onConfigure,
  onDownload,
  onDelete,
  onEdit,
  onEditText,
  editing = false,
  editingText = false,
}) {
  const isPdf = doc.kind === 'pdf';
  const editable = Boolean(doc.editableHtml);
  return (
    <article
      className="card animate-slide-up group flex flex-col overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-[0_22px_48px_-24px_rgba(37,99,235,0.45)]"
      style={{ animationDelay: `${Math.min(index, 8) * 50}ms` }}
    >
      <button
        type="button"
        onClick={() => onPreview(doc)}
        className="relative block h-40 w-full cursor-pointer overflow-hidden bg-slate-100 text-left"
        aria-label={`Preview ${doc.name}`}
      >
        <DocumentThumb doc={doc} />

        <span
          className={`absolute left-3 top-3 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide shadow-sm ring-1 ring-inset ${
            isPdf
              ? 'bg-rose-50/95 text-rose-600 ring-rose-200'
              : 'bg-sky-50/95 text-sky-700 ring-sky-200'
          }`}
        >
          {isPdf ? <FileText className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />}
          {fileTypeLabel(doc)}
        </span>

        <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg bg-slate-900/70 px-2 py-1 text-[10px] font-bold text-white shadow-sm backdrop-blur">
          {doc.pages} page{doc.pages === 1 ? '' : 's'}
        </span>

        <span className="absolute inset-0 flex items-end justify-center bg-gradient-to-t from-slate-950/60 via-slate-950/0 to-transparent pb-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-slate-800 shadow-lg">
            <Eye className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
            Open preview
          </span>
        </span>
      </button>

      <div className="flex flex-1 flex-col p-4">
        <h4 className="truncate text-[15px] font-bold tracking-tight text-slate-900" title={doc.name}>
          {doc.name}
        </h4>
        <p className="mt-1 truncate text-xs font-medium text-slate-400">
          {formatBytes(doc.size)} · Added {formatDate(doc.createdAt)}
        </p>
        {(doc.convertedFrom || editable) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {doc.convertedFrom && doc.convertedFrom !== 'PDF' && (
              <span className="inline-flex items-center rounded-md bg-violet-50 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-violet-700 ring-1 ring-inset ring-violet-200">
                Converted from {doc.convertedFrom}
              </span>
            )}
            {editable && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-emerald-700 ring-1 ring-inset ring-emerald-200">
                <FilePenLine className="h-2.5 w-2.5" aria-hidden="true" />
                Editable text
              </span>
            )}
          </div>
        )}

        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            className="btn btn-primary h-10 flex-1 px-3 text-[13px]"
            onClick={() => onConfigure(doc)}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Print options
          </button>
          <button
            type="button"
            className="icon-btn h-10 w-10 border-blue-200 bg-blue-50 text-blue-700 hover:!border-blue-300 hover:!bg-blue-100"
            onClick={() => onEdit(doc)}
            disabled={editing}
            title={isPdf ? 'Edit first page in visual editor' : 'Edit in visual editor'}
            aria-label={isPdf ? `Edit first page of ${doc.name}` : `Edit ${doc.name}`}
          >
            {editing ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Brush className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            className="btn btn-secondary h-9 flex-1 px-3 text-xs"
            onClick={() => onPreview(doc)}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Preview
          </button>
          {editable && (
            <button
              type="button"
              className="icon-btn h-9 w-9 border-emerald-200 bg-emerald-50 text-emerald-700 hover:!border-emerald-300 hover:!bg-emerald-100"
              onClick={() => onEditText(doc)}
              disabled={editingText}
              title="Edit document text"
              aria-label={`Edit text of ${doc.name}`}
            >
              {editingText ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <FilePenLine className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}
          <button
            type="button"
            className="icon-btn h-9 w-9"
            onClick={() => onDownload(doc)}
            title="Download document"
            aria-label={`Download ${doc.name}`}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn h-9 w-9 hover:!border-rose-200 hover:!bg-rose-50 hover:!text-rose-600"
            onClick={() => onDelete(doc)}
            title="Delete document"
            aria-label={`Delete ${doc.name}`}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}

export default function DocumentLibrary({ compact = false }) {
  const { documents, deleteDocument, documentHasActiveOrders } = useApp();
  const toast = useToast();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [previewDoc, setPreviewDoc] = useState(null);
  const [configureDoc, setConfigureDoc] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editingTextId, setEditingTextId] = useState(null);

  const counts = useMemo(
    () => ({
      all: documents.length,
      pdf: documents.filter((doc) => doc.kind === 'pdf').length,
      image: documents.filter((doc) => doc.kind !== 'pdf').length,
    }),
    [documents],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    let list = documents;
    if (filter === 'pdf') list = list.filter((doc) => doc.kind === 'pdf');
    if (filter === 'image') list = list.filter((doc) => doc.kind !== 'pdf');
    if (needle) list = list.filter((doc) => doc.name.toLowerCase().includes(needle));
    return compact ? list.slice(0, 3) : list;
  }, [documents, filter, query, compact]);

  const handleDownload = (doc) => {
    const downloadName = doc.downloadName || doc.name;
    downloadBlob(doc.blob, downloadName, doc.mime);
    toast.success(`Downloading “${downloadName}”.`);
  };

  const handleEditText = async (doc) => {
    if (!doc?.editableHtml) {
      toast.info('This file has no editable text. Use the visual editor to annotate it.');
      return;
    }
    if (editingTextId) return;
    setEditingTextId(doc.id);
    try {
      await stageDocumentDraft({
        html: doc.editableHtml,
        name: doc.name,
        orientation: doc.editableOrientation || 'portrait',
        sourceId: doc.id,
        convertedFrom: doc.convertedFrom || '',
        originalName: doc.originalName || doc.name,
      });
      navigate('/document-editor');
    } catch (error) {
      toast.error(error?.message || 'Could not open this document in the text editor.');
    } finally {
      setEditingTextId(null);
    }
  };

  const handleEdit = async (doc) => {
    if (editingId) return;
    setEditingId(doc.id);
    try {
      let blob = doc.blob;
      let name = doc.name;
      if (doc.kind === 'pdf') {
        blob = await renderPdfPageToBlob(doc.blob, 1, { targetWidth: 2000, quality: 0.95 });
        name = `${doc.name.replace(/\.pdf$/i, '')}-page-1.png`;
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
      setEditingId(null);
    }
  };

  const requestDelete = (doc) => {
    if (documentHasActiveOrders(doc.id)) {
      toast.info('Complete or cancel its pending print order before deleting this document.');
      return;
    }
    setDeleteTarget(doc);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const result = await deleteDocument(deleteTarget.id);
      if (result.ok) {
        toast.success(`“${deleteTarget.name}” was deleted from your library.`);
        setDeleteTarget(null);
      } else {
        toast.error(result.error || 'Could not delete this document.');
        setDeleteTarget(null);
      }
    } catch (error) {
      toast.error(error?.message || 'Could not delete this document.');
    } finally {
      setDeleting(false);
    }
  };

  const filterButtons = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'pdf', label: 'PDF', count: counts.pdf },
    { key: 'image', label: 'Images', count: counts.image },
  ];

  return (
    <div className="space-y-6">
      <UploadZone compact={compact} />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-600">
            {compact ? 'Your library' : 'Document library'}
          </p>
          <h3 className="mt-1 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            {compact ? 'Recently uploaded' : 'All documents'}
            <span className="ml-2 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-blue-50 px-2 align-middle text-xs font-bold text-blue-700">
              {documents.length}
            </span>
          </h3>
        </div>

        {!compact && documents.length > 0 && (
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search documents…"
                className="input h-10 w-full py-2 pl-9 pr-8 sm:w-56"
                aria-label="Search documents"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2.5 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
              {filterButtons.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFilter(item.key)}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                    filter === item.key
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {item.label}
                  <span className="ml-1 text-[10px] opacity-60">{item.count}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {compact && documents.length > 0 && (
          <Link
            to="/documents"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-600 transition hover:gap-2.5 hover:text-blue-700"
          >
            View all documents
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>

      {documents.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-10 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="text-sm font-bold text-slate-700">No documents yet</p>
          <p className="max-w-md text-xs leading-relaxed text-slate-500">
            Drop any document above — PDF, Word, Excel, PowerPoint, OpenDocument, text, HTML,
            Markdown, CSV, images and more. It is converted privately in this browser and appears
            here ready to print and edit.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-10 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
            <Search className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="text-sm font-bold text-slate-700">No matching documents</p>
          <p className="text-xs text-slate-500">Try a different name or clear the filters.</p>
          <button
            type="button"
            className="btn btn-secondary mt-2 h-9 px-3 text-xs"
            onClick={() => {
              setQuery('');
              setFilter('all');
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
          {filtered.map((doc, index) => (
            <DocumentCard
              key={doc.id}
              doc={doc}
              index={index}
              onPreview={setPreviewDoc}
              onConfigure={setConfigureDoc}
              onDownload={handleDownload}
              onDelete={requestDelete}
              onEdit={handleEdit}
              onEditText={handleEditText}
              editing={editingId === doc.id}
              editingText={editingTextId === doc.id}
            />
          ))}
        </div>
      )}

      {previewDoc && <PreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />}

      {configureDoc && (
        <ConfigureModal doc={configureDoc} onClose={() => setConfigureDoc(null)} />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete this document?"
          message={
            <>
              <strong className="font-semibold text-slate-700">“{deleteTarget.name}”</strong> will
              be removed from this browser. Your completed order history stays intact. This cannot
              be undone.
            </>
          }
          confirmLabel="Delete document"
          loading={deleting}
          onConfirm={confirmDelete}
          onClose={() => !deleting && setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
