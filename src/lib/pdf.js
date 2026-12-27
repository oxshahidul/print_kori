import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { dataUrlToBlob } from './format';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export function describePdfError(error) {
  const name = error?.name || '';
  if (name === 'PasswordException') {
    return 'This PDF is password-protected. Please remove the password and upload it again.';
  }
  if (name === 'InvalidPDFException') {
    return 'This file is not a valid PDF or it is damaged.';
  }
  return 'Could not read this PDF. The file may be damaged or unsupported.';
}

/**
 * Validate a PDF and return its real page count using pdf.js.
 */
export async function getPdfPageCount(blob) {
  if (!blob) throw new Error('Missing PDF file.');
  const buffer = await blob.arrayBuffer();
  const loadingTask = getDocument({ data: new Uint8Array(buffer) });
  try {
    const pdf = await loadingTask.promise;
    const count = pdf.numPages;
    await pdf.destroy();
    return count;
  } catch (error) {
    try {
      await loadingTask.destroy();
    } catch {
      // Ignore cleanup errors.
    }
    throw error;
  }
}

/**
 * Try to decode an image so broken or disguised files are rejected on upload.
 * Resolves with the natural pixel dimensions when the image is valid.
 */
export function validateImageBlob(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      } else {
        reject(new Error('Image has no readable dimensions.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image could not be decoded.'));
    };
    img.src = url;
  });
}

/**
 * Rasterise selected PDF pages to JPEG data URLs so the browser can print them
 * directly from the website with our own paged layout (copies, B&W, A4/A3).
 */
export async function renderPdfPagesToDataUrls(
  blob,
  pages = [],
  { targetWidth = 1240, quality = 0.92, maxScale = 3.2 } = {},
) {
  if (!blob) throw new Error('The PDF file is missing.');
  if (!pages.length) throw new Error('Choose at least one page to print.');

  const buffer = await blob.arrayBuffer();
  const loadingTask = getDocument({ data: new Uint8Array(buffer) });
  let pdf;
  try {
    pdf = await loadingTask.promise;
    const images = [];
    for (const pageNumber of pages) {
      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(maxScale, Math.max(0.5, targetWidth / baseViewport.width));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('This browser cannot prepare pages for printing.');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      // Use print intent: it rasterises the print version of the page and does
      // not depend on requestAnimationFrame (which pauses in hidden tabs).
      await page.render({ canvasContext: context, viewport, intent: 'print' }).promise;
      images.push(canvas.toDataURL('image/jpeg', quality));
    }
    return images;
  } catch (error) {
    if (error?.message?.includes('page')) throw error;
    throw new Error(describePdfError(error));
  } finally {
    try {
      if (pdf) await pdf.destroy();
      else await loadingTask.destroy();
    } catch {
      // Ignore cleanup errors.
    }
  }
}

/**
 * Rasterise one PDF page into an image Blob for the visual editor.
 */
export async function renderPdfPageToBlob(blob, pageNumber = 1, options = {}) {
  const [dataUrl] = await renderPdfPagesToDataUrls(blob, [pageNumber], options);
  return dataUrlToBlob(dataUrl);
}
