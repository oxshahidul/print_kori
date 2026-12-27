import { getSetting, setSetting } from './db';

const DRAFT_KEY = 'editorDraft';

/**
 * Stages a file/image for the visual editor. IndexedDB stores the blob so a
 * page refresh keeps the hand-off, and the source is consumed once when the
 * editor opens. Originals are never modified.
 */
export async function stageEditorSource(payload) {
  if (!payload?.blob) throw new Error('Choose an image or document to edit first.');
  const draft = {
    blob: payload.blob,
    name: payload.name || 'Untitled',
    kind: payload.kind || 'photo',
    source: payload.source || 'upload',
    sourceId: payload.sourceId || null,
    returnTo: payload.returnTo || '/',
    stagedAt: Date.now(),
  };
  await setSetting(DRAFT_KEY, draft);
  return draft;
}

export async function takeEditorSource() {
  const draft = await getSetting(DRAFT_KEY);
  if (!draft?.blob) return null;
  try {
    await setSetting(DRAFT_KEY, null);
  } catch {
    // The draft is still usable even if clearing the setting fails.
  }
  return draft;
}

const DOCUMENT_DRAFT_KEY = 'documentEditorDraft';

/**
 * Stages an editable document (HTML content) for the rich document editor.
 * The source document record stays untouched; saving creates a new PDF copy.
 */
export async function stageDocumentDraft(payload) {
  const draft = {
    html: payload?.html || '',
    name: payload?.name || 'Untitled Document',
    orientation: payload?.orientation === 'landscape' ? 'landscape' : 'portrait',
    sourceId: payload?.sourceId || null,
    convertedFrom: payload?.convertedFrom || '',
    originalName: payload?.originalName || payload?.name || 'Untitled Document',
    stagedAt: Date.now(),
  };
  await setSetting(DOCUMENT_DRAFT_KEY, draft);
  return draft;
}

export async function takeDocumentDraft() {
  const draft = await getSetting(DOCUMENT_DRAFT_KEY);
  if (!draft) return null;
  try {
    await setSetting(DOCUMENT_DRAFT_KEY, null);
  } catch {
    // The draft is still usable even if clearing the setting fails.
  }
  return draft;
}
