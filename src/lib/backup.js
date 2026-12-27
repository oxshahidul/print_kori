import { gcm } from '@noble/ciphers/aes';
import { pbkdf2Async } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToUtf8, randomBytes, utf8ToBytes } from '@noble/hashes/utils';

const BACKUP_APP = 'my-smart-print';
const BACKUP_VERSION = 1;
const KDF_ITERATIONS = 210000;
const MIN_PASSPHRASE = 6;

function bytesToBase64(bytes) {
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read file data.'));
    reader.readAsDataURL(blob);
  });
}

async function deriveBackupKey(passphrase, salt, iterations) {
  return pbkdf2Async(sha256, utf8ToBytes(String(passphrase)), salt, {
    c: iterations,
    dkLen: 32,
  });
}

function backupFilename() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `my-smart-print-backup-${y}-${m}-${d}.mspbackup`;
}

/**
 * Creates an AES-256-GCM encrypted backup blob. Documents are embedded as base64.
 * Nothing is sent anywhere — the caller downloads the returned blob.
 */
export async function createBackupFile(
  { documents, orders, photos = [], pricing },
  passphrase,
) {
  if (String(passphrase || '').length < MIN_PASSPHRASE) {
    throw new Error(`Use a backup password with at least ${MIN_PASSPHRASE} characters.`);
  }

  const docsForBackup = [];
  for (const doc of documents) {
    const { blob, ...meta } = doc;
    docsForBackup.push({
      ...meta,
      blobBase64: await blobToBase64(blob),
    });
  }

  const photosForBackup = [];
  for (const photo of photos) {
    const { blob, ...meta } = photo;
    photosForBackup.push({
      ...meta,
      blobBase64: await blobToBase64(blob),
    });
  }

  const payload = {
    documents: docsForBackup,
    photos: photosForBackup,
    orders,
    pricing,
    exportedAt: new Date().toISOString(),
  };

  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveBackupKey(passphrase, salt, KDF_ITERATIONS);
  const ciphertext = gcm(key, iv).encrypt(utf8ToBytes(JSON.stringify(payload)));

  const envelope = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    encrypted: true,
    algorithm: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    kdfIterations: KDF_ITERATIONS,
    exportedAt: payload.exportedAt,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    data: bytesToBase64(ciphertext),
  };

  return {
    filename: backupFilename(),
    blob: new Blob([JSON.stringify(envelope)], { type: 'application/json' }),
    summary: {
      documents: docsForBackup.length,
      photos: photosForBackup.length,
      orders: orders.length,
      exportedAt: payload.exportedAt,
    },
  };
}

function validatePayload(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('Backup content is invalid.');
  if (!Array.isArray(payload.documents) || !Array.isArray(payload.orders)) {
    throw new Error('Backup is missing its documents or orders.');
  }
  const documents = payload.documents.map((doc) => {
    if (!doc || typeof doc.id !== 'string' || typeof doc.name !== 'string') {
      throw new Error('A document entry in this backup is invalid.');
    }
    if (typeof doc.blobBase64 !== 'string') {
      throw new Error(`Document “${doc.name}” has no file data in this backup.`);
    }
    const { blobBase64, ...meta } = doc;
    let bytes;
    try {
      bytes = base64ToBytes(blobBase64);
    } catch {
      throw new Error(`Document “${doc.name}” has damaged file data.`);
    }
    return { ...meta, blob: new Blob([bytes], { type: meta.mime || 'application/octet-stream' }) };
  });

  const photos = (Array.isArray(payload.photos) ? payload.photos : []).map((photo) => {
    if (!photo || typeof photo.id !== 'string' || typeof photo.name !== 'string') {
      throw new Error('A photo entry in this backup is invalid.');
    }
    if (typeof photo.blobBase64 !== 'string') {
      throw new Error(`Photo “${photo.name}” has no image data in this backup.`);
    }
    const { blobBase64, ...meta } = photo;
    let bytes;
    try {
      bytes = base64ToBytes(blobBase64);
    } catch {
      throw new Error(`Photo “${photo.name}” has damaged image data.`);
    }
    return { ...meta, blob: new Blob([bytes], { type: meta.mime || 'image/jpeg' }) };
  });

  const orders = payload.orders.filter(
    (order) => order && typeof order.id === 'string' && order.options && order.pricing,
  );
  if (orders.length !== payload.orders.length) {
    throw new Error('An order entry in this backup is invalid.');
  }

  return {
    documents,
    photos,
    orders,
    pricing: payload.pricing && typeof payload.pricing === 'object' ? payload.pricing : null,
  };
}

/**
 * Decrypts and validates a backup file. Throws user-friendly errors.
 */
export async function readBackupFile(file, passphrase) {
  if (!file) throw new Error('Choose a backup file first.');
  if (String(passphrase || '').length < MIN_PASSPHRASE) {
    throw new Error(`Enter the backup password (at least ${MIN_PASSPHRASE} characters).`);
  }

  let envelope;
  try {
    envelope = JSON.parse(await file.text());
  } catch {
    throw new Error('This is not a valid My Smart Print backup file.');
  }

  if (envelope?.app !== BACKUP_APP) {
    throw new Error('This file was not created by My Smart Print.');
  }
  if (envelope.version !== BACKUP_VERSION || !envelope.data) {
    throw new Error('This backup version is not supported.');
  }

  let plain;
  try {
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const ciphertext = base64ToBytes(envelope.data);
    const iterations = Number(envelope.kdfIterations) || KDF_ITERATIONS;
    const key = await deriveBackupKey(passphrase, salt, iterations);
    plain = gcm(key, iv).decrypt(ciphertext);
  } catch {
    throw new Error('Incorrect backup password, or the backup file is damaged.');
  }

  let payload;
  try {
    payload = JSON.parse(bytesToUtf8(plain));
  } catch {
    throw new Error('The decrypted backup content is not readable.');
  }
  return validatePayload(payload);
}
