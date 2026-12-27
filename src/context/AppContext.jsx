import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as db from '../lib/db';
import {
  DEFAULT_PHOTO_PRICING,
  DEFAULT_PRICING,
  MAX_FILE_SIZE,
  generateOrderNumber,
  getFileType,
  getOrderCategory,
  getOrderPhotoIds,
  makeId,
} from '../lib/print';
import { validateImageBlob } from '../lib/pdf';
import { makeDocumentRecord, prepareDocumentFile } from '../lib/documentConverter';

const AppContext = createContext(null);

const ACTIVE_STATUSES = ['pending', 'printing'];

function cleanPricing(input) {
  const stored = input && typeof input === 'object' ? input : {};
  const base = {
    ...DEFAULT_PRICING,
    ...stored,
    photo: { ...DEFAULT_PHOTO_PRICING, ...(stored.photo || {}) },
  };
  const num = (value, fallback) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  };
  // Older saves used Indian rupees and had no photo prices. Keep their custom
  // document rates but move the currency symbol to Bangladeshi Taka.
  const legacyCurrency = stored.currency === '₹' && !stored.photo;
  const currency = legacyCurrency
    ? '৳'
    : String(base.currency || '৳').trim().slice(0, 4) || '৳';
  const photo = {};
  Object.keys(DEFAULT_PHOTO_PRICING).forEach((key) => {
    photo[key] = num(base.photo[key], DEFAULT_PHOTO_PRICING[key]);
  });
  return {
    currency,
    a4bw: num(base.a4bw, DEFAULT_PRICING.a4bw),
    a4color: num(base.a4color, DEFAULT_PRICING.a4color),
    a3bw: num(base.a3bw, DEFAULT_PRICING.a3bw),
    a3color: num(base.a3color, DEFAULT_PRICING.a3color),
    duplexDiscount: Math.min(100, Math.max(0, num(base.duplexDiscount, DEFAULT_PRICING.duplexDiscount))),
    photo,
  };
}

export function AppProvider({ children }) {
  const [documents, setDocuments] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [orders, setOrders] = useState([]);
  const [pricing, setPricing] = useState(DEFAULT_PRICING);
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState(null);

  const loadAll = useCallback(async () => {
    const [docs, photoList, orderList, storedPricing] = await Promise.all([
      db.getDocuments(),
      db.getPhotos(),
      db.getOrders(),
      db.getSetting('pricing'),
    ]);
    const nextPricing = cleanPricing(storedPricing);
    if (!storedPricing) {
      await db.setSetting('pricing', nextPricing);
    } else if (nextPricing.currency !== storedPricing.currency || !storedPricing.photo) {
      // Persist migrated legacy pricing once (₹ → ৳ and photo rate defaults).
      await db.setSetting('pricing', nextPricing);
    }
    setDocuments(docs);
    setPhotos(photoList);
    setOrders(orderList);
    setPricing(nextPricing);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await loadAll();
        if (alive) setReady(true);
      } catch (error) {
        if (alive) setBootError(error?.message || 'Could not open your local print desk.');
      }
    })();
    return () => {
      alive = false;
    };
  }, [loadAll]);

  const refresh = useCallback(async () => {
    await loadAll();
  }, [loadAll]);

  const updatePricing = useCallback(async (nextPricing) => {
    const cleaned = cleanPricing(nextPricing);
    await db.setSetting('pricing', cleaned);
    setPricing(cleaned);
    return cleaned;
  }, []);

  /**
   * Validate, convert when needed and store uploaded files in IndexedDB.
   * Accepts PDFs, images, Word, Excel, PowerPoint, OpenDocument, RTF, HTML,
   * Markdown, CSV, plain text and code. Returns { added, errors } so the
   * uploader can report partial success clearly.
   */
  const uploadDocuments = useCallback(async (fileList, onProgress) => {
    const files = Array.from(fileList || []);
    const added = [];
    const errors = [];

    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      const displayName = file?.name || 'File';
      onProgress?.(index, files.length, displayName);
      try {
        const prepared = await prepareDocumentFile(file);
        const doc = makeDocumentRecord(prepared, file);
        await db.putDocument(doc);
        added.push(doc);
        setDocuments((current) => [doc, ...current]);
      } catch (error) {
        errors.push({ name: displayName, message: error?.message || 'Upload failed.' });
      }
      onProgress?.(index + 1, files.length, displayName);
    }
    return { added, errors };
  }, []);

  /**
   * Saves the document editor output as a brand-new library document. The
   * source document is never overwritten, matching the visual editor flow.
   */
  const saveEditableDocument = useCallback(async (payload) => {
    if (!payload?.blob) throw new Error('The document is empty.');
    const rawName = String(payload.name || 'Untitled Document').trim() || 'Untitled Document';
    const base = rawName.replace(/\.pdf$/i, '') || 'Untitled Document';
    const name = `${base}.pdf`;
    const doc = {
      id: makeId('doc'),
      name,
      kind: 'pdf',
      mime: 'application/pdf',
      extension: 'pdf',
      size: payload.blob.size,
      originalSize: payload.originalSize ?? payload.blob.size,
      pages: Math.max(1, payload.pages || 1),
      blob: payload.blob,
      downloadName: name,
      editableHtml: payload.editableHtml || '',
      editableOrientation: payload.orientation === 'landscape' ? 'landscape' : 'portrait',
      convertedFrom: payload.convertedFrom || 'DOCUMENT EDITOR',
      originalMime: 'application/pdf',
      originalExtension: 'pdf',
      originalName: payload.originalName || rawName,
      sourceId: payload.sourceId || null,
      createdAt: new Date().toISOString(),
    };
    await db.putDocument(doc);
    setDocuments((current) => [doc, ...current]);
    return doc;
  }, []);

  /**
   * Validate and store a photo for the photo press studio.
   */
  const uploadPhoto = useCallback(async (file) => {
    if (!file || file.size === 0) throw new Error('The photo file is empty.');
    if (file.size > MAX_FILE_SIZE) throw new Error('Photo is larger than the 50 MB limit.');
    const typeInfo = getFileType(file);
    if (!typeInfo || typeInfo.kind !== 'image') {
      throw new Error('Unsupported photo type. Please upload JPG, JPEG or PNG.');
    }
    let dimensions;
    try {
      dimensions = await validateImageBlob(file);
    } catch {
      throw new Error('This image could not be read. It may be damaged or incomplete.');
    }
    const photo = {
      id: makeId('photo'),
      name: file.name || 'Photo',
      mime: typeInfo.mime,
      extension: typeInfo.extension,
      size: file.size,
      width: dimensions?.width || 0,
      height: dimensions?.height || 0,
      blob: new Blob([file], { type: typeInfo.mime }),
      createdAt: new Date().toISOString(),
    };
    await db.putPhoto(photo);
    setPhotos((current) => [photo, ...current]);
    return photo;
  }, []);

  const photoHasActiveOrders = useCallback(
    (id) =>
      orders.some(
        (order) =>
          getOrderCategory(order) === 'photo' &&
          getOrderPhotoIds(order).includes(id) &&
          ACTIVE_STATUSES.includes(order.status),
      ),
    [orders],
  );

  const deletePhoto = useCallback(
    async (id) => {
      const active = orders.some(
        (order) =>
          getOrderCategory(order) === 'photo' &&
          getOrderPhotoIds(order).includes(id) &&
          ACTIVE_STATUSES.includes(order.status),
      );
      if (active) {
        return {
          ok: false,
          error: 'This photo has a pending photo order. Complete or cancel that order before deleting the photo.',
        };
      }
      await db.deletePhotoRecord(id);
      setPhotos((current) => current.filter((photo) => photo.id !== id));
      return { ok: true };
    },
    [orders],
  );

  const deleteDocument = useCallback(
    async (id) => {
      const active = orders.some(
        (order) => order.documentId === id && ACTIVE_STATUSES.includes(order.status),
      );
      if (active) {
        return {
          ok: false,
          error: 'This document has a pending print order. Complete or cancel that order before deleting the file.',
        };
      }
      await db.deleteDocumentRecord(id);
      setDocuments((current) => current.filter((doc) => doc.id !== id));
      return { ok: true };
    },
    [orders],
  );

  const documentHasActiveOrders = useCallback(
    (id) => orders.some((order) => order.documentId === id && ACTIVE_STATUSES.includes(order.status)),
    [orders],
  );

  const addOrder = useCallback(async (draft) => {
    const now = new Date().toISOString();
    const order = {
      id: makeId('ord'),
      orderNumber: generateOrderNumber(),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
      startedAt: null,
      completedAt: null,
      cancelledAt: null,
      ...draft,
    };
    await db.putOrder(order);
    setOrders((current) => [order, ...current]);
    return order;
  }, []);

  const updateOrderStatus = useCallback(async (id, status) => {
    const current = orders.find((order) => order.id === id);
    if (!current || current.status === status) return current;
    const now = new Date().toISOString();
    let patch = {};
    if (status === 'pending') {
      patch = { startedAt: null, completedAt: null, cancelledAt: null };
    } else if (status === 'printing') {
      patch = {
        startedAt: current.startedAt || now,
        completedAt: null,
        cancelledAt: null,
      };
    } else if (status === 'completed') {
      patch = {
        startedAt: current.startedAt || now,
        completedAt: now,
        cancelledAt: null,
      };
    } else if (status === 'cancelled') {
      patch = {
        completedAt: null,
        cancelledAt: now,
      };
    }
    const updated = { ...current, ...patch, status, updatedAt: now };
    await db.putOrder(updated);
    setOrders((list) => list.map((order) => (order.id === id ? updated : order)));
    return updated;
  }, [orders]);

  const deleteOrder = useCallback(async (id) => {
    await db.deleteOrderRecord(id);
    setOrders((list) => list.filter((order) => order.id !== id));
  }, []);

  const restoreBackupData = useCallback(async (payload) => {
    await db.replaceAllData(payload);
    await loadAll();
  }, [loadAll]);

  const value = useMemo(
    () => ({
      documents,
      photos,
      orders,
      pricing,
      ready,
      bootError,
      refresh,
      uploadDocuments,
      saveEditableDocument,
      uploadPhoto,
      deleteDocument,
      deletePhoto,
      documentHasActiveOrders,
      photoHasActiveOrders,
      addOrder,
      updateOrderStatus,
      deleteOrder,
      updatePricing,
      restoreBackupData,
    }),
    [
      documents,
      photos,
      orders,
      pricing,
      ready,
      bootError,
      refresh,
      uploadDocuments,
      saveEditableDocument,
      uploadPhoto,
      deleteDocument,
      deletePhoto,
      documentHasActiveOrders,
      photoHasActiveOrders,
      addOrder,
      updateOrderStatus,
      deleteOrder,
      updatePricing,
      restoreBackupData,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider.');
  return context;
}
