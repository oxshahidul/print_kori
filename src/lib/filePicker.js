// Folder picker helpers.
//
// Embedded browsers (e.g. the desktop app webview) sometimes open the classic
// <input type="file"> dialog behind the app window — it only shows as a taskbar
// icon and has to be clicked there first. The File System Access picker
// (showOpenFilePicker) is shown by Chromium as a modal attached to the page
// window, so it opens in front. Where it is unavailable (Firefox, Safari,
// non-secure LAN origins) we fall back to focusing the window and clicking the
// real input, whose onChange handlers stay wired as before.

export const PICKER_TYPES = {
  pdfWord: [
    {
      description: 'PDF or Word document',
      accept: {
        'application/pdf': ['.pdf'],
        'application/msword': ['.doc'],
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      },
    },
  ],
  imageJpgPng: [
    {
      description: 'JPEG or PNG image',
      accept: { 'image/jpeg': ['.jpg', '.jpeg'], 'image/png': ['.png'] },
    },
  ],
  imageAny: [
    {
      description: 'Image',
      accept: {
        'image/jpeg': ['.jpg', '.jpeg'],
        'image/png': ['.png'],
        'image/webp': ['.webp'],
        'image/gif': ['.gif'],
        'image/bmp': ['.bmp'],
        'image/svg+xml': ['.svg'],
        'image/avif': ['.avif'],
      },
    },
  ],
};

export function focusPageWindow() {
  try {
    window.focus();
  } catch {
    /* window may not be focusable from the page — picker fallback still runs */
  }
}

// Returns File[] when the FS picker handled it ([] = user cancelled, do not
// fall back), or null when unavailable/unsupported (caller should use input).
export async function pickFilesFS({ multiple = false, types } = {}) {
  if (
    typeof window === 'undefined' ||
    !window.isSecureContext ||
    typeof window.showOpenFilePicker !== 'function'
  ) {
    return null;
  }
  try {
    const handles = await window.showOpenFilePicker({
      multiple,
      ...(types ? { types } : {}),
    });
    return await Promise.all(handles.map((handle) => handle.getFile()));
  } catch (error) {
    if (error && error.name === 'AbortError') return [];
    return null;
  }
}

// Try the in-front FS picker first; on success hand files to onFiles, otherwise
// focus the page window and click the real <input type="file"> (its onChange
// then delivers the files through the existing handlers).
export async function openPicker({ input, multiple = false, types, onFiles } = {}) {
  const files = await pickFilesFS({ multiple, types });
  if (files) {
    if (files.length && onFiles) onFiles(files);
    return;
  }
  focusPageWindow();
  await new Promise((resolve) => setTimeout(resolve, 60));
  input?.click();
}

export function pickerKeyDown(run) {
  return (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      run();
    }
  };
}
