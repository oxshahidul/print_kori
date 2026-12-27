import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Brush,
  ChevronLeft,
  ChevronRight,
  Download,
  FilePenLine,
  FileText,
  Image as ImageIcon,
  Loader2,
} from 'lucide-react';
import Modal from './Modal';
import PdfPageView from './PdfPageView';
import { useToast } from '../context/ToastContext';
import { stageDocumentDraft, stageEditorSource } from '../lib/editorSession';
import { downloadBlob, formatBytes } from '../lib/format';
import { renderPdfPageToBlob } from '../lib/pdf';
import { fileTypeLabel } from '../lib/print';

export default function PreviewModal({ doc, onClose }) {
  const toast = useToast();
  const navigate = useNavigate();
  const isPdf = doc.kind === 'pdf';
  const [page, setPage] = useState(1);
  const [imageUrl, setImageUrl] = useState(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editingText, setEditingText] = useState(false);
  const editable = Boolean(doc.editableHtml);

  useEffect(() => {
    setPage(1);
  }, [doc.id]);

  useEffect(() => {
    if (isPdf || !doc.blob) return undefined;
    const url = URL.createObjectURL(doc.blob);
    setImageUrl(url);
    setImageFailed(false);
    return () => URL.revokeObjectURL(url);
  }, [doc.blob, doc.id, isPdf]);

  const safePage = Math.min(Math.max(1, page), Math.max(1, doc.pages));

  const handleDownload = () => {
    const downloadName = doc.downloadName || doc.name;
    downloadBlob(doc.blob, downloadName, doc.mime);
    toast.success(`Downloading “${downloadName}”.`);
  };

  const handleEditText = async () => {
    if (!editable) return;
    if (editingText) return;
    setEditingText(true);
    try {
      await stageDocumentDraft({
        html: doc.editableHtml,
        name: doc.name,
        orientation: doc.editableOrientation || 'portrait',
        sourceId: doc.id,
        convertedFrom: doc.convertedFrom || '',
        originalName: doc.originalName || doc.name,
      });
      onClose?.();
      navigate('/document-editor');
    } catch (error) {
      toast.error(error?.message || 'Could not open this document in the text editor.');
    } finally {
      setEditingText(false);
    }
  };

  const handleEdit = async () => {
    if (editing) return;
    setEditing(true);
    try {
      let blob = doc.blob;
      let name = doc.name;
      if (isPdf) {
        blob = await renderPdfPageToBlob(doc.blob, safePage, {
          targetWidth: 2000,
          quality: 0.95,
        });
        name = `${doc.name.replace(/\.pdf$/i, '')}-page-${safePage}.png`;
      }
      await stageEditorSource({
        blob,
        name,
        kind: 'document',
        source: 'document',
        sourceId: doc.id,
        returnTo: '/documents',
      });
      onClose?.();
      navigate('/editor');
    } catch (error) {
      toast.error(error?.message || 'Could not open this page in the visual editor.');
    } finally {
      setEditing(false);
    }
  };

  return (
    <Modal
      onClose={onClose}
      size="xl"
      headerContent={
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-600">
            {isPdf ? <FileText className="h-5 w-5" /> : <ImageIcon className="h-5 w-5" />}
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-slate-900 sm:text-lg">{doc.name}</h2>
            <p className="mt-0.5 truncate text-xs text-slate-500 sm:text-sm">
              {fileTypeLabel(doc)} · {doc.pages} page{doc.pages === 1 ? '' : 's'} ·{' '}
              {formatBytes(doc.size)}
            </p>
          </div>
        </div>
      }
    >
      {isPdf && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              disabled={safePage <= 1}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="min-w-[112px] rounded-xl bg-slate-100 px-3 py-2 text-center text-xs font-bold text-slate-700">
              Page {safePage} <span className="font-medium text-slate-400">of {doc.pages}</span>
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setPage((value) => Math.min(doc.pages, value + 1))}
              disabled={safePage >= doc.pages}
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <span className="text-xs font-medium text-slate-400">Scroll to inspect the full page</span>
        </div>
      )}

      <div className="bg-slate-100/80 p-4 sm:p-6">
        {isPdf ? (
          <div className="mx-auto w-full max-w-[680px] overflow-hidden rounded-xl bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.45)] ring-1 ring-slate-200">
            <PdfPageView blob={doc.blob} pageNumber={safePage} quality={1.9} />
          </div>
        ) : imageUrl && !imageFailed ? (
          <div className="flex min-h-[240px] items-center justify-center">
            <img
              src={imageUrl}
              alt={`Preview of ${doc.name}`}
              onError={() => setImageFailed(true)}
              className="mx-auto max-h-[68vh] w-auto max-w-full rounded-xl bg-white object-contain shadow-[0_20px_60px_-24px_rgba(15,23,42,0.45)] ring-1 ring-slate-200"
            />
          </div>
        ) : (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 text-slate-500">
            <ImageIcon className="h-9 w-9 text-slate-300" aria-hidden="true" />
            <p className="text-sm font-semibold">
              {imageUrl ? 'This image preview could not be loaded.' : 'Preparing preview…'}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 bg-white px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="text-xs text-slate-400">Stored privately in this browser.</p>
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
          {editable && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleEditText}
              disabled={editingText}
            >
              {editingText ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <FilePenLine className="h-4 w-4" aria-hidden="true" />
              )}
              {editingText ? 'Opening…' : 'Edit document text'}
            </button>
          )}
          <button
            type="button"
            className={`btn ${editable ? 'btn-secondary' : 'btn-primary'}`}
            onClick={handleEdit}
            disabled={editing}
          >
            {editing ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Brush className="h-4 w-4" aria-hidden="true" />
            )}
            {editing
              ? 'Preparing…'
              : isPdf
                ? 'Edit page in visual editor'
                : 'Edit in visual editor'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close preview
          </button>
          <button type="button" className="btn btn-primary" onClick={handleDownload}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Download file
          </button>
        </div>
      </div>
    </Modal>
  );
}
