// Exact Word (.doc/.docx) -> PDF conversion, iLovePDF-style but self-hosted:
// the uploaded file is converted on this server with a real Word layout engine
// (LibreOffice headless, or desktop Microsoft Word via COM on Windows), so the
// PDF keeps the original formatting instead of being re-flowed in the browser.
// Production (Linux server): install LibreOffice (`apt install libreoffice-writer`)
// and this path is used automatically; SOFFICE_PATH overrides the binary name.
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const TIMEOUT_MS = 180000;

export function wordFileKind(buffer) {
  if (buffer.length > 4 && buffer[0] === 0x50 && buffer[1] === 0x4b) return 'docx'; // PK zip
  if (
    buffer.length > 8 &&
    buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0
  ) return 'doc'; // OLE compound (legacy Word)
  return null;
}

async function withTempDir(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'printkori-word-'));
  try {
    return await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

async function convertWithSoffice(buffer, ext) {
  const soffice = process.env.SOFFICE_PATH || 'soffice';
  return withTempDir(async (dir) => {
    const input = path.join(dir, `input.${ext}`);
    await fs.writeFile(input, buffer);
    // Unique profile dir per conversion avoids LibreOffice profile-lock clashes.
    // Note: the bootstrap flag is single-dash `-env:` (LibreOffice rejects `--env:`).
    const profilePath = path.join(dir, 'profile').replace(/\\/g, '/');
    const profile = process.platform === 'win32' ? `file:///${profilePath}` : `file://${profilePath}`;
    await execFileAsync(
      soffice,
      ['--headless', '--norestore', `-env:UserInstallation=${profile}`, '--convert-to', 'pdf', '--outdir', dir, input],
      { timeout: TIMEOUT_MS, windowsHide: true },
    );
    const pdf = await fs.readFile(path.join(dir, `input.pdf`));
    return { pdf, converter: 'libreoffice' };
  });
}

// Desktop Word is single-instance COM — serialize conversions through a queue.
let mutex = Promise.resolve();
function withMutex(fn) {
  const run = mutex.then(fn, fn);
  mutex = run.catch(() => {});
  return run;
}

async function convertWithWord(buffer, ext) {
  return withMutex(() => withTempDir(async (dir) => {
    const input = path.join(dir, `input.${ext}`);
    const output = path.join(dir, 'output.pdf');
    await fs.writeFile(input, buffer);
    const script = path.join(here, 'convert-word.ps1');
    await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, input, output],
      { timeout: TIMEOUT_MS, windowsHide: true },
    );
    const pdf = await fs.readFile(output);
    return { pdf, converter: 'microsoft-word' };
  }));
}

export async function convertWordToPdf(buffer, ext) {
  const errors = [];
  try {
    return await convertWithSoffice(buffer, ext);
  } catch (e) {
    errors.push(`libreoffice: ${e.message}`);
  }
  if (process.platform === 'win32') {
    try {
      return await convertWithWord(buffer, ext);
    } catch (e) {
      errors.push(`microsoft-word: ${e.message}`);
    }
  }
  const error = new Error('No Word converter available on the server (install LibreOffice or Microsoft Word).');
  error.statusCode = 501;
  error.details = errors;
  throw error;
}
