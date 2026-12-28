import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import pdfToPrinter from 'pdf-to-printer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DRY_RUN = Boolean(process.env.PRINTKORI_DRY_RUN);
const POLL_MS = 3000;

let win = null;
let config = { server: process.env.PRINTKORI_SERVER || 'http://localhost:8787', deviceToken: '', deviceId: '' };
let loopTimer = null;
let loopRunning = false;

function configPath() {
  return path.join(app.getPath('userData'), 'printkori-agent-config.json');
}
async function loadConfig() {
  try {
    const raw = await fs.readFile(configPath(), 'utf8');
    config = { ...config, ...JSON.parse(raw) };
  } catch { /* first run */ }
}
async function saveConfig() {
  await fs.mkdir(path.dirname(configPath()), { recursive: true });
  await fs.writeFile(configPath(), JSON.stringify(config, null, 2));
}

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

async function api(p, { method = 'GET', body } = {}) {
  const res = await fetch(`${config.server}${p}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(config.deviceToken ? { Authorization: `Bearer ${config.deviceToken}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try { json = text ? JSON.parse(text) : {}; } catch { /* ignore */ }
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
  return json;
}

async function fetchSummary() {
  if (!config.deviceToken) return null;
  try { return await api('/api/agent/devices'); } catch { return null; }
}

function dashboardUrl() {
  try {
    const u = new URL(config.server);
    if (u.port === '8787') u.port = '5173';
    return `${u.origin}/dashboard`;
  } catch {
    return `${config.server}/dashboard`;
  }
}

function sendState(extra = {}) {
  if (!win) return;
  win.webContents.send('agent:state', {
    paired: Boolean(config.deviceToken),
    server: config.server,
    dryRun: DRY_RUN,
    ...extra,
  });
}

async function spoolToPrinter(file, job) {
  const print = pdfToPrinter?.print || pdfToPrinter?.default?.print;
  const paperSize = job.sheetPaper === 'A4' && ['PASSPORT', 'STAMP'].includes(job.paperSize)
    ? 'A4'
    : ({ A4: 'A4', A3: 'A3', '4R': '4x6', '5R': '5x7', '6R': '6x8', '8R': '8x10', PASSPORT: '4x6', STAMP: '4x6' }[job.paperSize] || 'A4');
  const options = {
    printer: job.printerName,
    copies: job.copies > 1 ? job.copies : undefined,
    monochrome: job.colorMode !== 'color',
    side: job.duplex ? 'duplexlong' : 'simplex',
    scale: job.orderType === 'pdf' ? 'fit' : 'noscale',
    silent: true,
    paperSize,
  };
  if (job.pageRange) options.pages = String(job.pageRange).replace(/\s+/g, '');
  await print(file, options);
}

async function loopTick() {
  if (loopRunning || !config.deviceToken) return;
  loopRunning = true;
  try {
    const printers = await listPrinters();
    await api('/api/agent/heartbeat', { method: 'POST', body: { printers } }).catch(() => {});
    const summary = await fetchSummary();
    sendState({ summary });
    const { job } = await api('/api/agent/jobs/next').catch(() => ({ job: null }));
    if (!job) return;

    const downloadUrl = job.downloadToken
      ? `${config.server}/download/${job.token}/${job.downloadToken}`
      : `${config.server}${job.downloadUrl}`;
    let qrDataUrl = '';
    try { qrDataUrl = await QRCode.toDataURL(downloadUrl, { width: 360, margin: 1 }); } catch { /* QR optional */ }
    win?.webContents.send('agent:job', { job, qrDataUrl, downloadUrl });

    const tmpDir = path.join(os.tmpdir(), 'printkori-agent');
    await fs.mkdir(tmpDir, { recursive: true });
    const tmpFile = path.join(tmpDir, `job-${job.id}.pdf`);
    try {
      const res = await fetch(`${config.server}${job.downloadUrl}`, {
        headers: { Authorization: `Bearer ${config.deviceToken}` },
      });
      if (!res.ok) throw new Error(`File download failed (${res.status})`);
      await fs.writeFile(tmpFile, Buffer.from(await res.arrayBuffer()));
      if (!DRY_RUN) await spoolToPrinter(tmpFile, job);
      await api(`/api/agent/jobs/${job.id}/ack`, { method: 'POST', body: { status: 'printed' } });
      win?.webContents.send('agent:jobDone', { token: job.token, status: 'printed' });
    } catch (e) {
      win?.webContents.send('agent:error', `#${job.token}: ${e.message}`);
      await api(`/api/agent/jobs/${job.id}/ack`, { method: 'POST', body: { status: 'failed', error: e.message, retry: false } }).catch(() => {});
      win?.webContents.send('agent:jobDone', { token: job.token, status: 'failed' });
    } finally {
      await fs.unlink(tmpFile).catch(() => {});
    }
    sendState({ summary: await fetchSummary() });
  } catch (e) {
    win?.webContents.send('agent:error', e.message);
  } finally {
    loopRunning = false;
  }
}

function startLoop() {
  stopLoop();
  loopTimer = setInterval(() => { loopTick().catch(() => {}); }, POLL_MS);
  loopTick().catch(() => {});
}
function stopLoop() {
  if (loopTimer) clearInterval(loopTimer);
  loopTimer = null;
}

function createWindow() {
  win = new BrowserWindow({
    width: 460,
    height: 660,
    minWidth: 400,
    minHeight: 540,
    title: 'PrintKori Agent',
    backgroundColor: '#f4faf7',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.on('closed', () => { win = null; });
}

app.whenReady().then(async () => {
  await loadConfig();
  createWindow();
  if (config.deviceToken) {
    startLoop();
    const summary = await fetchSummary();
    sendState({ summary });
  }
});

app.on('window-all-closed', () => {
  stopLoop();
  app.quit();
});

ipcMain.handle('agent:pair', async (_event, { code, server }) => {
  const cleanServer = String(server || '').trim().replace(/\/$/, '');
  if (cleanServer) config.server = cleanServer;
  const printers = await listPrinters();
  const result = await api('/api/agent/pair', {
    method: 'POST',
    body: { code: String(code || '').trim(), deviceName: os.hostname(), printers },
  });
  config.deviceToken = result.deviceToken;
  config.deviceId = result.device?.id || '';
  await saveConfig();
  startLoop();
  const summary = await fetchSummary();
  sendState({ summary });
  return { ok: true, summary };
});

ipcMain.handle('agent:getState', async () => {
  const summary = await fetchSummary();
  return { paired: Boolean(config.deviceToken), server: config.server, dryRun: DRY_RUN, summary };
});

ipcMain.handle('agent:openDashboard', async () => {
  await shell.openExternal(dashboardUrl());
  return dashboardUrl();
});

ipcMain.handle('agent:disconnect', async () => {
  stopLoop();
  config.deviceToken = '';
  config.deviceId = '';
  await saveConfig();
  sendState({ summary: null });
  return { ok: true };
});
