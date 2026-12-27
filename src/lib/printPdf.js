import { blobToDataUrl } from './format';
import { compressPages, getOrderCategory } from './print';

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The image file could not be loaded for printing.'));
    image.src = src;
  });
}

function orientationFor(widthMm, heightMm) {
  return widthMm >= heightMm ? 'landscape' : 'portrait';
}

async function newPdf(widthMm, heightMm) {
  const { jsPDF } = await import('jspdf');
  return new jsPDF({
    orientation: orientationFor(widthMm, heightMm),
    unit: 'mm',
    format: [widthMm, heightMm],
    compress: true,
  });
}

async function buildImageDocumentPdf({ doc, widthMm, heightMm }) {
  const dataUrl = await blobToDataUrl(doc.blob);
  const image = await loadImage(dataUrl);
  const pdf = await newPdf(widthMm, heightMm);
  const scale = Math.min(widthMm / image.naturalWidth, heightMm / image.naturalHeight);
  const drawWidth = image.naturalWidth * scale;
  const drawHeight = image.naturalHeight * scale;
  const format = doc.mime === 'image/png' || dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
  pdf.addImage(
    dataUrl,
    format,
    (widthMm - drawWidth) / 2,
    (heightMm - drawHeight) / 2,
    drawWidth,
    drawHeight,
    undefined,
    'FAST',
  );
  return pdf.output('blob');
}

async function capturePageAsJpeg(pageEl, widthMm, heightMm) {
  if (!pageEl) throw new Error('The print preview is not ready yet.');
  const { toJpeg } = await import('html-to-image');
  const pixelRatio = Math.max(2, Math.min(3.5, 840 / Math.max(widthMm, heightMm)));
  const width = Math.max(1, Math.round((widthMm * 96) / 25.4));
  const height = Math.max(1, Math.round((heightMm * 96) / 25.4));
  return toJpeg(pageEl, {
    quality: 0.95,
    pixelRatio,
    width,
    height,
    backgroundColor: '#ffffff',
    style: {
      margin: '0',
      boxShadow: 'none',
      transform: 'none',
      zoom: '1',
    },
  });
}

/**
 * Captures every prepared print page at high resolution and packs them into a
 * single exact-size PDF. Used for photo sheets and certificates so partial
 * last sheets and multi-page jobs print exactly as previewed.
 */
async function capturePagesAsPdf(pageEls, widthMm, heightMm) {
  const pages = Array.from(pageEls || []).filter(Boolean);
  if (!pages.length) throw new Error('The print preview is not ready yet.');
  const pdf = await newPdf(widthMm, heightMm);
  for (let index = 0; index < pages.length; index += 1) {
    let jpeg;
    try {
      jpeg = await capturePageAsJpeg(pages[index], widthMm, heightMm);
    } catch (error) {
      const detail = String(error?.message || error || '').slice(0, 160);
      throw new Error(
        `Could not create a high-resolution copy of this page for the computer printer. Try the browser print dialog instead.${
          detail ? ` (${detail})` : ''
        }`,
      );
    }
    if (index > 0) pdf.addPage([widthMm, heightMm], orientationFor(widthMm, heightMm));
    pdf.addImage(jpeg, 'JPEG', 0, 0, widthMm, heightMm, undefined, 'FAST');
  }
  return pdf.output('blob');
}

/**
 * Converts any saved order's print job into a PDF for the local computer
 * printer bridge. PDF documents keep their original vector quality; image
 * documents are placed on the exact paper size; photo sheets and certificates
 * are captured at high resolution from every prepared print sheet.
 */
export async function buildLocalPrinterJob({ order, doc, job, pageEl, pageEls }) {
  const category = job?.category || getOrderCategory(order);
  const options = order?.options || {};
  const widthMm = job?.pageWidthMm || 210;
  const heightMm = job?.pageHeightMm || 297;
  const copies = Math.max(1, Number(job?.copies || options.copies || 1));
  const colorMode = job?.colorMode || options.colorMode || 'color';
  const paperTarget = String(job?.paperTarget || options.paperSize || 'A4').toLowerCase();
  const paper = { widthMm, heightMm, label: job?.paperSize || options.paperSize || '' };

  if (category === 'photo' || category === 'certificate') {
    const elements = pageEls || (pageEl ? [pageEl] : []);
    const pdfBlob = await capturePagesAsPdf(elements, widthMm, heightMm);
    return {
      pdfBlob,
      options: {
        copies: 1,
        monochrome: colorMode === 'bw',
        side: 'simplex',
        scale: 'noscale',
        paperTarget,
        paper,
      },
    };
  }

  if (doc?.kind === 'pdf' && doc?.blob) {
    const totalPages = Math.max(1, Number(doc.pages) || 1);
    const selected =
      Array.isArray(options.selectedPages) && options.selectedPages.length
        ? options.selectedPages
        : Array.from({ length: totalPages }, (_, index) => index + 1);
    const pages = compressPages(selected).replace(/\s+/g, '');
    return {
      pdfBlob: doc.blob,
      options: {
        copies,
        pages,
        monochrome: colorMode === 'bw',
        side: options.doubleSided ? 'duplexlong' : 'simplex',
        scale: 'fit',
        paperTarget,
        paper,
      },
    };
  }

  if (doc?.blob) {
    const pdfBlob = await buildImageDocumentPdf({ doc, widthMm, heightMm });
    return {
      pdfBlob,
      options: {
        copies,
        monochrome: colorMode === 'bw',
        side: options.doubleSided ? 'duplexlong' : 'simplex',
        scale: 'noscale',
        paperTarget,
        paper,
      },
    };
  }

  throw new Error('The original file for this order is not available anymore.');
}
