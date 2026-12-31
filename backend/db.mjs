// PostgreSQL data layer for PrintKori (replaces the old JSON file store).
// Connection comes from DATABASE_URL (see .env.example). For local development
// `npm run db:local` starts an embedded PostgreSQL on localhost:5432 with the
// default credentials below; production uses a real PostgreSQL server.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Minimal .env loader (project root) so DATABASE_URL/PORT can live in .env on
// the server without extra dependencies. Real environment variables win.
try {
  const envPath = path.join(__dirname, '..', '.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && !(m[1] in process.env)) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    }
  }
} catch { /* .env is optional */ }

export const DATABASE_URL =
  process.env.DATABASE_URL || 'postgres://printkori:printkori_dev@localhost:5432/printkori';

export const pool = new pg.Pool({ connectionString: DATABASE_URL });

export async function query(text, params) {
  const r = await pool.query(text, params);
  return r.rows;
}

export async function queryOne(text, params) {
  const r = await pool.query(text, params);
  return r.rows[0] || null;
}

export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS shops (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  bkash_number TEXT NOT NULL DEFAULT '',
  payment_mode TEXT NOT NULL DEFAULT 'cash_only',
  bkash_auto_print BOOLEAN NOT NULL DEFAULT TRUE,
  auto_print BOOLEAN NOT NULL DEFAULT TRUE,
  referral_code TEXT UNIQUE,
  referred_by TEXT REFERENCES shops(id) ON DELETE SET NULL,
  pricing JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  trial_ends_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS printers (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  driver TEXT NOT NULL DEFAULT '',
  is_color BOOLEAN NOT NULL DEFAULT FALSE,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  offline BOOLEAN NOT NULL DEFAULT FALSE,
  status_label TEXT NOT NULL DEFAULT '',
  paper_sizes JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (device_id, name)
);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  download_token TEXT NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL DEFAULT '',
  mobile TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL DEFAULT '',
  file_path TEXT,
  file_size BIGINT NOT NULL DEFAULT 0,
  file_deleted_at TIMESTAMPTZ,
  order_type TEXT NOT NULL DEFAULT 'pdf',
  certificate JSONB,
  sheet_paper TEXT,
  pages INTEGER,
  range_count INTEGER,
  page_range TEXT NOT NULL DEFAULT '',
  color_mode TEXT NOT NULL DEFAULT 'bw',
  paper_size TEXT NOT NULL DEFAULT 'A4',
  copies INTEGER NOT NULL DEFAULT 1,
  duplex BOOLEAN NOT NULL DEFAULT FALSE,
  rate NUMERIC(12,2),
  printed_sides INTEGER,
  discount NUMERIC(12,2),
  total NUMERIC(12,2),
  payment_method TEXT NOT NULL DEFAULT 'cash',
  payment_status TEXT NOT NULL DEFAULT 'pending',
  status TEXT NOT NULL,
  released BOOLEAN NOT NULL DEFAULT FALSE,
  tranx_id TEXT NOT NULL DEFAULT '',
  sender_number TEXT NOT NULL DEFAULT '',
  device_id TEXT,
  printer_name TEXT NOT NULL DEFAULT '',
  last_error TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS preferred_printer_id TEXT REFERENCES printers(id) ON DELETE SET NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS preferred_printer_name TEXT;
CREATE INDEX IF NOT EXISTS orders_shop_status_created_idx ON orders (shop_id, status, created_at);
CREATE INDEX IF NOT EXISTS orders_token_idx ON orders (token);
CREATE INDEX IF NOT EXISTS orders_status_created_idx ON orders (status, created_at);
CREATE TABLE IF NOT EXISTS pairing_codes (
  code TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS subscription_claims (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  months INTEGER NOT NULL DEFAULT 1,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  tranx_id TEXT NOT NULL DEFAULT '',
  sender_number TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
`;

let initialized = false;
export async function initDb() {
  if (initialized) return;
  // Retry briefly so local startup can wait for the embedded DB to come up.
  let lastError;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      for (const stmt of SCHEMA.split(';').map((s) => s.trim()).filter(Boolean)) {
        await pool.query(stmt);
      }
      initialized = true;
      return;
    } catch (e) {
      lastError = e;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  throw lastError;
}

const iso = (v) => (v == null ? null : v instanceof Date ? v.toISOString() : new Date(v).toISOString());
const num = (v) => (v == null ? null : Number(v));

export function userFromRow(r) {
  if (!r) return null;
  return { id: r.id, email: r.email, passwordHash: r.password_hash, createdAt: iso(r.created_at) };
}

export function shopFromRow(r) {
  if (!r) return null;
  return {
    id: r.id, ownerId: r.owner_id, name: r.name, slug: r.slug,
    address: r.address, phone: r.phone, bkashNumber: r.bkash_number,
    paymentMode: r.payment_mode, bkashAutoPrint: r.bkash_auto_print,
    autoPrint: r.auto_print, referralCode: r.referral_code, referredBy: r.referred_by,
    pricing: r.pricing || {}, createdAt: iso(r.created_at),
    trialEndsAt: iso(r.trial_ends_at), updatedAt: iso(r.updated_at),
  };
}

export function orderFromRow(r) {
  if (!r) return null;
  return {
    id: r.id, token: r.token, downloadToken: r.download_token, shopId: r.shop_id,
    customerName: r.customer_name, mobile: r.mobile, fileName: r.file_name,
    filePath: r.file_path, fileSize: Number(r.file_size || 0), fileDeletedAt: iso(r.file_deleted_at),
    orderType: r.order_type, certificate: r.certificate ?? null, sheetPaper: r.sheet_paper ?? null,
    pages: r.pages, rangeCount: r.range_count, pageRange: r.page_range,
    colorMode: r.color_mode, paperSize: r.paper_size, copies: r.copies, duplex: r.duplex,
    rate: num(r.rate), printedSides: r.printed_sides, discount: num(r.discount), total: num(r.total),
    paymentMethod: r.payment_method, paymentStatus: r.payment_status, status: r.status,
    released: r.released, tranxId: r.tranx_id, senderNumber: r.sender_number,
    deviceId: r.device_id, printerName: r.printer_name,
    preferredPrinterId: r.preferred_printer_id ?? null,
    preferredPrinterName: r.preferred_printer_name || null,
    ...(r.last_error ? { lastError: r.last_error } : {}),
    createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
  };
}

export function deviceFromRow(r) {
  if (!r) return null;
  return {
    id: r.id, shopId: r.shop_id, name: r.name, tokenHash: r.token_hash,
    lastSeenAt: iso(r.last_seen_at), createdAt: iso(r.created_at),
  };
}

export function printerFromRow(r) {
  if (!r) return null;
  return {
    id: r.id, shopId: r.shop_id, deviceId: r.device_id, name: r.name,
    driver: r.driver, isColor: r.is_color, enabled: r.enabled, offline: r.offline,
    statusLabel: r.status_label, paperSizes: r.paper_sizes ?? null, createdAt: iso(r.created_at),
  };
}

export function claimFromRow(r) {
  if (!r) return null;
  return {
    id: r.id, shopId: r.shop_id, months: r.months, amount: num(r.amount),
    tranxId: r.tranx_id, senderNumber: r.sender_number, status: r.status,
    createdAt: iso(r.created_at),
  };
}
