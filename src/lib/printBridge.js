const BRIDGE = '/__print-bridge';

const UNAVAILABLE_MESSAGE =
  'The local printer bridge is not available on this address. Open the site from the computer using npm run dev or npm run preview (or its LAN link) so the computer can list its printers and print for you.';

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(new Error('Could not read the print file.'));
    reader.readAsDataURL(blob);
  });
}

export async function fetchInstalledPrinters({ refresh = false, signal } = {}) {
  try {
    const response = await fetch(`${BRIDGE}/printers${refresh ? '?refresh=1' : ''}`, {
      cache: 'no-store',
      signal,
    });
    const type = response.headers.get('content-type') || '';
    if (!type.includes('json')) {
      return { ok: false, supported: false, printers: [], error: UNAVAILABLE_MESSAGE };
    }
    const data = await response.json();
    if (!data?.ok) {
      return {
        ok: false,
        supported: Boolean(data?.supported),
        printers: [],
        error: data?.error || 'Could not read the printer list from this computer.',
      };
    }
    return {
      ok: true,
      supported: true,
      printers: Array.isArray(data.printers) ? data.printers : [],
      defaultPrinter: data.defaultPrinter || '',
      scannedAt: data.scannedAt || '',
    };
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    return {
      ok: false,
      supported: false,
      printers: [],
      error: 'Could not reach the local printer bridge. Start the site with npm run dev or npm run preview on the computer and try again.',
    };
  }
}

export async function sendPdfToPrinter({ printer, blob, options, signal }) {
  const data = await blobToBase64(blob);
  let response;
  try {
    response = await fetch(`${BRIDGE}/print`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ printer, data, options }),
      signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error('Could not send the job to the computer. Check that the site is still running on the computer and the phone is on the same Wi-Fi.');
  }
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok || !payload?.ok) {
    throw new Error(
      payload?.error ||
        'The computer could not print this job. Check the selected printer is switched on, online and loaded with paper.',
    );
  }
  return payload;
}

/** Returns the LAN addresses where this computer is serving the site. */
export async function fetchLanUrls({ signal } = {}) {
  try {
    const response = await fetch(`${BRIDGE}/lan-urls`, { cache: 'no-store', signal });
    const type = response.headers.get('content-type') || '';
    if (!type.includes('json')) return { ok: false, urls: [] };
    const data = await response.json();
    return { ok: Boolean(data?.ok), urls: Array.isArray(data?.urls) ? data.urls : [] };
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    return { ok: false, urls: [] };
  }
}
