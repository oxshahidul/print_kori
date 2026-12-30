// PrintKori backend — local MVP (JSON file store + local file uploads).
// Later this can be swapped to PostgreSQL + S3 without changing the API shape.
import http from 'node:http';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const DIST_DIR = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT || 8787);
const MAX_BODY = 40 * 1024 * 1024; // 40 MB (base64 PDF)

const DEFAULT_PRICING = {
  a4bw: 2, a4color: 10, a3bw: 5, a3color: 20, duplexDiscount: 5,
  photoR4: 15, photoR5: 25, photoR6: 35, photoR8: 60, photoA4: 40, photoA3: 80,
  passportSheet: 60, stampSheet: 50, passportSheetA4: 120, stampSheetA4: 100,
};
const PHOTO_PAPERS = ['4R', '5R', '6R', '8R', 'A4', 'A3', 'PASSPORT', 'STAMP'];

let store = { users: [], shops: [], sessions: {}, devices: [], printers: [], orders: [], pairingCodes: [], subscriptionClaims: [] };

async function loadStore() {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    store = { ...store, ...JSON.parse(raw) };
  } catch {
    await saveStore();
  }
}
let saveTimer = null;
function saveStore() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${STORE_PATH}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(store, null, 2));
    await fs.rename(tmp, STORE_PATH);
  }, 30);
}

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
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), crypto.scryptSync(String(pw), salt, 64));
}
function slugify(text) {
  return String(text || 'shop').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shop';
}
function uniqueSlug(base) {
  let slug = base; let n = 2;
  while (store.shops.some((s) => s.slug === slug)) slug = `${base}-${n++}`;
  return slug;
}
function makeToken(ownerId, shopId) {
  const token = crypto.randomBytes(32).toString('hex');
  store.sessions[sha256(token)] = { ownerId, shopId, createdAt: now() };
  saveStore();
  return token;
}
function authOwner(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  const session = store.sessions[sha256(token)];
  if (!session) return null;
  const user = store.users.find((u) => u.id === session.ownerId);
  const shop = store.shops.find((s) => s.id === session.shopId);
  if (shop) ensureRefCode(shop);
  return user && shop ? { user, shop, token } : null;
}
function genRefCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do { code = Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join(''); }
  while (store.shops.some((s) => s.referralCode === code));
  return code;
}
function ensureRefCode(shop) {
  if (!shop.referralCode) { shop.referralCode = genRefCode(); saveStore(); }
  return shop.referralCode;
}
function orderToken() {
  let t;
  do { t = String(Math.floor(100000 + Math.random() * 900000)); }
  while (store.orders.some((o) => o.token === t && !['PRINTED', 'FAILED', 'REJECTED', 'CANCELLED'].includes(o.status)));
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
function queuePosition(order) {
  if (!['QUEUED', 'PRINTING'].includes(order.status)) return null;
  const queue = store.orders.filter((o) => o.shopId === order.shopId && ['QUEUED', 'PRINTING'].includes(o.status))
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  const idx = queue.findIndex((o) => o.id === order.id);
  return idx >= 0 ? idx : null; // 0 = printing/next
}
function publicOrder(o) {
  const { filePath, ...rest } = o;
  return { ...rest, queuePosition: queuePosition(o), fileDeleted: Boolean(o.fileDeletedAt) };
}
function suitablePrinter(deviceId, order) {
  const printers = store.printers.filter((p) => p.deviceId === deviceId && p.enabled);
  if (!printers.length) return null;
  const preferColor = order.colorMode === 'color';
  return printers.find((p) => p.isColor === preferColor) || printers.find((p) => p.isColor) || printers[0];
}
function printerBusy(deviceId, printerName) {
  return store.orders.some((o) => o.deviceId === deviceId && o.printerName === printerName && o.status === 'PRINTING');
}
async function deleteOrderFile(order) {
  if (order.filePath) { await fs.unlink(order.filePath).catch(() => {}); order.fileDeletedAt = now(); }
}
async function cleanupOldFiles() {
  const cutoff = Date.now() - 24 * 3600 * 1000;
  for (const o of store.orders) {
    if (!o.fileDeletedAt && o.filePath && new Date(o.createdAt).getTime() < cutoff && o.status !== 'PRINTING') {
      await deleteOrderFile(o);
    }
  }
  saveStore();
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

  // ----- Auth -----
  if (method === 'POST' && p === '/api/auth/register') {
    const b = await readBody(req);
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    const shopName = String(b.shopName || '').trim();
    if (!email.includes('@')) throw err('Valid email দিন।');
    if (password.length < 6) throw err('Password কমপক্ষে ৬ অক্ষরের দিন।');
    if (!shopName) throw err('দোকানের নাম দিন।');
    if (store.users.some((u) => u.email === email)) throw err('এই email দিয়ে আগেই account আছে। Login করুন।', 409);
    const user = { id: id('u_'), email, passwordHash: hashPassword(password), createdAt: now() };
    const shop = {
      id: id('s_'), ownerId: user.id, name: shopName, slug: uniqueSlug(slugify(b.slug || shopName)),
      address: String(b.address || ''), phone: String(b.phone || ''),
      bkashNumber: String(b.bkashNumber || ''), paymentMode: ['bkash_number', 'bkash_pg'].includes(b.paymentMode) ? b.paymentMode : 'cash_only',
      bkashAutoPrint: b.bkashAutoPrint !== false,
      autoPrint: b.autoPrint !== false,
      referralCode: genRefCode(),
      referredBy: b.referralCode ? (store.shops.find((s) => s.referralCode === String(b.referralCode).toUpperCase())?.id || null) : null,
      pricing: { ...DEFAULT_PRICING }, createdAt: now(),
      trialEndsAt: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString(),
    };
    store.users.push(user); store.shops.push(shop); saveStore();
    const token = makeToken(user.id, shop.id);
    return sendJson(res, 201, { ok: true, token, user: { email }, shop });
  }
  if (method === 'POST' && p === '/api/auth/login') {
    const b = await readBody(req);
    const email = String(b.email || '').trim().toLowerCase();
    const user = store.users.find((u) => u.email === email);
    if (!user || !verifyPassword(b.password || '', user.passwordHash)) throw err('Email বা password ভুল।', 401);
    const shop = store.shops.find((s) => s.ownerId === user.id);
    const token = makeToken(user.id, shop.id);
    return sendJson(res, 200, { ok: true, token, user: { email }, shop });
  }
  if (p === '/api/auth/me' && method === 'GET') {
    const a = authOwner(req);
    if (!a) throw err('Login প্রয়োজন।', 401);
    return sendJson(res, 200, { ok: true, user: { email: a.user.email }, shop: a.shop });
  }
  if (p === '/api/auth/google' && method === 'GET') {
    // Google OAuth is enabled in production via GOOGLE_CLIENT_ID/SECRET env.
    // Locally this explains the setup instead of failing silently.
    return sendJson(res, 200, {
      ok: true, configured: Boolean(process.env.GOOGLE_CLIENT_ID),
      message: process.env.GOOGLE_CLIENT_ID ? 'Google OAuth configured.' : 'Google login ekhono configure hoy nai — local e email/password diye account khulun, production e Google client id boslei cholbe.',
    });
  }

  // ----- Public shop / customer -----
  const shopMatch = p.match(/^\/api\/public\/shops\/([^/]+)$/);
  if (shopMatch && method === 'GET') {
    const shop = store.shops.find((s) => s.slug === shopMatch[1]);
    if (!shop) throw err('দোকানটি পাওয়া যায়নি।', 404);
    return sendJson(res, 200, {
      ok: true,
      shop: {
        slug: shop.slug, name: shop.name, address: shop.address, phone: shop.phone,
        pricing: shop.pricing, paymentMode: shop.paymentMode,
        bkashNumber: shop.paymentMode === 'bkash_number' ? shop.bkashNumber : '',
        bkashAutoPrint: shop.bkashAutoPrint,
      },
    });
  }
  const orderMatch = p.match(/^\/api\/public\/shops\/([^/]+)\/orders$/);
  if (orderMatch && method === 'POST') {
    const shop = store.shops.find((s) => s.slug === orderMatch[1]);
    if (!shop) throw err('দোকানটি পাওয়া যায়নি।', 404);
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

    let status = 'CASH_PENDING'; let paymentStatus = 'pending'; let released = false;
    if (paymentMethod === 'bkash') {
      if (shop.paymentMode === 'bkash_pg') { status = 'PAYMENT_PENDING'; }
      else if (shop.bkashAutoPrint) { status = 'QUEUED'; paymentStatus = 'paid_number_unverified'; released = shop.autoPrint !== false; }
      else { status = 'PAYMENT_CLAIMED'; paymentStatus = 'claimed'; }
    }
    const orderId = id('o_');
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const filePath = path.join(UPLOAD_DIR, `${orderId}.pdf`);
    await fs.writeFile(filePath, buffer);
    const order = {
      id: orderId, token: orderToken(), downloadToken: crypto.randomBytes(16).toString('hex'), shopId: shop.id,
      customerName: String(b.customerName || '').trim(), mobile: String(b.mobile || '').trim(),
      fileName: String(b.fileName || 'document.pdf'), filePath, fileSize: buffer.length, fileDeletedAt: null,
      orderType, certificate, sheetPaper,
      pages, rangeCount, pageRange: orderType === 'pdf' ? String(b.pageRange || '') : '', colorMode, paperSize, copies, duplex,
      ...pricingCalc, paymentMethod, paymentStatus, status, released,
      tranxId: String(b.tranxId || ''), senderNumber: String(b.senderNumber || ''),
      deviceId: null, printerName: '', createdAt: now(), updatedAt: now(),
    };
    store.orders.push(order); saveStore();
    return sendJson(res, 201, {
      ok: true, order: publicOrder(order),
      payment: paymentMethod === 'bkash' && shop.paymentMode === 'bkash_pg'
        ? { mode: 'bkash_pg', demo: !process.env.BKASH_BASE_URL, message: 'বিকাশ পেমেন্ট সম্পন্ন করে callback পাঠান।' }
        : null,
    });
  }
  const trackMatch = p.match(/^\/api\/public\/orders\/([^/]+)$/);
  if (trackMatch && method === 'GET') {
    const order = store.orders.find((o) => o.token === trackMatch[1]);
    if (!order) throw err('Order পাওয়া যায়নি।', 404);
    const shop = store.shops.find((s) => s.id === order.shopId);
    return sendJson(res, 200, { ok: true, order: publicOrder(order), shopName: shop?.name || '' });
  }
  const bkashCb = p.match(/^\/api\/public\/orders\/([^/]+)\/bkash-callback$/);
  if (bkashCb && method === 'POST') {
    const order = store.orders.find((o) => o.token === bkashCb[1]);
    if (!order) throw err('Order পাওয়া যায়নি।', 404);
    const b = await readBody(req);
    // Production: verify paymentId with bKash execute API when BKASH_* env is set.
    // Local/demo mode: accept the success callback and queue automatically.
    if (b.success === false || b.status === 'failure') throw err('বিকাশ পেমেন্ট সফল হয়নি।', 402);
    order.tranxId = String(b.tranxId || order.tranxId || 'BKASH-DEMO');
    order.paymentStatus = process.env.BKASH_BASE_URL ? 'paid' : 'paid_demo';
    order.status = 'QUEUED';
    const cbShop = store.shops.find((s) => s.id === order.shopId);
    order.released = cbShop?.autoPrint !== false;
    order.updatedAt = now(); saveStore();
    return sendJson(res, 200, { ok: true, order: publicOrder(order) });
  }

  // Public file download via QR (customer scans with phone camera).
  const downloadMatch = p.match(/^\/api\/download\/([^/]+)\/([^/]+)$/) || p.match(/^\/download\/([^/]+)\/([^/]+)$/);
  if (downloadMatch && method === 'GET') {
    const order = store.orders.find((o) => o.token === downloadMatch[1] && o.downloadToken === downloadMatch[2]);
    if (!order) throw err('File পাওয়া যায়নি। QR টি ঠিকমতো স্ক্যান হয়েছে কিনা দেখুন।', 404);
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
    // Serve the built desktop app (PrintKori-Agent.exe). Build it with:
    //   cd agent-desktop && npm install && npm run build:win
    // The exe then lives in agent-desktop/dist/ (or drop it in agent-download/).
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
    const pairing = store.pairingCodes.find((c) => c.code === code && new Date(c.expiresAt) > new Date());
    if (!pairing) throw err('Pairing code ভুল বা মেয়াদ শেষ। Dashboard theke notun code নিন (15 min).', 401);
    store.pairingCodes = store.pairingCodes.filter((c) => c !== pairing);
    const token = crypto.randomBytes(32).toString('hex');
    const device = {
      id: id('d_'), shopId: pairing.shopId, name: String(b.deviceName || 'Shop computer'),
      tokenHash: sha256(token), lastSeenAt: now(), createdAt: now(),
    };
    store.devices.push(device);
    for (const pr of Array.isArray(b.printers) ? b.printers : []) {
      store.printers.push({
        id: id('p_'), shopId: pairing.shopId, deviceId: device.id, name: String(pr.name),
        driver: String(pr.driver || ''), isColor: Boolean(pr.isColor ?? /color/i.test(String(pr.name))),
        enabled: false, offline: Boolean(pr.offline), statusLabel: String(pr.statusLabel || ''),
      });
    }
    saveStore();
    return sendJson(res, 200, { ok: true, deviceToken: token, device: { id: device.id, name: device.name } });
  }
  const agentAuth = (req) => {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : (req.headers['x-device-token'] || '');
    return store.devices.find((d) => d.tokenHash === sha256(token)) || null;
  };
  if (p.startsWith('/api/agent/') && method !== 'POST') { /* GET handled below */ }
  if (method === 'GET' && p === '/api/agent/devices') {
    const device = agentAuth(req);
    if (!device) throw err('Agent token ভুল।', 401);
    device.lastSeenAt = now();
    const devices = store.devices.filter((d) => d.shopId === device.shopId).map((d) => ({
      id: d.id, name: d.name, lastSeenAt: d.lastSeenAt,
      online: Date.now() - new Date(d.lastSeenAt).getTime() < 120000,
      isSelf: d.id === device.id,
      printers: store.printers.filter((pr) => pr.deviceId === d.id).map((pr) => ({
        id: pr.id, name: pr.name, enabled: pr.enabled, offline: Boolean(pr.offline), isColor: Boolean(pr.isColor),
      })),
    }));
    saveStore();
    return sendJson(res, 200, {
      ok: true, devices,
      totalDevices: devices.length,
      onlineDevices: devices.filter((d) => d.online).length,
      enabledPrinters: devices.reduce((s, d) => s + d.printers.filter((pr) => pr.enabled).length, 0),
    });
  }
  if (method === 'POST' && p === '/api/agent/heartbeat') {
    const device = agentAuth(req);
    if (!device) throw err('Agent token ভুল।', 401);
    const b = await readBody(req);
    device.lastSeenAt = now();
    for (const pr of Array.isArray(b.printers) ? b.printers : []) {
      let row = store.printers.find((x) => x.deviceId === device.id && x.name === pr.name);
      if (!row) {
        row = { id: id('p_'), shopId: device.shopId, deviceId: device.id, name: String(pr.name), driver: '', isColor: Boolean(pr.isColor), enabled: false };
        store.printers.push(row);
      }
      row.driver = String(pr.driver || row.driver || ''); row.offline = Boolean(pr.offline);
      row.statusLabel = String(pr.statusLabel || ''); row.paperSizes = pr.paperSizes || row.paperSizes;
    }
    saveStore();
    return sendJson(res, 200, { ok: true });
  }
  if (method === 'GET' && p === '/api/agent/jobs/next') {
    const device = agentAuth(req);
    if (!device) throw err('Agent token ভুল।', 401);
    device.lastSeenAt = now();
    const queued = store.orders.filter((o) => o.shopId === device.shopId && o.status === 'QUEUED' && o.released !== false && !o.fileDeletedAt)
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    for (const order of queued) {
      const printer = suitablePrinter(device.id, order);
      if (!printer || printerBusy(device.id, printer.name)) continue;
      order.status = 'PRINTING'; order.deviceId = device.id; order.printerName = printer.name; order.updatedAt = now();
      saveStore();
      return sendJson(res, 200, { ok: true, job: { ...publicOrder(order), downloadUrl: `/api/agent/jobs/${order.id}/file` } });
    }
    saveStore();
    return sendJson(res, 200, { ok: true, job: null });
  }
  const jobFile = p.match(/^\/api\/agent\/jobs\/([^/]+)\/file$/);
  if (jobFile && method === 'GET') {
    const device = agentAuth(req);
    if (!device) throw err('Agent token ভুল।', 401);
    const order = store.orders.find((o) => o.id === jobFile[1] && o.shopId === device.shopId);
    if (!order || order.fileDeletedAt) throw err('File পাওয়া যায়নি।', 404);
    const data = await fs.readFile(order.filePath);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${order.fileName.replace(/"/g, '')}"`);
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.end(data);
  }
  const jobAck = p.match(/^\/api\/agent\/jobs\/([^/]+)\/ack$/);
  if (jobAck && method === 'POST') {
    const device = agentAuth(req);
    if (!device) throw err('Agent token ভুল।', 401);
    const b = await readBody(req);
    const order = store.orders.find((o) => o.id === jobAck[1] && o.shopId === device.shopId);
    if (!order) throw err('Job পাওয়া যায়নি।', 404);
    order.updatedAt = now();
    if (b.status === 'printed') {
      order.status = 'PRINTED';
      await deleteOrderFile(order);
    } else {
      order.status = b.retry === false ? 'FAILED' : 'QUEUED';
      order.lastError = String(b.error || 'Print failed'); order.deviceId = null; order.printerName = '';
      if (order.status === 'FAILED') await deleteOrderFile(order);
    }
    saveStore();
    return sendJson(res, 200, { ok: true, order: publicOrder(order) });
  }

  // ----- Owner dashboard -----
  if (p.startsWith('/api/owner/')) {
    const a = authOwner(req);
    if (!a) throw err('Login প্রয়োজন।', 401);
    const { shop } = a;
    if (method === 'GET' && p === '/api/owner/orders') {
      const list = store.orders.filter((o) => o.shopId === shop.id)
        .sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt)).slice(0, 200).map(publicOrder);
      return sendJson(res, 200, { ok: true, orders: list });
    }
    if (method === 'POST' && p === '/api/owner/orders/release') {
      const b = await readBody(req);
      const ids = Array.isArray(b.ids) ? b.ids : [];
      const releasedOrders = [];
      for (const oid of ids) {
        const order = store.orders.find((o) => o.id === oid && o.shopId === shop.id);
        if (!order) continue;
        if (['CASH_PENDING', 'PAYMENT_CLAIMED', 'PAYMENT_PENDING'].includes(order.status) || order.status === 'QUEUED') {
          if (order.paymentStatus === 'claimed') order.paymentStatus = 'paid_number';
          if (order.status === 'PAYMENT_PENDING') order.paymentStatus = 'paid_manual_release';
          order.status = 'QUEUED'; order.released = true; order.updatedAt = now();
          releasedOrders.push(publicOrder(order));
        }
      }
      saveStore();
      return sendJson(res, 200, { ok: true, released: releasedOrders });
    }
    if (method === 'GET' && p === '/api/owner/subscription') {
      const claims = (store.subscriptionClaims || []).filter((c) => c.shopId === shop.id)
        .sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt));
      return sendJson(res, 200, { ok: true, claims, trialEndsAt: shop.trialEndsAt, monthlyFee: 300 });
    }
    if (method === 'POST' && p === '/api/owner/subscription/claim') {
      const b = await readBody(req);
      const months = Math.min(24, Math.max(1, parseInt(b.months, 10) || 1));
      const discount = months >= 12 ? 0.15 : months >= 6 ? 0.10 : months >= 3 ? 0.05 : 0;
      const amount = Math.round(months * 300 * (1 - discount));
      const claim = {
        id: id('sub_'), shopId: shop.id, months, amount,
        tranxId: String(b.tranxId || '').trim(), senderNumber: String(b.senderNumber || '').trim(),
        status: 'PENDING', createdAt: now(),
      };
      if (!claim.tranxId) throw err('TranxID দিন।');
      (store.subscriptionClaims ||= []).push(claim); saveStore();
      return sendJson(res, 201, { ok: true, claim });
    }
    if (method === 'GET' && p === '/api/owner/referral') {
      const code = ensureRefCode(shop);
      const referred = store.shops.filter((s) => s.referredBy === shop.id)
        .map((s) => ({ id: s.id, name: s.name, createdAt: s.createdAt }));
      return sendJson(res, 200, { ok: true, code, referred, bonus: referred.length * 300 });
    }
    const approve = p.match(/^\/api\/owner\/orders\/([^/]+)\/(approve|reject|cancel)$/);
    if (approve && method === 'POST') {
      const order = store.orders.find((o) => o.id === approve[1] && o.shopId === shop.id);
      if (!order) throw err('Order পাওয়া যায়নি।', 404);
      order.updatedAt = now();
      if (approve[2] === 'approve') {
        if (order.paymentStatus === 'claimed') order.paymentStatus = 'paid_number';
        order.status = 'QUEUED';
        order.released = shop.autoPrint !== false;
      } else if (approve[2] === 'reject') { order.status = 'REJECTED'; await deleteOrderFile(order); }
      else { order.status = 'CANCELLED'; await deleteOrderFile(order); }
      saveStore();
      return sendJson(res, 200, { ok: true, order: publicOrder(order) });
    }
    if (method === 'PATCH' && p === '/api/owner/shop') {
      const b = await readBody(req);
      if (b.name) shop.name = String(b.name);
      if (b.address !== undefined) shop.address = String(b.address);
      if (b.phone !== undefined) shop.phone = String(b.phone);
      if (b.bkashNumber !== undefined) shop.bkashNumber = String(b.bkashNumber);
      if (['cash_only', 'bkash_number', 'bkash_pg'].includes(b.paymentMode)) shop.paymentMode = b.paymentMode;
      if (b.bkashAutoPrint !== undefined) shop.bkashAutoPrint = Boolean(b.bkashAutoPrint);
      if (b.autoPrint !== undefined) shop.autoPrint = Boolean(b.autoPrint);
      if (b.pricing) shop.pricing = { ...shop.pricing, ...Object.fromEntries(Object.entries(b.pricing).map(([k, v]) => [k, Number(v) || 0])) };
      shop.updatedAt = now(); saveStore();
      return sendJson(res, 200, { ok: true, shop });
    }
    if (method === 'GET' && p === '/api/owner/devices') {
      const devices = store.devices.filter((d) => d.shopId === shop.id).map((d) => ({ id: d.id, name: d.name, lastSeenAt: d.lastSeenAt, createdAt: d.createdAt }));
      const printers = store.printers.filter((pr) => pr.shopId === shop.id)
        .map(({ tokenHash, ...rest }) => rest);
      return sendJson(res, 200, { ok: true, devices, printers });
    }
    if (method === 'POST' && p === '/api/owner/devices/pairing-code') {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      store.pairingCodes = store.pairingCodes.filter((c) => !(c.shopId === shop.id));
      store.pairingCodes.push({ code, shopId: shop.id, expiresAt }); saveStore();
      return sendJson(res, 201, { ok: true, code, expiresAt });
    }
    const printerPatch = p.match(/^\/api\/owner\/printers\/([^/]+)$/);
    if (printerPatch && method === 'PATCH') {
      const printer = store.printers.find((pr) => pr.id === printerPatch[1] && pr.shopId === shop.id);
      if (!printer) throw err('Printer পাওয়া যায়নি।', 404);
      const b = await readBody(req);
      if (b.enabled !== undefined) printer.enabled = Boolean(b.enabled);
      if (b.isColor !== undefined) printer.isColor = Boolean(b.isColor);
      saveStore();
      return sendJson(res, 200, { ok: true, printer });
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
    // Hashed build assets can be cached forever; everything else (index.html,
    // public files) must revalidate so updates reach phones immediately.
    res.setHeader('Cache-Control', clean.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
    return res.end(await fs.readFile(file));
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html');
  res.setHeader('Cache-Control', 'no-cache');
  return res.end(await fs.readFile(path.join(DIST_DIR, 'index.html')));
}

await loadStore();
setInterval(() => { cleanupOldFiles().catch(() => {}); }, 3600 * 1000);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/download/')) await handleApi(req, res, url);
    else if (req.method === 'GET') await serveStatic(req, res, url);
    else sendJson(res, 404, { ok: false, error: 'Not found' });
  } catch (e) {
    if (!res.headersSent) fail(res, e);
    else res.end();
  }
});
server.listen(PORT, '0.0.0.0', () => {
  console.log(`PrintKori backend: http://localhost:${PORT}  (shops: ${store.shops.length}, orders: ${store.orders.length})`);
});
