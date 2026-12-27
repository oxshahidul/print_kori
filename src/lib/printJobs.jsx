import CertificateArtwork from '../components/CertificateArtwork';
import PhotoSheet from '../components/PhotoSheet';
import { getCertificatePageSpec } from './certificates';
import { blobToDataUrl } from './format';
import { renderPdfPagesToDataUrls } from './pdf';
import {
  PAPER_SIZES,
  getOrderCategory,
  photoSheetCounts,
  resolvePhotoProduct,
} from './print';
import { renderEditedPhoto } from './photoEditor';
import { isMixedPhotoOrder, normalizeMixSlot, orderMixItems } from './mixPhoto';

function clampCopies(value, max = 999) {
  return Math.min(max, Math.max(1, Math.floor(Number(value) || 1)));
}

function pageStyle(widthMm, heightMm) {
  return {
    width: `${widthMm}mm`,
    height: `${heightMm}mm`,
    overflow: 'hidden',
    backgroundColor: '#ffffff',
  };
}

/**
 * Prepares a PDF or image document for direct printing: selected pages are
 * rendered once, then repeated for each copy in collated order.
 */
export async function buildDocumentPrintJob({ doc, options }) {
  if (!doc?.blob) throw new Error('The original document is not available for printing.');

  const paperSize = PAPER_SIZES[options?.paperSize] ? options.paperSize : 'A4';
  const paper = PAPER_SIZES[paperSize];
  const targetWidth = Math.max(900, Math.round((paper.widthMm / 25.4) * 150));
  const colorMode = options?.colorMode === 'color' ? 'color' : 'bw';
  const totalPages = Math.max(1, Number(doc.pages) || 1);
  const copies = clampCopies(options?.copies);
  const requested = Array.isArray(options?.selectedPages) && options.selectedPages.length
    ? options.selectedPages
    : Array.from({ length: totalPages }, (_, index) => index + 1);
  const pages = [...new Set(requested)]
    .map((page) => Number(page))
    .filter((page) => Number.isInteger(page) && page >= 1 && page <= totalPages)
    .sort((a, b) => a - b);

  if (!pages.length) throw new Error('There are no valid pages selected for printing.');

  let sources;
  if (doc.kind === 'pdf') {
    sources = await renderPdfPagesToDataUrls(doc.blob, pages, {
      targetWidth,
      quality: 0.92,
      maxScale: 3.2,
    });
  } else {
    const dataUrl = await blobToDataUrl(doc.blob);
    sources = pages.map(() => dataUrl);
  }

  const grayscale = colorMode === 'bw';
  const printPages = [];
  for (let copy = 1; copy <= copies; copy += 1) {
    pages.forEach((pageNumber, index) => {
      printPages.push({
        key: `copy-${copy}-page-${pageNumber}-${index}`,
        src: sources[index],
        pageNumber,
        copy,
      });
    });
  }

  const element = (
    <div className="print-document">
      {printPages.map((item) => (
        <div key={item.key} className="print-page" style={pageStyle(paper.widthMm, paper.heightMm)}>
          <img
            src={item.src}
            alt=""
            draggable={false}
            style={{
              display: 'block',
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              filter: grayscale ? 'grayscale(1)' : 'none',
              printColorAdjust: 'exact',
              WebkitPrintColorAdjust: 'exact',
            }}
          />
        </div>
      ))}
    </div>
  );

  return {
    element,
    pageCss: `@page { size: ${paper.widthMm}mm ${paper.heightMm}mm; margin: 0; }`,
    pageCount: printPages.length,
    copies,
    paperSize,
    paperTarget: paperSize.toLowerCase(),
    pageWidthMm: paper.widthMm,
    pageHeightMm: paper.heightMm,
    colorMode,
    category: 'document',
    title: doc.name,
  };
}

/**
 * Prepares press photo sheets for direct printing at their true paper sizes.
 * Supports built-in and custom sizes, manual 1/2/3… piece quantities, partial
 * last sheets, geometry edits (rotate/flip) and high-resolution tone edits.
 */
export async function buildPhotoPrintJob({
  blob,
  productKey,
  copies = 1,
  perSheet,
  pieces,
  sheetKey,
  customWidthMm,
  customHeightMm,
  zoom = 1,
  posX = 50,
  posY = 50,
  colorMode = 'color',
  guides = true,
  rotation = 0,
  flipH = false,
  flipV = false,
  brightness = 100,
  contrast = 100,
  saturation = 100,
  filter = 'original',
}) {
  if (!blob) throw new Error('Choose or upload a photo first.');
  const options = {
    perSheet,
    pieces,
    copies,
    sheetKey,
    customWidthMm,
    customHeightMm,
  };
  const product = resolvePhotoProduct(productKey, options);
  if (product.valid === false) {
    throw new Error(product.invalidReason || 'Adjust this custom photo size so it fits the sheet.');
  }
  const sheetCounts = photoSheetCounts(product, options);
  const safeColorMode = colorMode === 'bw' ? 'bw' : 'color';
  const safeGuides = Boolean(guides && product.maxPerSheet > 1);
  const edited = await renderEditedPhoto(
    blob,
    { rotation, flipH, flipV, brightness, contrast, saturation, filter },
    safeColorMode,
  );
  const src = await blobToDataUrl(edited.blob);
  const totalPhotos = sheetCounts.reduce((sum, count) => sum + count, 0);
  const lastSheet = sheetCounts[sheetCounts.length - 1] || 0;
  const safeZoom = Math.min(4, Math.max(0.8, Number(zoom) || 1));
  const safeX = Math.min(100, Math.max(0, Number(posX)));
  const safeY = Math.min(100, Math.max(0, Number(posY)));

  const element = (
    <div className="print-photos">
      {sheetCounts.map((count, index) => (
        <div
          key={`photo-sheet-${index + 1}`}
          className="print-page"
          data-photo-sheet={index + 1}
          style={pageStyle(product.sheetWidthMm, product.sheetHeightMm)}
        >
          <PhotoSheet
            src={src}
            product={product}
            count={count}
            zoom={safeZoom}
            posX={safeX}
            posY={safeY}
            colorMode={safeColorMode}
            guides={safeGuides}
            imageFilter="none"
            mode="print"
          />
        </div>
      ))}
    </div>
  );

  return {
    element,
    pageCss: `@page { size: ${product.sheetWidthMm}mm ${product.sheetHeightMm}mm; margin: 0; }`,
    pageCount: sheetCounts.length,
    copies: sheetCounts.length,
    product,
    sheetCounts,
    totalPhotos,
    lastSheet,
    perSheet: product.perSheet,
    maxPerSheet: product.maxPerSheet,
    paperTarget: product.sheetKey || product.key || 'r4',
    pageWidthMm: product.sheetWidthMm,
    pageHeightMm: product.sheetHeightMm,
    colorMode: safeColorMode,
    category: 'photo',
    title: `${product.label}${product.perSheet > 1 ? ` · ${product.perSheet} photos/sheet` : ''}`,
    edits: {
      rotation,
      flipH,
      flipV,
      brightness,
      contrast,
      saturation,
      filter,
      colorMode: safeColorMode,
    },
  };
}

/**
 * Prepares a mixed group-photo sheet: different people/photos on the same
 * sheet, each with its own framing, rotation, flips and tone adjustments.
 * Each entry is `{ photoId, photoName, blob, count, zoom, posX, posY, ...edits }`
 * where `count` is how many times that photo appears on every sheet.
 */
export async function buildMixPhotoPrintJob({
  items,
  productKey = 'passport',
  copies = 1,
  sheetKey,
  customWidthMm,
  customHeightMm,
  colorMode = 'color',
  guides = true,
}) {
  const safeColorMode = colorMode === 'bw' ? 'bw' : 'color';
  const product = resolvePhotoProduct(productKey, {
    sheetKey,
    customWidthMm,
    customHeightMm,
  });
  if (product.valid === false) {
    throw new Error(product.invalidReason || 'Adjust this custom photo size so it fits the sheet.');
  }

  const sourceItems = (Array.isArray(items) ? items : []).map((item) => ({
    ...normalizeMixSlot(item),
    blob: item?.blob || null,
  }));
  if (!sourceItems.length) throw new Error('Add at least one person or photo to the mixed sheet first.');
  if (sourceItems.some((item) => !item.blob)) {
    throw new Error(
      'One or more original photos for this mixed sheet are missing. Choose the photo again or upload it to the library.',
    );
  }
  const perSheet = sourceItems.reduce((sum, item) => sum + item.count, 0);
  if (sourceItems.length > product.maxPerSheet || perSheet > product.maxPerSheet) {
    throw new Error(
      `${product.maxPerSheet} photo${product.maxPerSheet === 1 ? '' : 's'} fit on one ${
        product.paperLabel || 'sheet'
      }. Reduce the people or copies on each sheet to ${product.maxPerSheet} or choose a larger sheet.`,
    );
  }

  const sheets = clampCopies(copies);
  const sheetItems = [];
  for (let index = 0; index < sourceItems.length; index += 1) {
    const item = sourceItems[index];
    const edited = await renderEditedPhoto(
      item.blob,
      {
        rotation: item.rotation,
        flipH: item.flipH,
        flipV: item.flipV,
        brightness: item.brightness,
        contrast: item.contrast,
        saturation: item.saturation,
        filter: item.filter,
      },
      safeColorMode,
    );
    const src = await blobToDataUrl(edited.blob);
    for (let copyIndex = 0; copyIndex < item.count; copyIndex += 1) {
      sheetItems.push({
        key: `mix-${index}-${copyIndex}`,
        photoId: item.photoId,
        src,
        zoom: item.zoom,
        posX: item.posX,
        posY: item.posY,
        filter: 'none',
        alt: `${item.photoName || 'Photo'} copy ${copyIndex + 1} on the group sheet`,
      });
    }
  }

  const safeGuides = Boolean(guides && sheetItems.length > 1);
  const element = (
    <div className="print-photos">
      {Array.from({ length: sheets }, (_, index) => (
        <div
          key={`mixed-photo-sheet-${index + 1}`}
          className="print-page"
          data-photo-sheet={index + 1}
          style={pageStyle(product.sheetWidthMm, product.sheetHeightMm)}
        >
          <PhotoSheet
            items={sheetItems}
            product={product}
            count={sheetItems.length}
            colorMode={safeColorMode}
            guides={safeGuides}
            imageFilter="none"
            mode="print"
          />
        </div>
      ))}
    </div>
  );

  const totalPhotos = perSheet * sheets;
  return {
    element,
    pageCss: `@page { size: ${product.sheetWidthMm}mm ${product.sheetHeightMm}mm; margin: 0; }`,
    pageCount: sheets,
    copies: sheets,
    product,
    sheetCounts: Array.from({ length: sheets }, () => perSheet),
    totalPhotos,
    lastSheet: perSheet,
    perSheet,
    maxPerSheet: product.maxPerSheet,
    mixed: true,
    mixCount: sourceItems.length,
    paperTarget: product.sheetKey || product.key || 'r4',
    pageWidthMm: product.sheetWidthMm,
    pageHeightMm: product.sheetHeightMm,
    colorMode: safeColorMode,
    category: 'photo',
    title: `Mixed photo sheet · ${sourceItems.length} people/photos · ${perSheet} per sheet`,
  };
}

/**
 * Prepares certificate pages for direct printing at A4/A3 landscape or portrait.
 */
export function buildCertificatePrintJob({
  certificate,
  paperSize = 'A4',
  orientation = 'landscape',
  colorMode = 'color',
  copies = 1,
}) {
  const spec = getCertificatePageSpec(paperSize, orientation);
  const safeCopies = clampCopies(copies);

  const element = (
    <div className="print-certificates">
      {Array.from({ length: safeCopies }, (_, index) => (
        <div
          key={`certificate-${index + 1}`}
          className="print-page"
          style={pageStyle(spec.widthMm, spec.heightMm)}
        >
          <CertificateArtwork
            certificate={certificate}
            orientation={spec.orientation}
            unit={`${spec.unitMm}mm`}
            colorMode={colorMode}
          />
        </div>
      ))}
    </div>
  );

  return {
    element,
    pageCss: spec.pageCss,
    pageCount: safeCopies,
    copies: safeCopies,
    spec,
    paperTarget: spec.paperSize.toLowerCase(),
    pageWidthMm: spec.widthMm,
    pageHeightMm: spec.heightMm,
    colorMode,
    category: 'certificate',
    title: certificate?.title || 'Certificate',
  };
}

/**
 * Rebuilds the print job for any saved order (document, photo or certificate).
 * Used by the "Print now" action in order details.
 */
export async function buildOrderPrintJob({ order, doc = null, photo = null, photos = [] }) {
  const category = getOrderCategory(order);
  const options = order?.options || {};

  if (category === 'photo' && isMixedPhotoOrder(order)) {
    const library = Array.isArray(photos) ? photos : [];
    const blobFor = (photoId) => {
      if (photo?.id === photoId && photo?.blob) return photo.blob;
      return library.find((item) => item.id === photoId)?.blob || null;
    };
    const items = orderMixItems(order).map((slot) => ({
      ...slot,
      blob: blobFor(slot.photoId),
    }));
    if (!items.length || items.some((item) => !item.blob)) {
      throw new Error(
        'Some original photos for this mixed sheet are no longer in your photo library, so this order cannot be printed again.',
      );
    }
    return buildMixPhotoPrintJob({
      items,
      productKey: options.productKey,
      copies: options.copies || order.pricing?.copies || 1,
      sheetKey: options.sheetKey,
      customWidthMm: options.customWidthMm,
      customHeightMm: options.customHeightMm,
      colorMode: options.colorMode || 'color',
      guides: options.guides ?? true,
    });
  }

  if (category === 'photo') {
    if (!photo?.blob) {
      throw new Error('The original photo is no longer in your photo library, so this order cannot be printed again.');
    }
    return buildPhotoPrintJob({
      blob: photo.blob,
      productKey: options.productKey,
      copies: options.copies || order.pricing?.copies || 1,
      perSheet: options.perSheet,
      pieces: options.pieces,
      sheetKey: options.sheetKey,
      customWidthMm: options.customWidthMm,
      customHeightMm: options.customHeightMm,
      zoom: options.zoom ?? 1,
      posX: options.posX ?? 50,
      posY: options.posY ?? 50,
      colorMode: options.colorMode || 'color',
      guides: options.guides ?? true,
      rotation: options.rotation ?? 0,
      flipH: Boolean(options.flipH),
      flipV: Boolean(options.flipV),
      brightness: options.brightness ?? 100,
      contrast: options.contrast ?? 100,
      saturation: options.saturation ?? 100,
      filter: options.filter || 'original',
    });
  }

  if (category === 'certificate') {
    if (!order.certificate) throw new Error('This certificate order has no certificate design saved.');
    return buildCertificatePrintJob({
      certificate: order.certificate,
      paperSize: options.paperSize,
      orientation: options.orientation,
      colorMode: options.colorMode,
      copies: options.copies || 1,
    });
  }

  if (!doc?.blob) {
    throw new Error('The original document is no longer in your library, so this order cannot be printed again.');
  }

  return buildDocumentPrintJob({
    doc,
    options: {
      paperSize: options.paperSize,
      colorMode: options.colorMode,
      copies: options.copies,
      selectedPages: options.selectedPages,
    },
  });
}
