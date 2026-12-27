import { pbkdf2Async } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, hexToBytes, randomBytes, utf8ToBytes } from '@noble/hashes/utils';
import { getSetting, setSetting } from './db';

export const DEFAULT_ADMIN_PIN = '2580';
export const PIN_PATTERN = /^\d{4,8}$/;

const SESSION_KEY = 'msp_admin_unlocked';
const PIN_ITERATIONS = 80000;

async function derivePinHash(pin, saltHex, iterations) {
  const bytes = await pbkdf2Async(sha256, utf8ToBytes(String(pin)), hexToBytes(saltHex), {
    c: iterations,
    dkLen: 32,
  });
  return bytesToHex(bytes);
}

function safeEqual(a, b) {
  const left = String(a || '');
  const right = String(b || '');
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Returns the stored admin credentials, bootstrapping the default PIN on first run.
 * Only a salted PBKDF2 hash is stored — never the PIN itself.
 */
let pendingBootstrap = null;

async function readAdminAuth() {
  return getSetting('adminAuth');
}

export async function getAdminAuth() {
  let auth = await readAdminAuth();
  if (auth?.salt && auth?.hash) return auth;

  // React StrictMode (and multiple tabs) can ask concurrently on first run — share one bootstrap.
  if (!pendingBootstrap) {
    pendingBootstrap = (async () => {
      const again = await readAdminAuth();
      if (again?.salt && again?.hash) return again;
      const salt = bytesToHex(randomBytes(16));
      const hash = await derivePinHash(DEFAULT_ADMIN_PIN, salt, PIN_ITERATIONS);
      const fresh = {
        salt,
        hash,
        iterations: PIN_ITERATIONS,
        isDefault: true,
        updatedAt: new Date().toISOString(),
      };
      await setSetting('adminAuth', fresh);
      return fresh;
    })();
  }

  try {
    return await pendingBootstrap;
  } finally {
    pendingBootstrap = null;
  }
}

export async function verifyAdminPin(pin, authInfo) {
  const auth = authInfo || (await getAdminAuth());
  if (!PIN_PATTERN.test(String(pin || ''))) return false;
  const candidate = await derivePinHash(pin, auth.salt, auth.iterations || PIN_ITERATIONS);
  return safeEqual(candidate, auth.hash);
}

export async function changeAdminPin(currentPin, newPin, authInfo) {
  const auth = authInfo || (await getAdminAuth());
  const validCurrent = await verifyAdminPin(currentPin, auth);
  if (!validCurrent) {
    return { ok: false, error: 'Your current PIN is incorrect.' };
  }
  if (!PIN_PATTERN.test(String(newPin || ''))) {
    return { ok: false, error: 'New PIN must be 4 to 8 digits (numbers only).' };
  }
  if (String(newPin) === String(currentPin)) {
    return { ok: false, error: 'New PIN must be different from the current PIN.' };
  }
  const salt = bytesToHex(randomBytes(16));
  const hash = await derivePinHash(newPin, salt, PIN_ITERATIONS);
  const next = {
    salt,
    hash,
    iterations: PIN_ITERATIONS,
    isDefault: false,
    updatedAt: new Date().toISOString(),
  };
  await setSetting('adminAuth', next);
  return { ok: true, auth: next };
}

export function isAdminUnlocked() {
  try {
    return sessionStorage.getItem(SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function unlockAdmin() {
  try {
    sessionStorage.setItem(SESSION_KEY, '1');
  } catch {
    // Session storage can be unavailable in hardened browsers; access still works for this page view.
  }
}

export function lockAdmin() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore.
  }
}
