// PrintKori backend — PostgreSQL store (backend/db.mjs) + local file uploads.
// The HTTP API shape is unchanged from the previous JSON-store version.
import http from 'node:http';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  initDb, query, queryOne, withTransaction,
  userFromRow, shopFromRow, orderFromRow, deviceFromRow, printerFromRow, claimFromRow,
} from './db.mjs';
import { convertWordToPdf, wordFileKind } from './wordPdf.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const DIST_DIR = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT || 8787);
const MAX_BODY = 40 * 1024 * 1024; // 40 MB (base64 PDF)

const DEFAULT_PRICING = {
  a4bw: 2, a4color: 10, a3bw: 5, a3color: 20, duplexDiscount: 5,
  photoR4: 15, photoR5: 25, photoR6: 35, photoR8: 60, photoA4: 40, photoA3: 80,
  passportSheet: 60, stampSheet: 50, passportSheetA4: 120, stampSheetA4: 100,
};
const PHOTO_PAPERS = ['4R', '5R', '6R', '8R', 'A4', 'A3', 'PASSPORT', 'STAMP'];

const id = (p = '') => `${p}${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
const now = () => new Date().toISOString();
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(String(pw), salt, 64).toString('hex')}`;
}
function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  try {
    const expected = Buffer.from(hash, 'hex');
    const actual = crypto.scryptSync(String(pw), salt, 64);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}
// A shop may enable several payment modes at once (cash + bKash number +
// bKash merchant PG); stored comma-joined in the legacy payment_mode column.
// Legacy single values ('cash_only' | 'bkash_number' | 'bkash_pg') still parse.
const PAYMENT_MODES = ['cash', 'bkash_number', 'bkash_pg'];
function sanitizePaymentModes(input, fallbackRaw) {
  let arr = [];
  if (Array.isArray(input)) arr = input;
  else if (typeof input === 'string') arr = input === 'cash_only' ? ['cash'] : input.split(',');
  else if (fallbackRaw != null) arr = [fallbackRaw];
  const clean = PAYMENT_MODES.filter((m) => arr.map((x) => (String(x).trim() === 'cash_only' ? 'cash' : String(x).trim())).includes(m));
  return clean.length ? clean : ['cash'];
}
function paymentModesOf(shopOrRaw) {
  const raw = typeof shopOrRaw === 'string' ? shopOrRaw : shopOrRaw?.paymentMode;
  return sanitizePaymentModes(raw, 'cash_only');
}
function paymentModeStorage(modes) {
  return modes.join(',');
}
function slugify(text) {
  return String(text || 'shop').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shop';
}
async function uniqueSlug(base) {
  let slug = base; let n = 2;
  while (await queryOne(`SELECT 1 AS x FROM shops WHERE slug = $1`, [slug])) slug = `${base}-${n++}`;
  return slug;
}
async function makeToken(ownerId, shopId) {
  const token = crypto.randomBytes(32).toString('hex');
  await query(`INSERT INTO sessions (token_hash, owner_id, shop_id) VALUES ($1, $2, $3)`, [sha256(token), ownerId, shopId]);
  return token;
}
async function genRefCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do { code = Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join(''); }
  while (await queryOne(`SELECT 1 AS x FROM shops WHERE referral_code = $1`, [code]));
  return code;
}
async function ensureRefCode(shop) {
  if (shop.referralCode) return shop.referralCode;
  const code = await genRefCode();
  await query(`UPDATE shops SET referral_code = $1 WHERE id = $2 AND referral_code IS NULL`, [code, shop.id]);
  const row = await queryOne(`SELECT referral_code FROM shops WHERE id = $1`, [shop.id]);
  shop.referralCode = row?.referral_code || code;
  return shop.referralCode;
}
async function authOwner(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return null;
  const session = await queryOne(`SELECT owner_id, shop_id FROM sessions WHERE token_hash = $1`, [sha256(token)]);
  if (!session) return null;
  const userRow = await queryOne(`SELECT * FROM users WHERE id = $1`, [session.owner_id]);
  const shopRow = await queryOne(`SELECT * FROM shops WHERE id = $1`, [session.shop_id]);
  if (!userRow || !shopRow) return null;
  const user = userFromRow(userRow);
  const shop = shopFromRow(shopRow);
  if (shop) await ensureRefCode(shop);
  return user && shop ? { user, shop, token } : null;
}
async function orderToken() {
  let t;
  do { t = String(Math.floor(100000 + Math.random() * 900000)); }
  while (await queryOne(`SELECT 1 AS x FROM orders WHERE token = $1 AND status NOT IN ('PRINTED', 'FAILED', 'REJECTED', 'CANCELLED')`, [t]));
  return t;
}
function parseRangeCount(range, totalPages) {
  if (!range) return totalPages;
  let count = 0;
  for (const part of String(range).split(',')) {
    const m = part.trim().match(/^(\d+)(?:-(\d+))?$/);
    if (!m) continue;
    const a = Number(m[1]); const b = m[2] ? Number(m[2]) : a;
    if (b >= a) count += b - a + 1;
  }
  return Math.max(1, Math.min(count || totalPages, totalPages));
}
async function countPdfPages(buffer) {
  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = '';
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), disableWorker: true }).promise;
    const n = doc.numPages;
    await doc.destroy();
    return n;
  } catch {
    // Fallback: very rough count of "/Type /Page" markers (not "/Pages")
    const text = buffer.toString('latin1');
    const matches = text.match(/\/Type\s*\/Page(?![s\w])/g);
    return Math.max(1, matches ? matches.length : 1);
  }
}
function calcAmount(shop, { colorMode, paperSize, copies, duplex, rangeCount, orderType = 'pdf', sheetPaper }) {
  const p = { ...DEFAULT_PRICING, ...(shop.pricing || {}) };
  if (orderType === 'image') {
    const key = paperSize === 'PASSPORT' && sheetPaper === 'A4' ? 'passportSheetA4'
      : paperSize === 'STAMP' && sheetPaper === 'A4' ? 'stampSheetA4'
      : { PASSPORT: 'passportSheet', STAMP: 'stampSheet', '4R': 'photoR4', '5R': 'photoR5', '6R': 'photoR6', '8R': 'photoR8', A4: 'photoA4', A3: 'photoA3' }[paperSize] || 'photoA4';
    const rate = Number(p[key]) || DEFAULT_PRICING[key];
    return { rate, printedSides: copies, discount: 0, total: Math.round(rate * copies * 100) / 100 };
  }
  let rate;
  if (paperSize === 'A3') rate = colorMode === 'color' ? p.a3color : p.a3bw;
  else rate = colorMode === 'color' ? p.a4color : p.a4bw;
  if (orderType === 'certificate') {
    return { rate, printedSides: copies, discount: 0, total: Math.round(rate * copies * 100) / 100 };
  }
  const sides = duplex ? Math.ceil(rangeCount / 2) : rangeCount;
  const printedSides = sides * copies;
  let total = rate * printedSides;
  let discount = 0;
  if (duplex && p.duplexDiscount) { discount = Math.round((total * p.duplexDiscount) / 100 * 100) / 100; total -= discount; }
  return { rate, printedSides, discount, total: Math.round(total * 100) / 100 };
}
async function queueIdsForShop(shopId) {
  const rows = await query(
    `SELECT id FROM orders WHERE shop_id = $1 AND status IN ('QUEUED', 'PRINTING') ORDER BY created_at ASC`,
    [shopId],
  );
  return new Map(rows.map((r, i) => [r.id, i]));
}
async function publicOrder(order, queueMap) {
  let pos = null;
  if (['QUEUED', 'PRINTING'].includes(order.status)) {
    const map = queueMap || (await queueIdsForShop(order.shopId));
    pos = map.get(order.id) ?? null;
  }
  const { filePath, ...rest } = order;
  return { ...rest, queuePosition: pos, fileDeleted: Boolean(order.fileDeletedAt) };
}
async function suitablePrinter(q, deviceId, order) {
  const rows = await q(`SELECT * FROM printers WHERE device_id = $1 AND enabled = TRUE ORDER BY created_at ASC`, [deviceId]);
  const printers = rows.map(printerFromRow);
  if (!printers.length) return null;
  const preferColor = order.colorMode === 'color';
  return printers.find((p) => p.isColor === preferColor) || printers.find((p) => p.isColor) || printers[0];
}
async function printerBusy(q, deviceId, printerName) {
  const row = await q(
    `SELECT 1 AS x FROM orders WHERE device_id = $1 AND printer_name = $2 AND status = 'PRINTING' LIMIT 1`,
    [deviceId, printerName],
  );
  return row.length > 0;
}
async function deleteOrderFile(order) {
  if (order.filePath) {
    await fs.unlink(order.filePath).catch(() => {});
    await query(`UPDATE orders SET file_deleted_at = clock_timestamp() WHERE id = $1`, [order.id]);
    order.fileDeletedAt = now();
  }
}
async function cleanupOldFiles() {
  const cutoff = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const rows = await query(
    `SELECT * FROM orders WHERE file_deleted_at IS NULL AND file_path IS NOT NULL AND created_at < $1 AND status <> 'PRINTING'`,
    [cutoff],
  );
  for (const row of rows) {
    const order = orderFromRow(row);
    if (order.filePath) {
      await fs.unlink(order.filePath).catch(() => {});
      await query(`UPDATE orders SET file_deleted_at = clock_timestamp(), updated_at = clock_timestamp() WHERE id = $1`, [order.id]);
    }
  }
}

// ---------- HTTP helpers ----------
function sendJson(res, code, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let total = 0; let tooLarge = false;
    req.on('data', (c) => {
      total += c.length;
      if (total > MAX_BODY) { tooLarge = true; chunks.length = 0; return; }
      if (!tooLarge) chunks.push(c);
    });
    req.on('end', () => {
      if (tooLarge) return reject(Object.assign(new Error('File too large (max 40 MB).'), { statusCode: 413 }));
      const text = Buffer.concat(chunks).toString('utf8');
      try { resolve(text ? JSON.parse(text) : {}); } catch { const e = new Error('Invalid JSON body.'); e.statusCode = 400; reject(e); }
    });
    req.on('error', reject);
  });
}
const fail = (res, e) => sendJson(res, e.statusCode || 500, { ok: false, error: e.message || 'Server error' });
const err = (msg, code = 400) => Object.assign(new Error(msg), { statusCode: code });

// ---------- Route handlers ----------
async function handleApi(req, res, url) {
  const p = url.pathname;
  const method = req.method;

  if (method === 'OPTIONS') return sendJson(res, 204, {});
  if (p === '/api/health') return sendJson(res, 200, { ok: true, service: 'printkori', time: now() });

  // Exact Word -> PDF conversion on the server (LibreOffice / MS Word),
  // so uploaded .doc/.docx files convert without losing their formatting.
  if (method === 'POST' && p === '/api/convert/word-to-pdf') {
    const b = await readBody(req);
    const base64 = String(b.fileBase64 || '').replace(/^data:.*;base64,/, '').replace(/\s+/g, '');
    if (!base64) throw err('Word file দিন।');
    const buffer = Buffer.from(base64, 'base64');
    if (!buffer.length) throw err('File খালি।');
    if (buffer.length > 30 * 1024 * 1024) throw err('File 30 MB এর বড়।', 413);
    const kind = wordFileKind(buffer);
    if (!kind) throw err('শুধু .doc / .docx file convert করা যাবে।', 400);
    const { pdf, converter } = await convertWordToPdf(buffer, kind);
    const pages = await countPdfPages(pdf);
    return sendJson(res, 200, { ok: true, pdfBase64: pdf.toString('base64'), pages, converter });
  }

  // ----- Auth -----
  if (method === 'POST' && p === '/api/auth/register') {
    const b = await readBody(req);
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    const shopName = String(b.shopName || '').trim();
    if (!email.includes('@')) throw err('Valid email দিন।');
    if (password.length < 6) throw err('Password কমপক্ষে ৬ অক্ষরের দিন।');
    if (!shopName) throw err('দোকানের নাম দিন।');
    if (await queryOne(`SELECT 1 AS x FROM users WHERE email = $1`, [email])) throw err('এই email দিয়ে আগেই account আছে। Login করুন।', 409);
    const referredRow = b.referralCode
      ? await queryOne(`SELECT id FROM shops WHERE referral_code = $1`, [String(b.referralCode).toUpperCase()])
      : null;
    const userId = id('u_');
    const shopId = id('s_');
    const slug = await uniqueSlug(slugify(b.slug || shopName));
    const referralCode = await genRefCode();
    let created;
    try {
      created = await withTransaction(async (client) => {
        const u = (await client.query(
          `INSERT INTO users (id, email, password_hash) VALUES ($1, $2, $3) RETURNING *`,
          [userId, email, hashPassword(password)],
        )).rows[0];
        const s = (await client.query(
          `INSERT INTO shops (id, owner_id, name, slug, address, phone, bkash_number, payment_mode,
             bkash_auto_print, auto_print, referral_code, referred_by, pricing, trial_ends_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14) RETURNING *`,
          [
            shopId, userId, shopName, slug,
            String(b.address || ''), String(b.phone || ''),
            String(b.bkashNumber || ''), paymentModeStorage(sanitizePaymentModes(b.paymentModes ?? b.paymentMode)),
            b.bkashAutoPrint !== false, b.autoPrint !== false,
            referralCode, referredRow?.id || null,
            JSON.stringify({ ...DEFAULT_PRICING }),
            new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString(),
          ],
        )).rows[0];
        return { u, s };
      });
    } catch (e) {
      if (e.code === '23505') throw err('এই email দিয়ে আগেই account আছে। Login করুন।', 409);
      throw e;
    }
    const token = await makeToken(userId, shopId);
    return sendJson(res, 201, { ok: true, token, user: { email }, shop: shopFromRow(created.s) });
  }
  if (method === 'POST' && p === '/api/auth/login') {
    const b = await readBody(req);
    const email = String(b.email || '').trim().toLowerCase();
    const userRow = await queryOne(`SELECT * FROM users WHERE email = $1`, [email]);
    const user = userRow ? userFromRow(userRow) : null;
    if (!user || !verifyPassword(b.password || '', user.passwordHash)) throw err('Email বা password ভুল।', 401);
    const shopRow = await queryOne(`SELECT * FROM shops WHERE owner_id = $1`, [user.id]);
    if (!shopRow) throw err('Email বা password ভুল।', 401);
    const shop = shopFromRow(shopRow);
    const token = await makeToken(user.id, shop.id);
    return sendJson(res, 200, { ok: true, token, user: { email }, shop });
  }
  if (p === '/api/auth/me' && method === 'GET') {
    const a = await authOwner(req);
    if (!a) throw err('Login প্রয়োজন।', 401);
    return sendJson(res, 200, { ok: true, user: { email: a.user.email }, shop: a.shop });
  }
  if (p === '/api/auth/google' && method === 'GET') {
    return sendJson(res, 200, {
      ok: true, configured: Boolean(process.env.GOOGLE_CLIENT_ID),
      clientId: process.env.GOOGLE_CLIENT_ID || '',
      message: process.env.GOOGLE_CLIENT_ID ? 'Google OAuth configured.' : 'Google login ekhono configure hoy nai — local e email/password diye account khulun, production e Google client id boslei cholbe.',
    });
  }
  if (method === 'POST' && p === '/api/auth/google') {
    if (!process.env.GOOGLE_CLIENT_ID) throw err('Google login ekhono configure hoy nai।', 503);
    const b = await readBody(req);
    let credential = String(b.credential || '').trim();
    if (b.code) {
      // Redirect OAuth flow: exchange the authorization code for an id_token server-side.
      if (!process.env.GOOGLE_CLIENT_SECRET) throw err('Google login ekhono configure hoy nai (secret missing)।', 503);
      let redirectUri;
      try { redirectUri = new URL(String(b.redirectUri || '')); } catch { throw err('Redirect URI ভুল।', 400); }
      const allowedOrigins = ['https://printkori.online', 'http://localhost:5173', 'http://127.0.0.1:5173'];
      if (!allowedOrigins.includes(redirectUri.origin) || redirectUri.pathname !== '/auth/google/callback') {
        throw err('Redirect URI allowed নয়।', 400);
      }
      let tokenResp;
      try {
        const r = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code: String(b.code),
            client_id: process.env.GOOGLE_CLIENT_ID,
            client_secret: process.env.GOOGLE_CLIENT_SECRET,
            redirect_uri: redirectUri.toString(),
            grant_type: 'authorization_code',
          }),
        });
        tokenResp = await r.json();
        if (!r.ok || !tokenResp.id_token) throw new Error('exchange failed');
      } catch {
        throw err('Google code exchange ব্যর্থ হয়েছে — আবার চেষ্টা করুন।', 401);
      }
      credential = tokenResp.id_token;
    }
    if (!credential) throw err('Google credential পাওয়া যায়নি।');
    let info;
    try {
      const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
      info = await r.json();
      if (!r.ok) throw new Error('invalid token');
    } catch {
      throw err('Google token verify করা যায়নি — আবার চেষ্টা করুন।', 401);
    }
    if (info.aud !== process.env.GOOGLE_CLIENT_ID) throw err('Google token এই অ্যাপের জন্য নয়।', 401);
    const email = String(info.email || '').trim().toLowerCase();
    if (!email || !(info.email_verified === true || info.email_verified === 'true')) {
      throw err('Google email verify হয়নি।', 401);
    }
    const loginExistingGoogleUser = async () => {
      const uRow = await queryOne(`SELECT * FROM users WHERE email = $1`, [email]);
      const u = uRow ? userFromRow(uRow) : null;
      const sRow = u ? await queryOne(`SELECT * FROM shops WHERE owner_id = $1`, [u.id]) : null;
      if (!u || !sRow) throw err('এই email দিয়ে অ্যাকাউন্ট পাওয়া যায়নি।', 401);
      const s = shopFromRow(sRow);
      const t = await makeToken(u.id, s.id);
      return sendJson(res, 200, { ok: true, token: t, user: { email }, shop: s });
    };
    if (await queryOne(`SELECT 1 AS x FROM users WHERE email = $1`, [email])) return loginExistingGoogleUser();
    const shopName = String(b.shopName || '').trim();
    if (!shopName) {
      return sendJson(res, 409, { ok: false, code: 'needs_shop', email, name: info.name || '', pendingCredential: credential, message: 'নতুন অ্যাকাউন্টের জন্য দোকানের নাম দিন।' });
    }
    const referredRow = b.referralCode
      ? await queryOne(`SELECT id FROM shops WHERE referral_code = $1`, [String(b.referralCode).toUpperCase()])
      : null;
    const userId = id('u_');
    const shopId = id('s_');
    const slug = await uniqueSlug(slugify(b.slug || shopName));
    const referralCode = await genRefCode();
    let created;
    try {
      created = await withTransaction(async (client) => {
        // Google-only account: store a random, unknown password hash (cannot password-login).
        const u = (await client.query(
          `INSERT INTO users (id, email, password_hash) VALUES ($1, $2, $3) RETURNING *`,
          [userId, email, hashPassword(crypto.randomBytes(32).toString('hex'))],
        )).rows[0];
        const s = (await client.query(
          `INSERT INTO shops (id, owner_id, name, slug, address, phone, bkash_number, payment_mode,
             bkash_auto_print, auto_print, referral_code, referred_by, pricing, trial_ends_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14) RETURNING *`,
          [
            shopId, userId, shopName, slug,
            String(b.address || ''), String(b.phone || ''),
            String(b.bkashNumber || ''), paymentModeStorage(sanitizePaymentModes(b.paymentModes ?? b.paymentMode)),
            b.bkashAutoPrint !== false, b.autoPrint !== false,
            referralCode, referredRow?.id || null,
            JSON.stringify({ ...DEFAULT_PRICING }),
            new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString(),
          ],
        )).rows[0];
        return { u, s };
      });
    } catch (e) {
      if (e.code === '23505') return loginExistingGoogleUser();
      throw e;
    }
    const token = await makeToken(userId, shopId);
    return sendJson(res, 201, { ok: true, token, user: { email }, shop: shopFromRow(created.s) });
  }

  // ----- Public shop / customer -----
  const shopMatch = p.match(/^\/api\/public\/shops\/([^/]+)$/);
  if (shopMatch && method === 'GET') {
    const shopRow = await queryOne(`SELECT * FROM shops WHERE slug = $1`, [shopMatch[1]]);
    if (!shopRow) throw err('দোকানটি পাওয়া যায়নি।', 404);
    const shop = shopFromRow(shopRow);
    return sendJson(res, 200, {
      ok: true,
      shop: {
        slug: shop.slug, name: shop.name, address: shop.address, phone: shop.phone,
        pricing: shop.pricing, paymentMode: shop.paymentMode, paymentModes: paymentModesOf(shop),
        bkashNumber: paymentModesOf(shop).includes('bkash_number') ? shop.bkashNumber : '',
        bkashAutoPrint: shop.bkashAutoPrint,
      },
    });
  }
  // Connected printers of a shop — the customer picks one before ordering.
  const printersMatch = p.match(/^\/api\/public\/shops\/([^/]+)\/printers$/);
  if (printersMatch && method === 'GET') {
    const shopRow = await queryOne(`SELECT id FROM shops WHERE slug = $1`, [printersMatch[1]]);
    if (!shopRow) throw err('দোকানটি পাওয়া যায়নি।', 404);
    const rows = await query(
      `SELECT p.*, d.name AS device_name, d.last_seen_at AS device_last_seen_at
       FROM printers p JOIN devices d ON d.id = p.device_id
       WHERE p.shop_id = $1 AND p.enabled = TRUE
       ORDER BY d.name ASC, p.created_at ASC`,
      [shopRow.id],
    );
    const printers = rows.map((r) => ({
      id: r.id, name: r.name, isColor: r.is_color, offline: Boolean(r.offline),
      driver: r.driver || '', deviceId: r.device_id, deviceName: r.device_name,
      online: r.device_last_seen_at ? (Date.now() - new Date(r.device_last_seen_at).getTime() < 120000) : false,
    }));
    return sendJson(res, 200, { ok: true, printers });
  }
  const orderMatch = p.match(/^\/api\/public\/shops\/([^/]+)\/orders$/);
  if (orderMatch && method === 'POST') {
    const shopRow = await queryOne(`SELECT * FROM shops WHERE slug = $1`, [orderMatch[1]]);
    if (!shopRow) throw err('দোকানটি পাওয়া যায়নি।', 404);
    const shop = shopFromRow(shopRow);
    const b = await readBody(req);
    const base64 = String(b.fileBase64 || '').replace(/^data:.*;base64,/, '').replace(/\s+/g, '');
    if (!base64) throw err('PDF file দিন।');
    const buffer = Buffer.from(base64, 'base64');
    if (!buffer.length) throw err('File খালি।');
    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') throw err('শুধু PDF file আপলোড করা যাবে।');
    if (buffer.length > 30 * 1024 * 1024) throw err('File 30 MB এর বড়।', 413);
    const orderType = ['image', 'certificate'].includes(b.orderType) ? b.orderType : 'pdf';
    const pages = await countPdfPages(buffer);
    const rangeCount = orderType === 'pdf' ? parseRangeCount(b.pageRange, pages) : 1;
    const copies = Math.min(999, Math.max(1, parseInt(b.copies, 10) || 1));
    const colorMode = b.colorMode === 'color' ? 'color' : 'bw';
    const paperSize = orderType === 'image'
      ? (PHOTO_PAPERS.includes(b.paperSize) ? b.paperSize : '4R')
      : (b.paperSize === 'A3' ? 'A3' : 'A4');
    const duplex = orderType === 'pdf' ? Boolean(b.duplex) : false;
    const certificate = orderType === 'certificate' && b.certificate && typeof b.certificate === 'object'
      ? Object.fromEntries(['theme', 'organization', 'title', 'subtitle', 'recipient', 'description', 'date', 'signatory', 'signatoryTitle', 'certificateNo', 'orientation']
          .map((k) => [k, String(b.certificate[k] || '').slice(0, 400)]))
      : null;
    const sheetPaper = orderType === 'image' && ['PASSPORT', 'STAMP'].includes(paperSize)
      ? (b.sheetPaper === 'A4' ? 'A4' : '4R')
      : null;
    const pricingCalc = calcAmount(shop, { colorMode, paperSize, copies, duplex, rangeCount, orderType, sheetPaper });
    const paymentMethod = b.paymentMethod === 'bkash' ? 'bkash' : 'cash';
    // Customer-selected printer (must belong to this shop and be enabled).
    let preferredPrinter = null;
    const requestedPrinterId = String(b.printerId || '').trim();
    if (requestedPrinterId) {
      const prow = await queryOne(
        `SELECT * FROM printers WHERE id = $1 AND shop_id = $2 AND enabled = TRUE`,
        [requestedPrinterId, shop.id],
      );
      if (!prow) throw err('Printer টি বাছা যায়নি — আবার printer select করুন।', 400);
      preferredPrinter = printerFromRow(prow);
      if (preferredPrinter.offline) throw err('Printer টি এখন offline — অন্য printer বাছুন।', 400);
    }

    let status = 'CASH_PENDING'; let paymentStatus = 'pending'; let released = false;
    const shopModes = paymentModesOf(shop);
    const bkashMode = b.bkashMode === 'bkash_pg' || b.bkashMode === 'bkash_number' ? b.bkashMode : '';
    let isBkashPg = false;
    if (paymentMethod === 'bkash') {
      // Customer-chosen bKash channel when the shop enables several modes;
      // fall back to the shop's (legacy) single-mode behaviour when unspecified.
      let effective = bkashMode;
      if (!effective && shopModes.includes('bkash_number')) effective = 'bkash_number';
      else if (!effective && shopModes.includes('bkash_pg')) effective = 'bkash_pg';
      if (effective === 'bkash_pg') {
        if (!shopModes.includes('bkash_pg')) throw err('এই দোকানে বিকাশ মার্চেন্ট payment চালু নেই।', 400);
        status = 'PAYMENT_PENDING'; isBkashPg = true;
      } else if (effective === 'bkash_number') {
        if (!shopModes.includes('bkash_number')) throw err('এই দোকানে বিকাশ নম্বর payment চালু নেই।', 400);
        if (shop.bkashAutoPrint) { status = 'QUEUED'; paymentStatus = 'paid_number_unverified'; released = shop.autoPrint !== false; }
        else { status = 'PAYMENT_CLAIMED'; paymentStatus = 'claimed'; }
      } else {
        throw err('এই দোকানে বিকাশ payment চালু নেই।', 400);
      }
    } else if (!shopModes.includes('cash')) {
      throw err('এই দোকানে cash payment চালু নেই।', 400);
    }
    const orderId = id('o_');
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const filePath = path.join(UPLOAD_DIR, `${orderId}.pdf`);
    await fs.writeFile(filePath, buffer);
    let order;
    try {
      const row = await queryOne(
        `INSERT INTO orders (id, token, download_token, shop_id, customer_name, mobile, file_name, file_path,
           file_size, order_type, certificate, sheet_paper, pages, range_count, page_range, color_mode,
           paper_size, copies, duplex, rate, printed_sides, discount, total, payment_method,
           payment_status, status, released, tranx_id, sender_number, preferred_printer_id, preferred_printer_name)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31)
         RETURNING *`,
        [
          orderId, await orderToken(), crypto.randomBytes(16).toString('hex'), shop.id,
          String(b.customerName || '').trim(), String(b.mobile || '').trim(),
          String(b.fileName || 'document.pdf'), filePath, buffer.length,
          orderType, certificate ? JSON.stringify(certificate) : null, sheetPaper,
          pages, rangeCount, orderType === 'pdf' ? String(b.pageRange || '') : '', colorMode,
          paperSize, copies, duplex, pricingCalc.rate, pricingCalc.printedSides,
          pricingCalc.discount, pricingCalc.total, paymentMethod, paymentStatus, status, released,
          String(b.tranxId || ''), String(b.senderNumber || ''),
          preferredPrinter?.id || null, preferredPrinter?.name || null,
        ],
      );
      order = orderFromRow(row);
    } catch (e) {
      await fs.unlink(filePath).catch(() => {});
      throw e;
    }
    return sendJson(res, 201, {
      ok: true, order: await publicOrder(order),
      payment: paymentMethod === 'bkash' && isBkashPg
        ? { mode: 'bkash_pg', demo: !process.env.BKASH_BASE_URL, message: 'বিকাশ পেমেন্ট সম্পন্ন করে callback পাঠান।' }
        : null,
    });
  }
  const trackMatch = p.match(/^\/api\/public\/orders\/([^/]+)$/);
  if (trackMatch && method === 'GET') {
    const orderRow = await queryOne(`SELECT * FROM orders WHERE token = $1`, [trackMatch[1]]);
    if (!orderRow) throw err('Order পাওয়া যায়নি।', 404);
    const order = orderFromRow(orderRow);
    const shopRow = await queryOne(`SELECT name FROM shops WHERE id = $1`, [order.shopId]);
    return sendJson(res, 200, { ok: true, order: await publicOrder(order), shopName: shopRow?.name || '' });
  }
  const bkashCb = p.match(/^\/api\/public\/orders\/([^/]+)\/bkash-callback$/);
  if (bkashCb && method === 'POST') {
    const orderRow = await queryOne(`SELECT * FROM orders WHERE token = $1`, [bkashCb[1]]);
    if (!orderRow) throw err('Order পাওয়া যায়নি।', 404);
    const order = orderFromRow(orderRow);
    const b = await readBody(req);
    if (b.success === false || b.status === 'failure') throw err('বিকাশ পেমেন্ট সফল হয়নি।', 402);
    const cbShopRow = await queryOne(`SELECT auto_print FROM shops WHERE id = $1`, [order.shopId]);
    const updated = await queryOne(
      `UPDATE orders SET tranx_id = $1, payment_status = $2, status = 'QUEUED', released = $3,
         updated_at = clock_timestamp() WHERE id = $4 RETURNING *`,
      [
        String(b.tranxId || order.tranxId || 'BKASH-DEMO'),
        process.env.BKASH_BASE_URL ? 'paid' : 'paid_demo',
        cbShopRow?.auto_print !== false,
        order.id,
      ],
    );
    return sendJson(res, 200, { ok: true, order: await publicOrder(orderFromRow(updated)) });
  }

  // Public file download via QR (customer scans with phone camera).
  const downloadMatch = p.match(/^\/api\/download\/([^/]+)\/([^/]+)$/) || p.match(/^\/download\/([^/]+)\/([^/]+)$/);
  if (downloadMatch && method === 'GET') {
    const orderRow = await queryOne(
      `SELECT * FROM orders WHERE token = $1 AND download_token = $2`,
      [downloadMatch[1], downloadMatch[2]],
    );
    if (!orderRow) throw err('File পাওয়া যায়নি। QR টি ঠিকমতো স্ক্যান হয়েছে কিনা দেখুন।', 404);
    const order = orderFromRow(orderRow);
    if (order.fileDeletedAt || !order.filePath) {
      return sendJson(res, 410, { ok: false, error: 'এই file টি প্রিন্টের পর মুছে ফেলা হয়েছে (privacy)।' });
    }
    const data = await fs.readFile(order.filePath);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${order.fileName.replace(/"/g, '')}"`);
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.end(data);
  }

  // ----- Agent (device) -----
  if ((method === 'GET' || method === 'HEAD') && p === '/api/agent/download') {
    const candidates = [
      process.env.AGENT_EXE_PATH || '',
      path.join(ROOT, 'agent-download', 'PrintKori-Agent.exe'),
      path.join(ROOT, 'agent-desktop', 'dist', 'PrintKori-Agent.exe'),
    ].filter(Boolean);
    let exePath = candidates.find((c) => fsSync.existsSync(c)) || '';
    if (!exePath) {
      const distDir = path.join(ROOT, 'agent-desktop', 'dist');
      try {
        const found = (await fs.readdir(distDir)).find((f) => f.toLowerCase().endsWith('.exe'));
        if (found) exePath = path.join(distDir, found);
      } catch { /* no build yet */ }
    }
    if (!exePath) {
      return sendJson(res, 404, {
        ok: false,
        error: 'Agent app (exe) এখনো build হয়নি। Server এ agent-desktop ফোল্ডারে `npm install && npm run build:win` চালিয়ে exe তৈরি করুন, অথবা তৈরি exe টি agent-download/ ফোল্ডারে রাখুন।',
      });
    }
    const stat = await fs.stat(exePath);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="PrintKori-Agent.exe"');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (method === 'HEAD') return res.end();
    return fsSync.createReadStream(exePath).pipe(res);
  }
  if (method === 'POST' && p === '/api/agent/pair') {
    const b = await readBody(req);
    const code = String(b.code || '').trim();
    const created = await withTransaction(async (client) => {
      const pairing = (await client.query(
        `SELECT * FROM pairing_codes WHERE code = $1 AND expires_at > clock_timestamp() FOR UPDATE`,
        [code],
      )).rows[0];
      if (!pairing) throw err('Pairing code ভুল বা মেয়াদ শেষ। Dashboard theke notun code নিন (15 min).', 401);
      await client.query(`DELETE FROM pairing_codes WHERE code = $1`, [code]);
      const token = crypto.randomBytes(32).toString('hex');
      const deviceId = id('d_');
      const dev = (await client.query(
        `INSERT INTO devices (id, shop_id, name, token_hash, last_seen_at) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [deviceId, pairing.shop_id, String(b.deviceName || 'Shop computer'), sha256(token), now()],
      )).rows[0];
      for (const pr of Array.isArray(b.printers) ? b.printers : []) {
        await client.query(
          `INSERT INTO printers (id, shop_id, device_id, name, driver, is_color, enabled, offline, status_label)
           VALUES ($1,$2,$3,$4,$5,$6,FALSE,$7,$8)`,
          [
            id('p_'), pairing.shop_id, deviceId, String(pr.name),
            String(pr.driver || ''), Boolean(pr.isColor ?? /color/i.test(String(pr.name))),
            Boolean(pr.offline), String(pr.statusLabel || ''),
          ],
        );
      }
      return { token, dev };
    });
    return sendJson(res, 200, { ok: true, deviceToken: created.token, device: { id: created.dev.id, name: created.dev.name } });
  }
  async function agentAuth(req) {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : (req.headers['x-device-token'] || '');
    if (!token) return null;
    const row = await queryOne(`SELECT * FROM devices WHERE token_hash = $1`, [sha256(String(token))]);
    return row ? deviceFromRow(row) : null;
  }
  if (p.startsWith('/api/agent/') && method !== 'POST') { /* GET handled below */ }
  if (method === 'GET' && p === '/api/agent/devices') {
    const device = await agentAuth(req);
    if (!device) throw err('Agent token ভুল।', 401);
    await query(`UPDATE devices SET last_seen_at = clock_timestamp() WHERE id = $1`, [device.id]);
    const devRows = await query(`SELECT * FROM devices WHERE shop_id = $1 ORDER BY created_at ASC`, [device.shopId]);
    const printerRows = await query(`SELECT * FROM printers WHERE shop_id = $1 ORDER BY created_at ASC`, [device.shopId]);
    const printersByDevice = new Map();
    for (const r of printerRows.map(printerFromRow)) {
      if (!printersByDevice.has(r.deviceId)) printersByDevice.set(r.deviceId, []);
      printersByDevice.get(r.deviceId).push(r);
    }
    const devices = devRows.map((r) => {
      const d = deviceFromRow(r);
      return {
        id: d.id, name: d.name, lastSeenAt: d.id === device.id ? now() : d.lastSeenAt,
        online: Date.now() - new Date(d.id === device.id ? now() : d.lastSeenAt).getTime() < 120000,
        isSelf: d.id === device.id,
        printers: (printersByDevice.get(d.id) || []).map((pr) => ({
          id: pr.id, name: pr.name, enabled: pr.enabled, offline: Boolean(pr.offline), isColor: Boolean(pr.isColor),
        })),
      };
    });
    return sendJson(res, 200, {
      ok: true, devices,
      totalDevices: devices.length,
      onlineDevices: devices.filter((d) => d.online).length,
      enabledPrinters: devices.reduce((s, d) => s + d.printers.filter((pr) => pr.enabled).length, 0),
    });
  }
  if (method === 'POST' && p === '/api/agent/heartbeat') {
    const device = await agentAuth(req);
    if (!device) throw err('Agent token ভুল।', 401);
    const b = await readBody(req);
    await query(`UPDATE devices SET last_seen_at = clock_timestamp() WHERE id = $1`, [device.id]);
    for (const pr of Array.isArray(b.printers) ? b.printers : []) {
      const existingRow = await queryOne(
        `SELECT * FROM printers WHERE device_id = $1 AND name = $2`,
        [device.id, String(pr.name)],
      );
      const existing = existingRow ? printerFromRow(existingRow) : null;
      const driver = String(pr.driver || existing?.driver || '');
      const offline = Boolean(pr.offline);
      const statusLabel = String(pr.statusLabel || '');
      const paperSizes = pr.paperSizes ?? existing?.paperSizes ?? null;
      if (!existing) {
        await query(
          `INSERT INTO printers (id, shop_id, device_id, name, driver, is_color, enabled, offline, status_label, paper_sizes)
           VALUES ($1,$2,$3,$4,$5,$6,FALSE,$7,$8,$9::jsonb)`,
          [id('p_'), device.shopId, device.id, String(pr.name), driver, Boolean(pr.isColor), offline, statusLabel, paperSizes ? JSON.stringify(paperSizes) : null],
        );
      } else {
        await query(
          `UPDATE printers SET driver = $1, offline = $2, status_label = $3, paper_sizes = $4::jsonb WHERE id = $5`,
          [driver, offline, statusLabel, paperSizes ? JSON.stringify(paperSizes) : null, existing.id],
        );
      }
    }
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'GET' && p === '/api/agent/jobs/next') {
    const device = await agentAuth(req);
    if (!device) throw err('Agent token ভুল।', 401);
    await query(`UPDATE devices SET last_seen_at = clock_timestamp() WHERE id = $1`, [device.id]);
    const job = await withTransaction(async (client) => {
      const tq = async (t, params) => (await client.query(t, params)).rows;
      const candidates = await tq(
        `SELECT * FROM orders WHERE shop_id = $1 AND status = 'QUEUED' AND released = TRUE
           AND file_deleted_at IS NULL ORDER BY created_at ASC FOR UPDATE SKIP LOCKED`,
        [device.shopId],
      );
      for (const row of candidates) {
        const order = orderFromRow(row);
        let printer = null;
        if (order.preferredPrinterId) {
          // Customer picked a specific printer: only the device that printer is
          // attached to may claim this order, and only on that printer.
          const prefRows = await tq(`SELECT * FROM printers WHERE id = $1`, [order.preferredPrinterId]);
          const pref = prefRows[0] ? printerFromRow(prefRows[0]) : null;
          if (!pref || pref.deviceId !== device.id || !pref.enabled) continue;
          printer = pref;
        } else {
          printer = await suitablePrinter(tq, device.id, order);
          if (!printer) continue;
        }
        if (await printerBusy(tq, device.id, printer.name)) continue;
        const upd = (await client.query(
          `UPDATE orders SET status = 'PRINTING', device_id = $1, printer_name = $2, updated_at = clock_timestamp()
           WHERE id = $3 RETURNING *`,
          [device.id, printer.name, order.id],
        )).rows[0];
        return orderFromRow(upd);
      }
      return null;
    });
    if (job) {
      return sendJson(res, 200, { ok: true, job: { ...(await publicOrder(job)), downloadUrl: `/api/agent/jobs/${job.id}/file` } });
    }
    return sendJson(res, 200, { ok: true, job: null });
  }
  const jobFile = p.match(/^\/api\/agent\/jobs\/([^/]+)\/file$/);
  if (jobFile && method === 'GET') {
    const device = await agentAuth(req);
    if (!device) throw err('Agent token ভুল।', 401);
    const orderRow = await queryOne(
      `SELECT * FROM orders WHERE id = $1 AND shop_id = $2`,
      [jobFile[1], device.shopId],
    );
    if (!orderRow) throw err('File পাওয়া যায়নি।', 404);
    const order = orderFromRow(orderRow);
    if (order.fileDeletedAt) throw err('File পাওয়া যায়নি।', 404);
    const data = await fs.readFile(order.filePath);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${order.fileName.replace(/"/g, '')}"`);
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.end(data);
  }
  const jobAck = p.match(/^\/api\/agent\/jobs\/([^/]+)\/ack$/);
  if (jobAck && method === 'POST') {
    const device = await agentAuth(req);
    if (!device) throw err('Agent token ভুল।', 401);
    const b = await readBody(req);
    const orderRow = await queryOne(
      `SELECT * FROM orders WHERE id = $1 AND shop_id = $2`,
      [jobAck[1], device.shopId],
    );
    if (!orderRow) throw err('Job পাওয়া যায়নি।', 404);
    const order = orderFromRow(orderRow);
    let updated;
    if (b.status === 'printed') {
      if (order.filePath) await fs.unlink(order.filePath).catch(() => {});
      updated = await queryOne(
        `UPDATE orders SET status = 'PRINTED', file_deleted_at = clock_timestamp(), updated_at = clock_timestamp()
         WHERE id = $1 RETURNING *`,
        [order.id],
      );
    } else {
      const failed = b.retry === false;
      if (failed && order.filePath) await fs.unlink(order.filePath).catch(() => {});
      updated = await queryOne(
        `UPDATE orders SET status = $1, last_error = $2, device_id = NULL, printer_name = '',
           file_deleted_at = CASE WHEN $3 THEN clock_timestamp() ELSE file_deleted_at END,
           updated_at = clock_timestamp() WHERE id = $4 RETURNING *`,
        [failed ? 'FAILED' : 'QUEUED', String(b.error || 'Print failed'), failed, order.id],
      );
    }
    return sendJson(res, 200, { ok: true, order: await publicOrder(orderFromRow(updated)) });
  }

  // ----- Owner dashboard -----
  if (p.startsWith('/api/owner/')) {
    const a = await authOwner(req);
    if (!a) throw err('Login প্রয়োজন।', 401);
    const { shop } = a;
    if (method === 'GET' && p === '/api/owner/orders') {
      const rows = await query(
        `SELECT * FROM orders WHERE shop_id = $1 ORDER BY created_at DESC LIMIT 200`,
        [shop.id],
      );
      const queueMap = await queueIdsForShop(shop.id);
      const list = [];
      for (const r of rows) list.push(await publicOrder(orderFromRow(r), queueMap));
      return sendJson(res, 200, { ok: true, orders: list });
    }
    if (method === 'POST' && p === '/api/owner/orders/release') {
      const b = await readBody(req);
      const ids = Array.isArray(b.ids) ? b.ids : [];
      const releasedRows = [];
      for (const oid of ids) {
        const row = await queryOne(`SELECT * FROM orders WHERE id = $1 AND shop_id = $2`, [oid, shop.id]);
        if (!row) continue;
        const order = orderFromRow(row);
        if (['CASH_PENDING', 'PAYMENT_CLAIMED', 'PAYMENT_PENDING'].includes(order.status) || order.status === 'QUEUED') {
          const paymentStatus = order.paymentStatus === 'claimed' ? 'paid_number'
            : order.status === 'PAYMENT_PENDING' ? 'paid_manual_release' : order.paymentStatus;
          const upd = await queryOne(
            `UPDATE orders SET payment_status = $1, status = 'QUEUED', released = TRUE, updated_at = clock_timestamp()
             WHERE id = $2 RETURNING *`,
            [paymentStatus, order.id],
          );
          releasedRows.push(orderFromRow(upd));
        }
      }
      const queueMap = await queueIdsForShop(shop.id);
      const releasedOrders = [];
      for (const o of releasedRows) releasedOrders.push(await publicOrder(o, queueMap));
      return sendJson(res, 200, { ok: true, released: releasedOrders });
    }
    if (method === 'GET' && p === '/api/owner/subscription') {
      const rows = await query(
        `SELECT * FROM subscription_claims WHERE shop_id = $1 ORDER BY created_at DESC`,
        [shop.id],
      );
      return sendJson(res, 200, { ok: true, claims: rows.map(claimFromRow), trialEndsAt: shop.trialEndsAt, monthlyFee: 300 });
    }
    if (method === 'POST' && p === '/api/owner/subscription/claim') {
      const b = await readBody(req);
      const months = Math.min(24, Math.max(1, parseInt(b.months, 10) || 1));
      const discount = months >= 12 ? 0.15 : months >= 6 ? 0.10 : months >= 3 ? 0.05 : 0;
      const amount = Math.round(months * 300 * (1 - discount));
      const tranxId = String(b.tranxId || '').trim();
      if (!tranxId) throw err('TranxID দিন।');
      const row = await queryOne(
        `INSERT INTO subscription_claims (id, shop_id, months, amount, tranx_id, sender_number, status)
         VALUES ($1,$2,$3,$4,$5,$6,'PENDING') RETURNING *`,
        [id('sub_'), shop.id, months, amount, tranxId, String(b.senderNumber || '').trim()],
      );
      return sendJson(res, 201, { ok: true, claim: claimFromRow(row) });
    }
    if (method === 'GET' && p === '/api/owner/referral') {
      const code = await ensureRefCode(shop);
      const rows = await query(
        `SELECT id, name, created_at FROM shops WHERE referred_by = $1 ORDER BY created_at ASC`,
        [shop.id],
      );
      const referred = rows.map((r) => ({ id: r.id, name: r.name, createdAt: r.created_at?.toISOString?.() || r.created_at }));
      return sendJson(res, 200, { ok: true, code, referred, bonus: referred.length * 300 });
    }
    const approve = p.match(/^\/api\/owner\/orders\/([^/]+)\/(approve|reject|cancel)$/);
    if (approve && method === 'POST') {
      const orderRow = await queryOne(
        `SELECT * FROM orders WHERE id = $1 AND shop_id = $2`,
        [approve[1], shop.id],
      );
      if (!orderRow) throw err('Order পাওয়া যায়নি।', 404);
      const order = orderFromRow(orderRow);
      let updated;
      if (approve[2] === 'approve') {
        updated = await queryOne(
          `UPDATE orders SET payment_status = $1, status = 'QUEUED', released = $2, updated_at = clock_timestamp()
           WHERE id = $3 RETURNING *`,
          [order.paymentStatus === 'claimed' ? 'paid_number' : order.paymentStatus, shop.autoPrint !== false, order.id],
        );
      } else {
        if (order.filePath) await fs.unlink(order.filePath).catch(() => {});
        updated = await queryOne(
          `UPDATE orders SET status = $1,
             file_deleted_at = CASE WHEN $2 THEN clock_timestamp() ELSE file_deleted_at END,
             updated_at = clock_timestamp() WHERE id = $3 RETURNING *`,
          [approve[2] === 'reject' ? 'REJECTED' : 'CANCELLED', Boolean(order.filePath), order.id],
        );
      }
      return sendJson(res, 200, { ok: true, order: await publicOrder(orderFromRow(updated)) });
    }
    if (method === 'PATCH' && p === '/api/owner/shop') {
      const b = await readBody(req);
      const fields = {
        name: shop.name, address: shop.address, phone: shop.phone,
        bkashNumber: shop.bkashNumber, paymentMode: shop.paymentMode,
        bkashAutoPrint: shop.bkashAutoPrint, autoPrint: shop.autoPrint, pricing: shop.pricing,
      };
      if (b.name) fields.name = String(b.name);
      if (b.address !== undefined) fields.address = String(b.address);
      if (b.phone !== undefined) fields.phone = String(b.phone);
      if (b.bkashNumber !== undefined) fields.bkashNumber = String(b.bkashNumber);
      if (b.paymentModes !== undefined) fields.paymentMode = paymentModeStorage(sanitizePaymentModes(b.paymentModes));
      else if (b.paymentMode !== undefined) fields.paymentMode = paymentModeStorage(sanitizePaymentModes(b.paymentMode));
      if (b.bkashAutoPrint !== undefined) fields.bkashAutoPrint = Boolean(b.bkashAutoPrint);
      if (b.autoPrint !== undefined) fields.autoPrint = Boolean(b.autoPrint);
      if (b.pricing) fields.pricing = { ...shop.pricing, ...Object.fromEntries(Object.entries(b.pricing).map(([k, v]) => [k, Number(v) || 0])) };
      const updated = await queryOne(
        `UPDATE shops SET name = $1, address = $2, phone = $3, bkash_number = $4, payment_mode = $5,
           bkash_auto_print = $6, auto_print = $7, pricing = $8::jsonb, updated_at = clock_timestamp()
         WHERE id = $9 RETURNING *`,
        [fields.name, fields.address, fields.phone, fields.bkashNumber, fields.paymentMode,
          fields.bkashAutoPrint, fields.autoPrint, JSON.stringify(fields.pricing), shop.id],
      );
      return sendJson(res, 200, { ok: true, shop: shopFromRow(updated) });
    }
    if (method === 'GET' && p === '/api/owner/devices') {
      const devRows = await query(
        `SELECT id, name, last_seen_at, created_at FROM devices WHERE shop_id = $1 ORDER BY created_at ASC`,
        [shop.id],
      );
      const devices = devRows.map((r) => ({
        id: r.id, name: r.name,
        lastSeenAt: r.last_seen_at?.toISOString?.() || r.last_seen_at,
        createdAt: r.created_at?.toISOString?.() || r.created_at,
      }));
      const printerRows = await query(`SELECT * FROM printers WHERE shop_id = $1 ORDER BY created_at ASC`, [shop.id]);
      const printers = printerRows.map(printerFromRow);
      return sendJson(res, 200, { ok: true, devices, printers });
    }
    if (method === 'POST' && p === '/api/owner/devices/pairing-code') {
      let code;
      do { code = String(Math.floor(100000 + Math.random() * 900000)); }
      while (await queryOne(`SELECT 1 AS x FROM pairing_codes WHERE code = $1`, [code]));
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      await query(`DELETE FROM pairing_codes WHERE shop_id = $1`, [shop.id]);
      await query(`INSERT INTO pairing_codes (code, shop_id, expires_at) VALUES ($1,$2,$3)`, [code, shop.id, expiresAt]);
      return sendJson(res, 201, { ok: true, code, expiresAt });
    }
    const printerPatch = p.match(/^\/api\/owner\/printers\/([^/]+)$/);
    if (printerPatch && method === 'PATCH') {
      const printerRow = await queryOne(
        `SELECT * FROM printers WHERE id = $1 AND shop_id = $2`,
        [printerPatch[1], shop.id],
      );
      if (!printerRow) throw err('Printer পাওয়া যায়নি।', 404);
      const printer = printerFromRow(printerRow);
      const b = await readBody(req);
      const enabled = b.enabled !== undefined ? Boolean(b.enabled) : printer.enabled;
      const isColor = b.isColor !== undefined ? Boolean(b.isColor) : printer.isColor;
      const updated = await queryOne(
        `UPDATE printers SET enabled = $1, is_color = $2 WHERE id = $3 RETURNING *`,
        [enabled, isColor, printer.id],
      );
      return sendJson(res, 200, { ok: true, printer: printerFromRow(updated) });
    }
    throw err('Unknown owner endpoint.', 404);
  }

  throw err('Unknown API endpoint.', 404);
}

// ---------- Static frontend (production build) ----------
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json', '.map': 'application/json', '.wasm': 'application/wasm', '.woff': 'font/woff', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.txt': 'text/plain', '.xml': 'application/xml', '.tflite': 'application/octet-stream' };
async function serveStatic(req, res, url) {
  if (!fsSync.existsSync(DIST_DIR)) {
    return sendJson(res, 200, { ok: true, message: 'PrintKori backend running. Frontend dev server: npm run dev (5173).' });
  }
  const clean = url.pathname === '/' ? '/index.html' : url.pathname;
  const file = path.join(DIST_DIR, clean);
  if (file.startsWith(DIST_DIR) && fsSync.existsSync(file) && fsSync.statSync(file).isFile()) {
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream');
    res.setHeader('Cache-Control', clean.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
    return res.end(await fs.readFile(file));
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html');
  res.setHeader('Cache-Control', 'no-cache');
  return res.end(await fs.readFile(path.join(DIST_DIR, 'index.html')));
}

await initDb();
await fs.mkdir(UPLOAD_DIR, { recursive: true });
cleanupOldFiles().catch(() => {});
setInterval(() => { cleanupOldFiles().catch(() => {}); }, 3600 * 1000);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  try {
    // Canonical host: www -> apex (printkori.online), keeping path + query.
    const host = String(req.headers.host || '').toLowerCase();
    if ((req.method === 'GET' || req.method === 'HEAD') && host === 'www.printkori.online') {
      res.writeHead(301, { Location: `https://printkori.online${url.pathname}${url.search}` });
      return res.end();
    }
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/download/')) await handleApi(req, res, url);
    else if (req.method === 'GET') await serveStatic(req, res, url);
    else sendJson(res, 404, { ok: false, error: 'Not found' });
  } catch (e) {
    if (!res.headersSent) fail(res, e);
    else res.end();
  }
});
server.listen(PORT, '0.0.0.0', async () => {
  const counts = await queryOne(
    `SELECT (SELECT count(*) FROM shops) AS shops, (SELECT count(*) FROM orders) AS orders`,
  ).catch(() => null);
  console.log(`PrintKori backend: http://localhost:${PORT}  (shops: ${counts?.shops ?? 0}, orders: ${counts?.orders ?? 0})`);
});
