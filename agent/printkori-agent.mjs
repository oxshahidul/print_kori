// PrintKori Windows agent (local CLI version).
// Pairs with a shop via a 15-minute dashboard code, then serially prints
// queued jobs to the enabled printers on this computer.
//
// Usage:
//   node agent/printkori-agent.mjs --server http://localhost:8787 --code 123456 [--dry-run]
//   node agent/printkori-agent.mjs --server http://localhost:8787 --token <device-token> [--dry-run]
// Real printing uses pdf-to-printer (same spool logic as server/printBridge.js).
// --dry-run simulates printing (useful when no printer is installed).
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, cur, i, arr) => {
  if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
  return acc;
}, []));
const SERVER = String(args.server || process.env.PRINTKORI_SERVER || 'http://localhost:8787').replace(/\/$/, '');
const DRY_RUN = Boolean(args['dry-run'] || process.env.PRINTKORI_DRY_RUN);
const POLL_MS = 3000;

function runPowerShell(script, timeout = 20000) {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { encoding: 'utf8', timeout, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
      (error, stdout, stderr) => {
        if (error) return reject(new Error(String(stderr || error.message || 'PowerShell failed').trim()));
        resolve(String(stdout || '').replace(/^\uFEFF/, '').trim());
      });
  });
}

async function listPrinters() {
  if (process.platform !== 'win32') return [];
  const script =
    '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); ' +
    '$items = @(Get-CimInstance Win32_Printer | Select-Object Name, Default, WorkOffline, PrinterStatus, DriverName); ' +
    'if ($items.Count -eq 0) { "[]" } else { ConvertTo-Json -InputObject $items -Depth 4 -Compress }';
  try {
    const raw = await runPowerShell(script);
    const parsed = raw ? JSON.parse(raw) : [];
    return (Array.isArray(parsed) ? parsed : [parsed])
      .filter((i) => i && i.Name)
      .map((i) => ({
        name: String(i.Name), driver: String(i.DriverName || ''),
        offline: i.WorkOffline === true || [7, 11, 21].includes(Number(i.PrinterStatus)),
        statusLabel: String(i.PrinterStatus || ''), isDefault: i.Default === true,
        isColor: /color|colour/i.test(String(i.Name)),
      }));
  } catch { return []; }
}

async function api(p, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${SERVER}${p}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try { json = text ? JSON.parse(text) : {}; } catch { /* ignore */ }
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
  return json;
}

async function spoolToPrinter(file, job) {
  const pdfToPrinter = (await import('pdf-to-printer')).default;
  const print = pdfToPrinter?.print || pdfToPrinter?.default?.print;
  const options = {
    printer: job.printerName,
    copies: job.copies > 1 ? job.copies : undefined,
    monochrome: job.colorMode !== 'color',
    side: job.duplex ? 'duplexlong' : 'simplex',
    scale: job.orderType === 'pdf' ? 'fit' : 'noscale',
    silent: true,
    paperSize: job.sheetPaper === 'A4' && ['PASSPORT', 'STAMP'].includes(job.paperSize)
      ? 'A4'
      : ({ A4: 'A4', A3: 'A3', '4R': '4x6', '5R': '5x7', '6R': '6x8', '8R': '8x10', PASSPORT: '4x6', STAMP: '4x6' }[job.paperSize] || 'A4'),
  };
  if (job.pageRange) options.pages = String(job.pageRange).replace(/\s+/g, '');
  await print(file, options);
}

async function main() {
  let token = args.token ? String(args.token) : '';
  if (!token) {
    const code = args.code ? String(args.code) : '';
    if (!code) {
      console.error('Pairing code din: node agent/printkori-agent.mjs --server http://localhost:8787 --code 123456');
      process.exit(1);
    }
    const printers = await listPrinters();
    const result = await api('/api/agent/pair', {
      method: 'POST',
      body: { code, deviceName: os.hostname(), printers },
    });
    token = result.deviceToken;
    console.log(`Paired. Device token: ${token}`);
    console.log('Eta dashboard er Devices page e save kore rakhun (production agent auto-save korbe).');
    try {
      const summary = await api('/api/agent/devices', { token });
      console.log(`Devices: total ${summary.totalDevices} · online ${summary.onlineDevices} · enabled printers ${summary.enabledPrinters}`);
      for (const d of summary.devices || []) {
        console.log(`  - ${d.name}${d.isSelf ? ' (this computer)' : ''}: ${d.online ? 'online' : 'offline'} · printers ${d.printers.filter((p) => p.enabled).length}/${d.printers.length} ON`);
      }
    } catch { /* summary is best-effort */ }
  }
  console.log(`PrintKori agent running. Server: ${SERVER}  Dry-run: ${DRY_RUN}`);
  console.log('Stop korte Ctrl+C chapen.\n');

  for (;;) {
    try {
      const printers = await listPrinters();
      await api('/api/agent/heartbeat', { method: 'POST', token, body: { printers } }).catch(() => {});
      const { job } = await api('/api/agent/jobs/next', { token });
      if (!job) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        continue;
      }
      console.log(`[#${job.token}] ${job.fileName} → ${job.printerName} (${job.pages}p x${job.copies})`);
      const tmpDir = path.join(os.tmpdir(), 'printkori-agent');
      await fs.mkdir(tmpDir, { recursive: true });
      const tmpFile = path.join(tmpDir, `job-${job.id}.pdf`);
      try {
        const res = await fetch(`${SERVER}${job.downloadUrl}`, { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) throw new Error(`File download failed (${res.status})`);
        await fs.writeFile(tmpFile, Buffer.from(await res.arrayBuffer()));
        if (!DRY_RUN) await spoolToPrinter(tmpFile, job);
        await api(`/api/agent/jobs/${job.id}/ack`, { method: 'POST', token, body: { status: 'printed' } });
        console.log(`[#${job.token}] Printed ${DRY_RUN ? '(dry-run)' : ''} ✓`);
      } catch (e) {
        console.error(`[#${job.token}] Print failed: ${e.message}`);
        await api(`/api/agent/jobs/${job.id}/ack`, { method: 'POST', token, body: { status: 'failed', error: e.message, retry: false } }).catch(() => {});
      } finally {
        await fs.unlink(tmpFile).catch(() => {});
      }
    } catch (e) {
      console.error('Agent loop error:', e.message);
      await new Promise((r) => setTimeout(r, POLL_MS * 2));
    }
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
