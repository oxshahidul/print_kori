import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import pdfToPrinter from 'pdf-to-printer';

const spoolPrint = pdfToPrinter?.print || pdfToPrinter?.default?.print;

const PREFIX = '/__print-bridge';
const MAX_BODY_BYTES = 80 * 1024 * 1024;
const PRINTER_CACHE_MS = 4000;

const STATUS_LABELS = {
  1: 'Other',
  2: 'Unknown',
  3: 'Idle',
  4: 'Printing',
  5: 'Warming up',
  6: 'Stopped',
  7: 'Offline',
  8: 'Paused',
  9: 'Error',
  10: 'Busy',
  11: 'Not available',
  12: 'Waiting',
  13: 'Processing',
  14: 'Initialising',
  15: 'Power save',
  16: 'Pending removal',
  17: 'I/O active',
  18: 'Manual feed',
  19: 'Needs attention',
  20: 'Power save',
  21: 'Not available',
  22: 'Ready',
};

const VIRTUAL_PRINTER = /(print to pdf|adobe pdf|onenote|xps document writer|fax|microsoft print to pdf)/i;

const PAPER_TARGETS = {
  a4: { alias: 'A4', kind: 9 },
  a3: { alias: 'A3', kind: 8 },
  a5: { alias: 'A5', kind: 11 },
  a6: { alias: 'A6', kind: 70 },
  letter: { alias: 'Letter', kind: 1 },
  legal: { alias: 'Legal', kind: 5 },
  tabloid: { alias: 'Tabloid', kind: 3 },
  statement: { alias: 'Statement', kind: 6 },
  b4: {
    dims: [250, 353],
    match: /(^|[^a-z0-9])b4([^a-z0-9]|$)|250\s*[x×]\s*353/i,
  },
  b5: {
    dims: [176, 250],
    match: /(^|[^a-z0-9])b5([^a-z0-9]|$)|176\s*[x×]\s*250|182\s*[x×]\s*257/i,
  },
  executive: {
    dims: [184, 267],
    match: /executive|184\s*[x×]\s*267|7\.25\s*[x×]\s*10\.5/i,
  },
  folio: {
    dims: [216, 330],
    match: /folio|8\.5\s*[x×]\s*13|216\s*[x×]\s*330/i,
  },
  '16k': {
    dims: [195, 270],
    match: /16k|195\s*[x×]\s*270|197\s*[x×]\s*273/i,
  },
  r4: {
    dims: [102, 152],
    match: /(^|[^0-9])(4\s*[x×]\s*6|10\s*[x×]\s*15|102\s*[x×]\s*152|4r)([^0-9]|$)/i,
  },
  r5: {
    dims: [127, 178],
    match: /(^|[^0-9])(5\s*[x×]\s*7|13\s*[x×]\s*18|127\s*[x×]\s*178|5r)([^0-9]|$)/i,
  },
  r6: {
    dims: [152, 203],
    match: /(^|[^0-9])(6\s*[x×]\s*8|15\s*[x×]\s*20|152\s*[x×]\s*203|6r)([^0-9]|$)/i,
  },
  r8: {
    dims: [203, 254],
    match: /(^|[^0-9])(8\s*[x×]\s*10|20\s*[x×]\s*25|203\s*[x×]\s*254|8r)([^0-9]|$)/i,
  },
};

let cache = { at: 0, printers: [] };
let inFlight = null;
let printChain = Promise.resolve();

function clampInt(value, min, max, fallback) {
  const number = Math.floor(Number(value));
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function runPowerShell(script, timeout = 20000) {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { encoding: 'utf8', timeout, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(String(stderr || error.message || 'PowerShell failed').trim()));
          return;
        }
        resolve(String(stdout || '').replace(/^\uFEFF/, '').trim());
      },
    );
  });
}

async function readInstalledPrinters() {
  if (process.platform !== 'win32') {
    throw new Error('The computer printer bridge is only available on Windows.');
  }
  const script =
    '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); ' +
    '$items = @(Get-CimInstance Win32_Printer | Select-Object Name, Default, WorkOffline, PrinterStatus, PrinterPaperNames, DriverName, PortName); ' +
    'if ($items.Count -eq 0) { "[]" } else { ConvertTo-Json -InputObject $items -Depth 4 -Compress }';
  const raw = await runPowerShell(script);
  let parsed;
  try {
    parsed = raw ? JSON.parse(raw) : [];
  } catch {
    throw new Error('Could not read the printer list from Windows.');
  }
  const list = Array.isArray(parsed) ? parsed : [parsed];
  const printers = list
    .filter((item) => item && typeof item.Name === 'string' && item.Name.trim())
    .map((item) => {
      const statusCode = Number(item.PrinterStatus) || 0;
      const isDefault = item.Default === true;
      const workOffline = item.WorkOffline === true;
      const statusLabel = STATUS_LABELS[statusCode] || (statusCode > 0 ? `Status ${statusCode}` : 'Ready');
      const offline = workOffline || [7, 11, 21].includes(statusCode);
      const paperSizes = (Array.isArray(item.PrinterPaperNames)
        ? item.PrinterPaperNames
        : item.PrinterPaperNames
          ? [item.PrinterPaperNames]
          : []
      )
        .map((name) => String(name || '').trim())
        .filter(Boolean);
      return {
        name: item.Name.trim(),
        driver: String(item.DriverName || '').trim(),
        port: String(item.PortName || '').trim(),
        paperSizes,
        isDefault,
        offline,
        statusCode,
        statusLabel,
        virtual: VIRTUAL_PRINTER.test(item.Name),
      };
    });
  printers.sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
  });
  return printers;
}

function getPrinters(force = false) {
  if (!force && cache.printers.length && Date.now() - cache.at < PRINTER_CACHE_MS) {
    return Promise.resolve(cache.printers);
  }
  if (inFlight && !force) return inFlight;
  const request = readInstalledPrinters()
    .then((printers) => {
      cache = { at: Date.now(), printers };
      return printers;
    })
    .finally(() => {
      if (inFlight === request) inFlight = null;
    });
  inFlight = request;
  return request;
}

function resolvePaper(targetKey, printer, fallbackPaper) {
  const key = String(targetKey || 'a4').toLowerCase();
  const target = PAPER_TARGETS[key] || PAPER_TARGETS.a4;
  if (target.alias) {
    return { paperSize: target.alias, paperKind: target.kind };
  }
  const paperSizes = Array.isArray(printer?.paperSizes) ? printer.paperSizes : [];
  const matched = target.match ? paperSizes.find((name) => target.match.test(name)) : '';
  if (matched) return { paperSize: matched };
  const fallbackDims = [
    Number(fallbackPaper?.widthMm),
    Number(fallbackPaper?.heightMm),
  ];
  const dims =
    target.dims ||
    (fallbackDims.every((value) => Number.isFinite(value) && value >= 25 && value <= 1200)
      ? fallbackDims
      : [210, 297]);
  return { paperSize: `${Math.round(dims[0])}mm x ${Math.round(dims[1])}mm` };
}

function readJsonBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limit) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      if (!tooLarge) chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) {
        const error = new Error('The print file is too large for the local printer bridge.');
        error.statusCode = 413;
        reject(error);
        return;
      }
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        const error = new Error('The print request was not valid JSON.');
        error.statusCode = 400;
        reject(error);
      }
    });
    req.on('error', (error) => reject(error));
  });
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(body);
}

function queuePrint(task) {
  const next = printChain.then(task, task);
  printChain = next.catch(() => {});
  return next;
}

async function handleSendToPrinter(payload) {
  const printerName = String(payload?.printer || '').trim();
  if (!printerName) throw Object.assign(new Error('Choose a printer first.'), { statusCode: 400 });
  const base64 = String(payload?.data || '').replace(/\s+/g, '');
  if (!base64) throw Object.assign(new Error('The print job file is missing.'), { statusCode: 400 });
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw Object.assign(new Error('The print job file is not valid base64 data.'), { statusCode: 400 });
  }
  const buffer = Buffer.from(base64, 'base64');
  if (!buffer.length) throw Object.assign(new Error('The print job file is empty.'), { statusCode: 400 });
  if (buffer.length > 70 * 1024 * 1024) {
    throw Object.assign(new Error('The print file is larger than the 70 MB bridge limit.'), { statusCode: 413 });
  }
  if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw Object.assign(new Error('The local printer bridge only accepts PDF print jobs.'), { statusCode: 400 });
  }

  let printers = await getPrinters();
  let printer = printers.find((item) => item.name === printerName);
  if (!printer) {
    printers = await getPrinters(true);
    printer = printers.find((item) => item.name === printerName);
  }
  if (!printer) {
    throw Object.assign(new Error(`Printer “${printerName}” is not installed on this computer anymore.`), {
      statusCode: 404,
    });
  }

  const options = payload?.options || {};
  const paper = resolvePaper(options.paperTarget, printer, options.paper);
  const printOptions = {
    printer: printer.name,
    copies: clampInt(options.copies, 1, 999, 1),
    monochrome: options.monochrome === true,
    side: options.side === 'duplexlong' ? 'duplexlong' : 'simplex',
    scale: options.scale === 'noscale' ? 'noscale' : 'fit',
    silent: true,
    ...paper,
  };
  const pages = String(options.pages || '').replace(/\s+/g, '');
  if (pages && /^[0-9,\-]+$/.test(pages)) printOptions.pages = pages;
  if (printOptions.copies === 1) delete printOptions.copies;

  const tempDir = path.join(os.tmpdir(), 'my-smart-print-jobs');
  await fs.mkdir(tempDir, { recursive: true });
  const tempFile = path.join(tempDir, `job-${Date.now()}-${randomBytes(4).toString('hex')}.pdf`);

  return queuePrint(async () => {
    await fs.writeFile(tempFile, buffer);
    try {
      await spoolPrint(tempFile, printOptions);
      return {
        ok: true,
        printer: printer.name,
        copies: clampInt(options.copies, 1, 999, 1),
        paper: paper.paperSize,
        bytes: buffer.length,
        message: `Print job sent to “${printer.name}” from this computer.`,
      };
    } catch (error) {
      const raw = String(error?.message || error || 'Printing failed.');
      console.error(`[print-bridge] ${printer.name}:`, raw.slice(0, 500));
      throw Object.assign(
        new Error(
          `The computer could not print to “${printer.name}”. Check that the printer is switched on, online, has paper, and that its paper size matches this job.`,
        ),
        { statusCode: 502, detail: raw.slice(0, 300) },
      );
    } finally {
      fs.unlink(tempFile).catch(() => {});
    }
  });
}

function lanUrls(port) {
  const virtualNames = /(vethernet|virtual|vmware|vbox|hyper-v|wsl|loopback|tailscale|zerotier|docker|bluetooth|teredo|isatap|tunnel)/i;
  const scored = [];
  for (const [name, entries] of Object.entries(os.networkInterfaces())) {
    for (const entry of entries || []) {
      const family = typeof entry.family === 'string' ? entry.family : String(entry.family);
      if (family !== 'IPv4' || entry.internal) continue;
      const address = entry.address;
      if (!address || address.startsWith('169.254.')) continue;
      let score = 0;
      if (virtualNames.test(name)) score -= 20;
      if (/^192\.168\./.test(address)) score += 5;
      else if (/^10\./.test(address)) score += 4;
      else if (/^172\.(1[6-9]|2\d|3[01])\./.test(address)) score += 3;
      scored.push({ score, url: `http://${address}:${port}/` });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return [...new Set(scored.map((item) => item.url))];
}

function createMiddleware() {
  return async (req, res, next) => {
    let pathname = '';
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      return next();
    }
    if (!pathname.startsWith(`${PREFIX}/`)) return next();

    try {
      if (req.method === 'GET' && pathname === `${PREFIX}/printers`) {
        const query = new URL(req.url, 'http://localhost').searchParams;
        const force = query.get('refresh') === '1';
        try {
          const printers = await getPrinters(force);
          sendJson(res, 200, {
            ok: true,
            supported: true,
            printers,
            defaultPrinter: printers.find((item) => item.isDefault)?.name || '',
            scannedAt: new Date().toISOString(),
          });
        } catch (error) {
          sendJson(res, 200, {
            ok: false,
            supported: process.platform === 'win32',
            printers: [],
            error: error?.message || 'Could not read the printer list from this computer.',
          });
        }
        return;
      }

      if (req.method === 'GET' && pathname === `${PREFIX}/lan-urls`) {
        const port = req.socket.localPort || 5173;
        sendJson(res, 200, { ok: true, urls: lanUrls(port) });
        return;
      }

      if (req.method === 'POST' && pathname === `${PREFIX}/print`) {
        const payload = await readJsonBody(req, MAX_BODY_BYTES);
        const result = await handleSendToPrinter(payload);
        sendJson(res, 200, result);
        return;
      }

      sendJson(res, 404, { ok: false, error: 'Unknown local printer bridge action.' });
    } catch (error) {
      sendJson(res, Number(error?.statusCode) || 500, {
        ok: false,
        error: error?.message || 'The local printer bridge failed.',
        ...(error?.detail ? { detail: error.detail } : {}),
      });
    }
  };
}

/**
 * Vite plugin that exposes the computer's Windows printers to the browser:
 *   GET  /__print-bridge/printers  — list installed printers by name
 *   POST /__print-bridge/print     — spool a PDF job to a chosen printer
 */
export function printBridgePlugin() {
  return {
    name: 'my-smart-print-bridge',
    configureServer(server) {
      server.middlewares.use(createMiddleware());
    },
    configurePreviewServer(server) {
      server.middlewares.use(createMiddleware());
    },
  };
}
