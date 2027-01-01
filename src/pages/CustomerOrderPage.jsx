import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Award, Camera, Coins, Eye, FileText, FileUp, Image as ImageIcon, Loader2, MapPin, Minus, Phone, Plus, Printer,
} from 'lucide-react';
import CertificateArtwork from '../components/CertificateArtwork';
import ScrollablePdfPreview from '../components/ScrollablePdfPreview';
import { CERTIFICATE_THEME_LIST, getCertificatePageSpec } from '../lib/certificates';
import { cloudApi, fileToBase64, formatTaka } from '../lib/cloudApi';
import { parsePaymentModes } from '../lib/paymentModes';
import { openPicker, pickerKeyDown, PICKER_TYPES } from '../lib/filePicker';

// Photo products: passport/stamp photos repeat on one sheet; the rest are
// single full-size prints. sheetMm is the press sheet, cellMm one photo.
// Stamp uses a 7x3 grid: 5x4 with the 2mm gap is 106mm tall and cannot fit
// the 102mm-high 4R sheet, while 7x3 fits 20 copies (152x79mm block).
const PHOTO_PRODUCTS_UI = [
  { key: 'passport3040', label: 'পাসপোর্ট ৩০×৪০', dim: '30×40 mm · 1.18×1.57 in', kind: 'sheet', backendPaper: 'PASSPORT', rateKey: 'passportSheet', rateKeyA4: 'passportSheetA4', def: 60, defA4: 120, cellMm: [30, 40], sheetMm: [152, 102], cols: 5, rows: 2 },
  { key: 'passport3545', label: 'পাসপোর্ট ৩৫×৪৫', dim: '35×45 mm · 1.38×1.77 in', kind: 'sheet', backendPaper: 'PASSPORT', rateKey: 'passportSheet', rateKeyA4: 'passportSheetA4', def: 60, defA4: 120, cellMm: [35, 45], sheetMm: [152, 102], cols: 4, rows: 2 },
  { key: 'stamp', label: 'স্ট্যাম্প ২০×২৫', dim: '20×25 mm · 0.79×0.98 in', kind: 'sheet', backendPaper: 'STAMP', rateKey: 'stampSheet', rateKeyA4: 'stampSheetA4', def: 50, defA4: 100, cellMm: [20, 25], sheetMm: [152, 102], cols: 7, rows: 3 },
  { key: '4R', label: '4R ছবি', dim: '4×6 in · 102×152 mm', kind: 'single', backendPaper: '4R', rateKey: 'photoR4', def: 15, cellMm: [102, 152], sheetMm: [102, 152], cols: 1, rows: 1 },
  { key: '5R', label: '5R ছবি', dim: '5×7 in · 127×178 mm', kind: 'single', backendPaper: '5R', rateKey: 'photoR5', def: 25, cellMm: [127, 178], sheetMm: [127, 178], cols: 1, rows: 1 },
  { key: '6R', label: '6R ছবি', dim: '6×8 in · 152×203 mm', kind: 'single', backendPaper: '6R', rateKey: 'photoR6', def: 35, cellMm: [152, 203], sheetMm: [152, 203], cols: 1, rows: 1 },
  { key: '8R', label: '8R ছবি', dim: '8×10 in · 203×254 mm', kind: 'single', backendPaper: '8R', rateKey: 'photoR8', def: 60, cellMm: [203, 254], sheetMm: [203, 254], cols: 1, rows: 1 },
  { key: 'A4', label: 'A4 ছবি', dim: '8.27×11.69 in · 210×297 mm', kind: 'single', backendPaper: 'A4', rateKey: 'photoA4', def: 40, cellMm: [210, 297], sheetMm: [210, 297], cols: 1, rows: 1 },
  { key: 'A3', label: 'A3 ছবি', dim: '11.69×16.54 in · 297×420 mm', kind: 'single', backendPaper: 'A3', rateKey: 'photoA3', def: 80, cellMm: [297, 420], sheetMm: [297, 420], cols: 1, rows: 1 },
];

// Gap between photos on the sheet (mm) so copies can be cut apart, plus the
// centred outer margin of the whole grid block on the sheet.
const SHEET_GAP_MM = 2;

// LOCKED A4 portrait sheet - the only A4 sheet size used anywhere in this
// page. Passport 35x45 on it is exactly 6 cols x 6 rows = 36 photos.
const A4_PORTRAIT_MM = [210, 297];

function sheetGrid(product) {
  const [sheetW, sheetH] = product.sheetMm;
  const [cellW, cellH] = product.cellMm;
  // Fit by actual size first (plain floor division), then spread whatever
  // space is left as the gap between copies (capped at SHEET_GAP_MM) so the
  // gap never eats a whole column/row: passport 35x45 on A4 is 6x6 = 36.
  const fitCols = Math.floor(sheetW / cellW);
  const fitRows = Math.floor(sheetH / cellH);
  const cols = Math.max(1, Math.min(product.cols, fitCols));
  const rows = Math.max(1, Math.min(product.rows, fitRows));
  const gapX = cols > 1 ? Math.min(SHEET_GAP_MM, (sheetW - cols * cellW) / (cols - 1)) : 0;
  const gapY = rows > 1 ? Math.min(SHEET_GAP_MM, (sheetH - rows * cellH) / (rows - 1)) : 0;
  const blockW = cols * cellW + (cols - 1) * gapX;
  const blockH = rows * cellH + (rows - 1) * gapY;
  return {
    cols, rows, gapX, gapY, blockW, blockH,
    originX: Math.max(0, (sheetW - blockW) / 2),
    originY: Math.max(0, (sheetH - blockH) / 2),
    max: cols * rows,
  };
}

// Cell rectangles (mm) for a partial sheet, honouring the start position.
function sheetPlacements(product, count, start) {
  const grid = sheetGrid(product);
  const { cols, rows } = grid;
  const [cellW, cellH] = product.cellMm;
  const n = Math.max(1, Math.min(count || 1, grid.max));
  const rowsUsed = Math.ceil(n / cols);
  const blockCols = Math.min(cols, n);
  let startCol = 0;
  let startRow = 0;
  if (start === 'top-centre' || start === 'centre') startCol = Math.floor((cols - blockCols) / 2);
  if (start === 'centre') startRow = Math.floor((rows - rowsUsed) / 2);
  const cells = [];
  const push = (col, row) => cells.push({
    x: grid.originX + col * (cellW + grid.gapX),
    y: grid.originY + row * (cellH + grid.gapY),
    w: cellW,
    h: cellH,
  });
  if (rowsUsed === 1) {
    for (let i = 0; i < n; i += 1) push(startCol + i, startRow);
  } else {
    for (let i = 0; i < n; i += 1) push(i % cols, startRow + Math.floor(i / cols));
  }
  return cells;
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || '').split(',')[1] || '');
    r.onerror = () => reject(new Error('File তৈরি করা যায়নি।'));
    r.readAsDataURL(blob);
  });
}

/* The photo sheet PDF is built on a canvas in the component (it needs the
   loaded image element plus the user's zoom/pan/background choices). */

function Seg({ value, onChange, options }) {
  return (
    <div className="grid auto-cols-fr grid-flow-col rounded-full border border-teal-900/15 bg-slate-50 p-1">
      {options.map(([v, l]) => (
        <button key={v} type="button" onClick={() => onChange(v)}
          className={`rounded-full px-2 py-2 text-[13px] font-extrabold transition ${value === v ? 'bg-teal-700 text-white shadow' : 'text-slate-600 hover:text-teal-800'}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

export default function CustomerOrderPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [shop, setShop] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [type, setType] = useState('pdf');
  const [pdfFile, setPdfFile] = useState(null);
  const [docPrepared, setDocPrepared] = useState(null);
  const [docBusy, setDocBusy] = useState(false);
  const [docError, setDocError] = useState('');
  const [imgFile, setImgFile] = useState(null);
  const [imgPreview, setImgPreview] = useState('');
  const [imgEl, setImgEl] = useState(null);
  const [imgNatural, setImgNatural] = useState(null);
  const imgDragRef = useRef(null);
  const docInputRef = useRef(null);
  const imgInputRef = useRef(null);

  const [doc, setDoc] = useState({ colorMode: 'bw', paperSize: 'A4', copies: 1, duplex: false, pageRange: '' });
  const [img, setImg] = useState({
    // perSheet starts at the full 4R grid for passport3545 (4 cols x 2 rows).
    product: 'passport3545', sheetPaper: '4R', perSheet: 8, sheets: 1, colorMode: 'color',
    zoom: 1, posX: 50, posY: 35, start: 'top-left',
  });
  const [cert, setCert] = useState({
    theme: 'royal', organization: '', title: 'Certificate of Achievement',
    subtitle: 'This certificate is proudly presented to', recipient: '', description: '',
    date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
    signatory: '', signatoryTitle: '', certificateNo: '',
  });
  const [certPaper, setCertPaper] = useState('A4');
  const [certOrient, setCertOrient] = useState('landscape');
  const [certColor, setCertColor] = useState('color');
  const [certCopies, setCertCopies] = useState(1);

  const [shopPrinters, setShopPrinters] = useState([]);
  const [printersLoading, setPrintersLoading] = useState(true);
  const [selectedPrinterId, setSelectedPrinterId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [tranxId, setTranxId] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const certCaptureRef = useRef(null);

  useEffect(() => {
    cloudApi.getPublicShop(slug)
      .then((r) => {
        setShop(r.shop);
        const modes = parsePaymentModes(r.shop.paymentModes ?? r.shop.paymentMode);
        if (modes.includes('bkash_number')) setPaymentMethod('bkash_number');
        else if (modes.includes('bkash_pg')) setPaymentMethod('bkash_pg');
        else setPaymentMethod('cash');
      })
      .catch((e) => setLoadError(e.message));
  }, [slug]);

  useEffect(() => {
    let cancelled = false;
    setPrintersLoading(true);
    cloudApi.getPublicPrinters(slug)
      .then((r) => {
        if (cancelled) return;
        const list = r.printers || [];
        setShopPrinters(list);
        const selectable = list.filter((pr) => pr.online && !pr.offline);
        if (selectable.length === 1) setSelectedPrinterId(selectable[0].id);
      })
      .catch(() => { if (!cancelled) setShopPrinters([]); })
      .finally(() => { if (!cancelled) setPrintersLoading(false); });
    return () => { cancelled = true; };
  }, [slug]);

  const selectablePrinters = shopPrinters.filter((pr) => pr.online && !pr.offline);

  useEffect(() => {
    if (!imgFile) { setImgPreview(''); setImgEl(null); setImgNatural(null); return undefined; }
    const url = URL.createObjectURL(imgFile);
    setImgPreview(url);
    const image = new Image();
    image.onload = () => {
      setImgEl(image);
      setImgNatural({ w: image.naturalWidth, h: image.naturalHeight });
    };
    image.src = url;
    return () => URL.revokeObjectURL(url);
  }, [imgFile]);

  const baseImgProduct = PHOTO_PRODUCTS_UI.find((p) => p.key === img.product) || PHOTO_PRODUCTS_UI[0];
  // Passport/stamp sheets can be laid out on a 4R sheet or a full A4 sheet.
  const imgProduct = baseImgProduct.kind === 'sheet' && img.sheetPaper === 'A4'
    ? { ...baseImgProduct, sheetMm: A4_PORTRAIT_MM, cols: 99, rows: 99, rateKey: baseImgProduct.rateKeyA4, def: baseImgProduct.defA4 }
    : baseImgProduct;
  const imgGrid = sheetGrid(imgProduct);
  const imgCells = sheetPlacements(imgProduct, imgProduct.kind === 'sheet' ? img.perSheet : 1, img.start);

  // Displayed photo size (mm) inside one cell under cover-fit + user zoom.
  const dispMm = (() => {
    if (!imgNatural) return null;
    const [cw, ch] = imgProduct.cellMm;
    const scale = Math.max(cw / imgNatural.w, ch / imgNatural.h) * img.zoom;
    return { w: imgNatural.w * scale, h: imgNatural.h * scale };
  })();

  // Lowest zoom that still shows the whole photo inside the cell (fit),
  // relative to the cover baseline (zoom 1).
  const fitMinZoom = (() => {
    if (!imgNatural) return 0.3;
    const [cw, ch] = imgProduct.cellMm;
    const cover = Math.max(cw / imgNatural.w, ch / imgNatural.h);
    const fit = Math.min(cw / imgNatural.w, ch / imgNatural.h);
    return Math.max(0.15, Math.floor((fit / cover) * 100) / 100);
  })();

  const photoImgStyle = dispMm ? {
    position: 'absolute',
    width: `${(dispMm.w / imgProduct.cellMm[0]) * 100}%`,
    height: 'auto',
    maxWidth: 'none',
    left: `${(((imgProduct.cellMm[0] - dispMm.w) * img.posX) / 100 / imgProduct.cellMm[0]) * 100}%`,
    top: `${(((imgProduct.cellMm[1] - dispMm.h) * img.posY) / 100 / imgProduct.cellMm[1]) * 100}%`,
    pointerEvents: 'none',
    userSelect: 'none',
    filter: img.colorMode === 'bw' ? 'grayscale(1)' : 'none',
  } : { width: '100%', height: '100%', objectFit: 'cover' };

  function onImgFileChange(file) {
    setImgFile(file || null);
    setImg((prev) => ({ ...prev, zoom: 1, posX: 50, posY: 35 }));
  }

  // FS Access picker opens in front of the window (see lib/filePicker.js);
  // the classic input dialog hides behind the app window on the taskbar here.
  function openDocPicker() {
    void openPicker({
      input: docInputRef.current,
      types: PICKER_TYPES.pdfWord,
      onFiles: (files) => onDocFileChange(files[0] || null),
    });
  }

  function openImgPicker() {
    void openPicker({
      input: imgInputRef.current,
      types: PICKER_TYPES.imageAny,
      onFiles: (files) => onImgFileChange(files[0] || null),
    });
  }

  // Exact Word -> PDF on the server (LibreOffice / Microsoft Word engine),
  // iLovePDF-style: the original formatting is preserved instead of being
  // re-flowed in the browser. Falls back to client-side conversion in the
  // caller when the server converter is unavailable.
  async function convertWordExactOnServer(file) {
    const fileBase64 = await fileToBase64(file);
    const res = await fetch('/api/convert/word-to-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileBase64 }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok || !json.pdfBase64) {
      throw new Error(json.error || `Server conversion failed (${res.status})`);
    }
    const binary = atob(json.pdfBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    const ext = (String(file.name || '').match(/\.([^.]+)$/)?.[1] || 'docx').toLowerCase();
    return {
      blob: new Blob([bytes], { type: 'application/pdf' }),
      kind: 'pdf',
      mime: 'application/pdf',
      extension: 'pdf',
      pages: json.pages || 1,
      editableHtml: '',
      editableOrientation: 'portrait',
      convertedFrom: ext.toUpperCase(),
      converter: json.converter || '',
      originalMime: file.type || '',
      originalExtension: ext,
      originalName: file.name,
      originalSize: file.size,
    };
  }

  async function onDocFileChange(file) {
    setPdfFile(file || null);
    setDocPrepared(null);
    setDocError('');
    if (!file) return;
    if (file.size > 30 * 1024 * 1024) { setDocError('File 30 MB এর বড়।'); return; }
    setDocBusy(true);
    try {
      const ext = (String(file.name || '').match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
      let prepared = null;
      if (ext === 'doc' || ext === 'docx') {
        try {
          prepared = await convertWordExactOnServer(file);
        } catch {
          prepared = null; // server converter unavailable -> browser fallback below
        }
      }
      if (!prepared) {
        const { prepareDocumentFile } = await import('../lib/documentConverter');
        prepared = await prepareDocumentFile(file);
      }
      if (!prepared?.blob || prepared.blob.type !== 'application/pdf') {
        throw new Error('এই file থেকে প্রিন্টের PDF তৈরি করা যায়নি।');
      }
      setDocPrepared(prepared);
    } catch (e) {
      setDocError(e?.message || 'File পড়া যায়নি।');
    } finally { setDocBusy(false); }
  }

  function onCellPointerDown(e) {
    if (!imgEl) return;
    e.preventDefault();
    imgDragRef.current = { x: e.clientX, y: e.clientY, posX: img.posX, posY: img.posY };
    const move = (ev) => {
      const start = imgDragRef.current;
      if (!start) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const [cw, ch] = imgProduct.cellMm;
      if (!dispMm || !rect.width) return;
      const clamp = (v) => Math.min(100, Math.max(0, v));
      // offsetMm = (cell - displayed) * pos% — dragging moves the image with the pointer.
      const nextPosX = dispMm.w > cw
        ? clamp(start.posX + (((ev.clientX - start.x) / rect.width) * cw) / (cw - dispMm.w) * 100)
        : start.posX;
      const nextPosY = dispMm.h > ch
        ? clamp(start.posY + (((ev.clientY - start.y) / rect.height) * ch) / (ch - dispMm.h) * 100)
        : start.posY;
      setImg((prev) => ({ ...prev, posX: nextPosX, posY: nextPosY }));
    };
    const up = () => {
      imgDragRef.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  async function buildPhotoSheetPdfBase64() {
    if (!imgEl || !imgNatural) throw new Error('ছবিটি এখনো লোড হয়নি। একটু অপেক্ষা করুন।');
    const [sheetW, sheetH] = imgProduct.sheetMm;
    const [cellW, cellH] = imgProduct.cellMm;
    const PPM = 12; // ~300 dpi
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(sheetW * PPM);
    canvas.height = Math.round(sheetH * PPM);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const scale = Math.max(cellW / imgNatural.w, cellH / imgNatural.h) * img.zoom;
    const dwMm = imgNatural.w * scale;
    const dhMm = imgNatural.h * scale;
    for (const cell of imgCells) {
      const cellX = cell.x;
      const cellY = cell.y;
      ctx.save();
      ctx.beginPath();
      ctx.rect(cellX * PPM, cellY * PPM, cellW * PPM, cellH * PPM);
      ctx.clip();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cellX * PPM, cellY * PPM, cellW * PPM, cellH * PPM);
      if (img.colorMode === 'bw') ctx.filter = 'grayscale(1)';
      const dxMm = cellX + (cellW - dwMm) * (img.posX / 100);
      const dyMm = cellY + (cellH - dhMm) * (img.posY / 100);
      ctx.drawImage(imgEl, dxMm * PPM, dyMm * PPM, dwMm * PPM, dhMm * PPM);
      ctx.restore();
    }
    const { jsPDF } = await import('jspdf');
    const pdf = new jsPDF({
      orientation: sheetW >= sheetH ? 'landscape' : 'portrait',
      unit: 'mm', format: [sheetW, sheetH], compress: true,
    });
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, sheetW, sheetH, undefined, 'FAST');
    return blobToBase64(pdf.output('blob'));
  }

  const estPages = useMemo(() => {
    if (!doc.pageRange) return null;
    let n = 0;
    for (const part of doc.pageRange.split(',')) {
      const m = part.trim().match(/^(\d+)(?:-(\d+))?$/);
      if (m) n += (m[2] ? Number(m[2]) : Number(m[1])) - Number(m[1]) + 1;
    }
    return n || null;
  }, [doc.pageRange]);

  const effectivePages = estPages ?? docPrepared?.pages ?? null;

  const rateForProduct = (product) => Number(shop?.pricing?.[product.rateKey]) || product.def;

  const estimate = useMemo(() => {
    if (!shop) return null;
    const pr = shop.pricing || {};
    if (type === 'image') {
      const rate = rateForProduct(imgProduct);
      const sheets = Math.max(1, Number(img.sheets) || 1);
      return {
        total: rate * sheets,
        label: imgProduct.kind === 'sheet'
          ? `${formatTaka(rate)} × ${sheets} শিট (${img.perSheet}টি করে)`
          : `${formatTaka(rate)} × ${sheets}টি প্রিন্ট`,
      };
    }
    if (type === 'certificate') {
      const rate = certPaper === 'A3' ? (certColor === 'color' ? pr.a3color : pr.a3bw) : (certColor === 'color' ? pr.a4color : pr.a4bw);
      return { total: (Number(rate) || 0) * Number(certCopies || 1), label: `${formatTaka(rate)} × ${certCopies}টি সার্টিফিকেট` };
    }
    if (!effectivePages) return null;
    const rate = doc.paperSize === 'A3' ? (doc.colorMode === 'color' ? pr.a3color : pr.a3bw) : (doc.colorMode === 'color' ? pr.a4color : pr.a4bw);
    const sides = doc.duplex ? Math.ceil(effectivePages / 2) : effectivePages;
    let total = (Number(rate) || 0) * sides * Number(doc.copies || 1);
    if (doc.duplex && pr.duplexDiscount) total -= (total * pr.duplexDiscount) / 100;
    return { total: Math.round(total * 100) / 100, label: `${effectivePages} পেজ × ${doc.copies} কপি` };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop, type, doc, img, certPaper, certColor, certCopies, effectivePages]);

  const certSpec = useMemo(() => getCertificatePageSpec(certPaper, certOrient), [certPaper, certOrient]);
  const capW = Math.round((certSpec.widthMm * 96) / 25.4);
  const capH = Math.round((certSpec.heightMm * 96) / 25.4);

  async function certificateToPdfBase64() {
    const node = certCaptureRef.current;
    if (!node) throw new Error('সার্টিফিকেট preview তৈরি হয়নি। একটু অপেক্ষা করে আবার চেষ্টা করুন।');
    const { toJpeg } = await import('html-to-image');
    const jpeg = await toJpeg(node, { pixelRatio: 2, width: capW, height: capH, backgroundColor: '#ffffff', style: { margin: '0' } });
    const { jsPDF } = await import('jspdf');
    const pdf = new jsPDF({
      orientation: certSpec.widthMm >= certSpec.heightMm ? 'landscape' : 'portrait',
      unit: 'mm', format: [certSpec.widthMm, certSpec.heightMm], compress: true,
    });
    pdf.addImage(jpeg, 'JPEG', 0, 0, certSpec.widthMm, certSpec.heightMm, undefined, 'FAST');
    return blobToBase64(pdf.output('blob'));
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (selectablePrinters.length > 0 && !selectedPrinterId) {
        throw new Error('একটি printer select করুন — উপরের printer list থেকে বাছুন।');
      }
      let payload;
      if (type === 'pdf') {
        if (!pdfFile) throw new Error('একটি PDF বা Word file বাছুন।');
        if (pdfFile.size > 30 * 1024 * 1024) throw new Error('File 30 MB এর বড়।');
        if (!docPrepared) throw new Error(docError || 'Preview তৈরি হয়নি — একটু অপেক্ষা করে আবার file বাছুন।');
        const outBase64 = await blobToBase64(docPrepared.blob);
        if (docPrepared.blob.size > 30 * 1024 * 1024) throw new Error('তৈরি PDF টি 30 MB এর বড়।');
        payload = {
          orderType: 'pdf', fileBase64: outBase64,
          fileName: docPrepared.convertedFrom ? `${pdfFile.name.replace(/\.[^.]+$/, '')}.pdf` : pdfFile.name,
          colorMode: doc.colorMode, paperSize: doc.paperSize, copies: Number(doc.copies) || 1,
          duplex: doc.duplex, pageRange: doc.pageRange.trim(),
        };
      } else if (type === 'image') {
        if (!imgFile) throw new Error('একটি ছবি বাছুন।');
        if (!imgFile.type.startsWith('image/')) throw new Error('ছবির file বাছুন (JPG/PNG/WebP)।');
        if (imgFile.size > 30 * 1024 * 1024) throw new Error('ছবি 30 MB এর বড়।');
        const sheetBase64 = await buildPhotoSheetPdfBase64();
        payload = {
          orderType: 'image', fileBase64: sheetBase64,
          fileName: `${imgFile.name.replace(/\.[^.]+$/, '')}-sheet.pdf`,
          colorMode: img.colorMode, paperSize: imgProduct.backendPaper,
          sheetPaper: imgProduct.kind === 'sheet' ? img.sheetPaper : undefined,
          copies: Math.max(1, Number(img.sheets) || 1), duplex: false, pageRange: '',
        };
      } else {
        if (!cert.organization.trim() || !cert.title.trim() || !cert.recipient.trim()) {
          throw new Error('সার্টিফিকেটের জন্য প্রতিষ্ঠান, শিরোনাম আর প্রাপকের নাম অবশ্যই দিন।');
        }
        const base64 = await certificateToPdfBase64();
        payload = {
          orderType: 'certificate', fileBase64: base64,
          fileName: `certificate-${cert.recipient.trim().replace(/[^\w-]+/g, '-').slice(0, 40) || 'cert'}.pdf`,
          colorMode: certColor, paperSize: certPaper, copies: Number(certCopies) || 1, duplex: false, pageRange: '',
          certificate: { ...cert, orientation: certOrient },
        };
      }
      const res = await cloudApi.createPublicOrder(slug, {
        paymentMethod: paymentMethod === 'cash' ? 'cash' : 'bkash',
        bkashMode: paymentMethod === 'cash' ? undefined : paymentMethod,
        tranxId: tranxId.trim(), senderNumber: senderNumber.trim(),
        printerId: selectedPrinterId || undefined,
        ...payload,
      });
      navigate(`/track/${res.order.token}`, { replace: true, state: { payment: res.payment } });
    } catch (err) {
      setError(err.message || 'Order দেওয়া যায়নি।');
    } finally { setBusy(false); }
  }

  if (loadError) {
    return (
      <div className="paper-bg px-4 py-16">
        <div className="card-hard mx-auto max-w-md p-8 text-center">
          <h1 className="font-bengali-head text-xl text-teal-950">দোকানটি পাওয়া যায়নি</h1>
          <p className="mt-2 text-sm text-slate-500">{loadError}</p>
          <Link to="/" className="btn-hard mt-5">PrintKori হোম</Link>
        </div>
      </div>
    );
  }
  if (!shop) {
    return <div className="paper-bg grid min-h-[60vh] place-items-center"><Loader2 className="h-8 w-8 animate-spin text-teal-600" /></div>;
  }

  const inputCls = 'input !border-teal-900/15 focus:!border-teal-600 focus:!ring-teal-600/15 rounded-xl';
  const paymentModes = parsePaymentModes(shop.paymentModes ?? shop.paymentMode);
  const hasCash = paymentModes.includes('cash');
  const hasBkashNumber = paymentModes.includes('bkash_number');
  const hasBkashPg = paymentModes.includes('bkash_pg');
  const TYPES = [
    ['pdf', FileText, 'ডকুমেন্ট', 'PDF / Word ছাপুন'],
    ['image', ImageIcon, 'ছবি প্রিন্ট', 'JPG/PNG থেকে প্রিন্ট'],
    ['certificate', Award, 'সার্টিফিকেট', 'নিজেই লিখে ছাপুন'],
  ];

  return (
    <div className="paper-bg px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <div className="text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-teal-600 to-emerald-500 px-4 py-1.5 text-xs font-extrabold text-white shadow-lg shadow-teal-600/25">
            <Printer className="h-3.5 w-3.5" /> {shop.name}
          </span>
          <h1 className="font-bengali-head mt-4 text-3xl text-teal-950">কী ছাপতে চান?</h1>
          <p className="mx-auto mt-2 max-w-md text-sm font-semibold leading-relaxed text-slate-500">
            ডকুমেন্ট, ছবি অথবা সার্টিফিকেট — এক জায়গা থেকেই অর্ডার দিন। পেমেন্ট বিকাশে বা ক্যাশে।
          </p>
          {(shop.address || shop.phone) && (
            <p className="mt-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs font-bold text-slate-500">
              {shop.address && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-teal-600" />{shop.address}</span>}
              {shop.phone && <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5 text-teal-600" />{shop.phone}</span>}
            </p>
          )}
        </div>

        <div className="mt-7 grid grid-cols-3 gap-2.5" role="tablist" aria-label="Order type">
          {TYPES.map(([key, Icon, label, sub]) => (
            <button key={key} type="button" role="tab" aria-selected={type === key} onClick={() => { setType(key); setError(''); }}
              className={`rounded-3xl border p-3.5 text-left transition sm:p-4 ${type === key ? 'border-teal-600 bg-teal-50 shadow-lg shadow-teal-600/15' : 'border-teal-900/10 bg-white hover:border-teal-600/40'}`}>
              <Icon className={`h-6 w-6 ${type === key ? 'text-teal-700' : 'text-slate-400'}`} />
              <span className="font-bengali-head mt-2 block text-[15px] leading-tight text-teal-950">{label}</span>
              <span className="mt-0.5 hidden text-[11px] font-semibold text-slate-400 sm:block">{sub}</span>
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="card-hard mt-4 space-y-5 p-5 sm:p-7">
          {type === 'pdf' && (
            <>
              <div>
                <span className="label">ডকুমেন্ট file *</span>
                <div
                  role="button"
                  tabIndex={0}
                  aria-label="PDF বা Word file বাছুন"
                  onClick={openDocPicker}
                  onKeyDown={pickerKeyDown(openDocPicker)}
                  className="grid cursor-pointer place-items-center gap-2 rounded-3xl border-2 border-dashed border-teal-700/30 bg-teal-50/50 px-4 py-8 text-center transition hover:border-teal-600 hover:bg-teal-50"
                >
                  <FileUp className="h-8 w-8 text-teal-600" />
                  <span className="text-sm font-extrabold text-teal-950">{pdfFile ? pdfFile.name : 'PDF বা Word file বাছতে tap করুন'}</span>
                  <span className="text-xs font-semibold text-slate-500">{pdfFile ? `${(pdfFile.size / 1024 / 1024).toFixed(2)} MB · বদলাতে আবার tap করুন` : 'PDF, Word (.docx/.doc) · সর্বোচ্চ 30 MB'}</span>
                  <input
                    ref={docInputRef}
                    type="file"
                    accept=".pdf,.docx,.doc,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="sr-only"
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => { onDocFileChange(e.target.files?.[0] || null); e.target.value = ''; }}
                  />
                </div>
              </div>

              {(docBusy || docPrepared || docError) && (
                <div className="rounded-3xl border border-teal-900/10 bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-extrabold text-teal-950">
                      <Eye className="h-4.5 w-4.5 text-teal-600" /> Preview
                      {docPrepared && <span className="text-xs font-bold text-slate-400">· {docPrepared.pages} পেজ — ঠিক এটাই ছাপা হবে</span>}
                    </h3>
                    {docPrepared && docPrepared.pages > 1 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-1 text-[11px] font-extrabold text-teal-800">
                        ↕ scroll করে সব পেজ দেখুন
                      </span>
                    )}
                  </div>
                  {docBusy && (
                    <div className="grid place-items-center gap-2 py-10 text-center">
                      <Loader2 className="h-7 w-7 animate-spin text-teal-600" />
                      <p className="text-xs font-bold text-slate-500">Preview তৈরি হচ্ছে...</p>
                    </div>
                  )}
                  {docError && !docBusy && (
                    <p className="mt-3 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-bold text-rose-700">{docError}</p>
                  )}
                  {docPrepared && !docBusy && (
                    <>
                      <div className="mx-auto mt-3 max-w-sm">
                        <ScrollablePdfPreview blob={docPrepared.blob} />
                      </div>
                      {docPrepared.convertedFrom && (
                        <p className="mt-3 text-center text-[11px] font-bold text-slate-400">
                          {docPrepared.converter
                            ? 'Word file টি server-এ exact PDF তে রূপান্তর করা হয়েছে (formatting হুবহু থাকবে) — preview তে যা দেখছেন সেটাই ছাপা হবে।'
                            : 'Word file টি প্রিন্টের PDF তে রূপান্তর করা হয়েছে — preview তে যা দেখছেন সেটাই ছাপা হবে।'}
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-3">
                <div><span className="label">রং</span><Seg value={doc.colorMode} onChange={(v) => setDoc({ ...doc, colorMode: v })} options={[['bw', 'সাদা-কালো'], ['color', 'রঙিন']]} /></div>
                <div><span className="label">কাগজ</span><Seg value={doc.paperSize} onChange={(v) => setDoc({ ...doc, paperSize: v })} options={[['A4', 'A4'], ['A3', 'A3']]} /></div>
                <div><label className="label" htmlFor="docCopies">কপি</label><input id="docCopies" type="number" min="1" max="999" className={inputCls} value={doc.copies} onChange={(e) => setDoc({ ...doc, copies: e.target.value })} /></div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><label className="label" htmlFor="range">পেজ (খালি রাখলে সব)</label><input id="range" className={inputCls} value={doc.pageRange} onChange={(e) => setDoc({ ...doc, pageRange: e.target.value })} placeholder="যেমন: 1-3, 5" /></div>
                <label className="mt-5 flex cursor-pointer items-center gap-2.5 text-sm font-bold text-slate-700">
                  <input type="checkbox" className="h-5 w-5 accent-[#0e7c6b]" checked={doc.duplex} onChange={(e) => setDoc({ ...doc, duplex: e.target.checked })} />
                  Double-sided (দুই পাশে · {shop.pricing?.duplexDiscount || 5}% ছাড়)
                </label>
              </div>
            </>
          )}

          {type === 'image' && (
            <>
              {/* Step 1: photo */}
              <div>
                <h3 className="flex items-center gap-2.5 text-[15px] font-extrabold text-teal-950">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-teal-600 text-sm font-extrabold text-white">১</span>
                  ছবি তুলুন / যোগ করুন
                </h3>
                {!imgFile ? (
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label="ছবি বাছুন"
                    onClick={openImgPicker}
                    onKeyDown={pickerKeyDown(openImgPicker)}
                    className="mt-3 grid cursor-pointer place-items-center gap-2 rounded-3xl border-2 border-dashed border-teal-700/30 bg-teal-50/50 px-4 py-9 text-center transition hover:border-teal-600 hover:bg-teal-50"
                  >
                    <Camera className="h-9 w-9 text-teal-600" />
                    <span className="text-sm font-extrabold text-teal-950">ছবি বাছতে tap করুন</span>
                    <span className="text-xs font-semibold text-slate-500">JPG, PNG, WebP · সর্বোচ্চ 30 MB · ফোনের ক্যামেরা দিয়েও তুলতে পারবেন</span>
                    <input ref={imgInputRef} type="file" accept="image/*" className="sr-only" onClick={(e) => e.stopPropagation()} onChange={(e) => { onImgFileChange(e.target.files?.[0] || null); e.target.value = ''; }} />
                  </div>
                ) : (
                  <div className="mt-3 grid gap-4 rounded-3xl border border-teal-900/10 bg-slate-50/70 p-4 sm:grid-cols-[190px_1fr]">
                    <div>
                      <div
                        className="relative w-full cursor-grab touch-none overflow-hidden rounded-2xl shadow-md active:cursor-grabbing"
                        style={{ aspectRatio: `${imgProduct.cellMm[0]} / ${imgProduct.cellMm[1]}`, background: '#ffffff' }}
                        onPointerDown={onCellPointerDown}
                        role="img"
                        aria-label="ছবির preview — drag করে সাজান"
                      >
                        {imgPreview && <img src={imgPreview} alt="আপনার ছবি" style={photoImgStyle} draggable={false} />}
                      </div>
                      <p className="mt-2 truncate text-center text-[11px] font-bold text-slate-400">{imgFile.name}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-teal-950">
                        {imgProduct.cellMm[0]}×{imgProduct.cellMm[1]} মিমি ({(imgProduct.cellMm[0] / 25.4).toFixed(2)}×{(imgProduct.cellMm[1] / 25.4).toFixed(2)} in) · 300 DPI তে ছাপা হবে
                      </p>
                      <div className="mt-3 flex items-center gap-3">
                        <span className="text-xs font-extrabold text-slate-500">Zoom</span>
                        <input
                          type="range" min={fitMinZoom} max="3" step="0.01" className="min-w-0 flex-1 accent-[#0e7c6b]"
                          value={Math.max(img.zoom, fitMinZoom)}
                          onChange={(e) => setImg({ ...img, zoom: Number(e.target.value) })}
                          aria-label="Zoom"
                        />
                        <span className="w-12 text-right text-xs font-extrabold text-teal-800">{Math.round(img.zoom * 100)}%</span>
                      </div>
                      <p className="mt-3 text-[11px] font-semibold leading-relaxed text-slate-400">
                        ছবিটি drag করে মুখের জায়গা ঠিক করুন — শিটের সব কপিতে একইভাবে বসবে।
                      </p>
                      <button type="button" onClick={() => onImgFileChange(null)} className="mt-3 text-xs font-extrabold text-rose-600 underline underline-offset-2">ছবি বদলান</button>
                    </div>
                  </div>
                )}
              </div>

              {/* Step 2: size + layout */}
              <div>
                <h3 className="flex items-center gap-2.5 text-[15px] font-extrabold text-teal-950">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-teal-600 text-sm font-extrabold text-white">২</span>
                  সাইজ বাছুন
                </h3>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {PHOTO_PRODUCTS_UI.map((p) => (
                    <button
                      key={p.key} type="button"
                      onClick={() => setImg((prev) => {
                        const np = prev.sheetPaper === 'A4' && p.kind === 'sheet'
                          ? { ...p, sheetMm: A4_PORTRAIT_MM, cols: 99, rows: 99 }
                          : p;
                        return { ...prev, product: p.key, perSheet: sheetGrid(np).max };
                      })}
                      className={`rounded-2xl border px-3 py-2.5 text-left transition ${img.product === p.key ? 'border-teal-600 bg-teal-50 shadow-md shadow-teal-600/15' : 'border-teal-900/10 bg-white hover:border-teal-600/40'}`}
                    >
                      <span className="block text-[13px] font-extrabold leading-tight text-teal-950">{p.label}</span>
                      <span className="block text-[10px] font-semibold text-slate-400">{p.dim}</span>
                      <span className="mt-0.5 block text-xs font-bold text-teal-700">
                        {formatTaka(rateForProduct(p))}{p.kind === 'sheet' ? '/শিট' : '/টি'}
                      </span>
                    </button>
                  ))}
                </div>

                {imgProduct.kind === 'sheet' && (
                  <div className="mt-4">
                    <span className="label">শিটের কাগজ</span>
                    <Seg
                      value={img.sheetPaper}
                      onChange={(v) => {
                        const bp = PHOTO_PRODUCTS_UI.find((x) => x.key === img.product) || PHOTO_PRODUCTS_UI[0];
                        const np = v === 'A4' ? { ...bp, sheetMm: A4_PORTRAIT_MM, cols: 99, rows: 99 } : bp;
                        setImg((prev) => ({ ...prev, sheetPaper: v, perSheet: sheetGrid(np).max }));
                      }}
                      options={[['4R', '4R শিট · 152×102'], ['A4', 'A4 শিট · 210×297']]}
                    />
                    <p className="mt-1.5 text-[11px] font-bold text-teal-800">এই শিটে {formatTaka(rateForProduct(imgProduct))}/শিট · সর্বোচ্চ {imgGrid.max}টি ছবি বসবে</p>
                  </div>
                )}
                {imgProduct.kind === 'sheet' && (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <span className="label">শিটে কয়টা ছবি (সর্বোচ্চ {imgGrid.max}টি · মাঝে সর্বোচ্চ {SHEET_GAP_MM} মিমি gap)</span>
                      <div className="flex items-center gap-2">
                        <button type="button" aria-label="কম করুন" onClick={() => setImg({ ...img, perSheet: Math.max(1, (Number(img.perSheet) || 1) - 1) })} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-teal-900/15 bg-white shadow-sm hover:border-teal-600"><Minus className="h-4 w-4" /></button>
                        <input type="number" min="1" max={imgGrid.max} className={`${inputCls} text-center`} value={img.perSheet}
                          onChange={(e) => setImg({ ...img, perSheet: Math.min(imgGrid.max, Math.max(1, parseInt(e.target.value, 10) || 1)) })} />
                        <button type="button" aria-label="বেশি করুন" onClick={() => setImg({ ...img, perSheet: Math.min(imgGrid.max, (Number(img.perSheet) || 1) + 1) })} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-teal-900/15 bg-white shadow-sm hover:border-teal-600"><Plus className="h-4 w-4" /></button>
                      </div>
                    </div>
                    <div>
                      <label className="label" htmlFor="imgStart">শুরু কোথা থেকে</label>
                      <select id="imgStart" className={inputCls} value={img.start} onChange={(e) => setImg({ ...img, start: e.target.value })}>
                        <option value="top-left">উপরে-বামে</option>
                        <option value="top-centre">উপরে-মাঝখানে</option>
                        <option value="centre">মাঝখানে</option>
                      </select>
                    </div>
                  </div>
                )}

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div><span className="label">রং</span><Seg value={img.colorMode} onChange={(v) => setImg({ ...img, colorMode: v })} options={[['color', 'রঙিন'], ['bw', 'সাদা-কালো']]} /></div>
                  <div>
                    <label className="label" htmlFor="imgSheets">{imgProduct.kind === 'sheet' ? 'কয়টা শিট' : 'কয়টা প্রিন্ট'}</label>
                    <input id="imgSheets" type="number" min="1" max="999" className={inputCls} value={img.sheets} onChange={(e) => setImg({ ...img, sheets: e.target.value })} />
                  </div>
                </div>
              </div>

              {/* Step 3: preview */}
              <div>
                <h3 className="flex items-center justify-center gap-2.5 text-[15px] font-extrabold text-teal-950">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-teal-600 text-sm font-extrabold text-white">৩</span>
                  Preview
                </h3>
                <p className="mt-1.5 text-center text-xs font-semibold text-slate-400">শিটে ঠিক এভাবেই ছবিগুলো বসবে।</p>
                <div className="mt-3 rounded-3xl border border-teal-900/10 bg-teal-50/50 p-4">
                  <div
                    className="relative mx-auto w-full bg-white shadow-lg"
                    style={{ aspectRatio: `${imgProduct.sheetMm[0]} / ${imgProduct.sheetMm[1]}`, maxWidth: imgProduct.sheetMm[0] >= imgProduct.sheetMm[1] ? 520 : 300 }}
                  >
                    {imgPreview && imgCells.map((cell, i) => (
                      <div
                        key={i}
                        className="absolute overflow-hidden ring-1 ring-slate-900/10"
                        style={{
                          left: `${(cell.x / imgProduct.sheetMm[0]) * 100}%`,
                          top: `${(cell.y / imgProduct.sheetMm[1]) * 100}%`,
                          width: `${(cell.w / imgProduct.sheetMm[0]) * 100}%`,
                          height: `${(cell.h / imgProduct.sheetMm[1]) * 100}%`,
                          background: '#ffffff',
                        }}
                      >
                        <img src={imgPreview} alt="" style={photoImgStyle} draggable={false} />
                      </div>
                    ))}
                    {!imgPreview && (
                      <div className="grid h-full place-items-center px-6 text-center">
                        <p className="text-sm font-bold text-slate-400">
                          <ImageIcon className="mx-auto mb-2 h-8 w-8 text-teal-300" />
                          ছবি যোগ করলে এখানে শিটের preview দেখা যাবে
                        </p>
                      </div>
                    )}
                  </div>
                  <p className="mt-3 text-center text-[11px] font-bold leading-relaxed text-slate-400">
                    শিট: {imgProduct.sheetMm[0]}×{imgProduct.sheetMm[1]} মিমি ({(imgProduct.sheetMm[0] / 25.4).toFixed(2)}×{(imgProduct.sheetMm[1] / 25.4).toFixed(2)} in)
                    {' · '}প্রতি ছবি: {imgProduct.cellMm[0]}×{imgProduct.cellMm[1]} মিমি ({(imgProduct.cellMm[0] / 25.4).toFixed(2)}×{(imgProduct.cellMm[1] / 25.4).toFixed(2)} in)
                    {' · '}প্রতি শিটে {imgProduct.kind === 'sheet' ? img.perSheet : 1}টি ছবি
                  </p>
                </div>
              </div>
            </>
          )}

          {type === 'certificate' && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><label className="label" htmlFor="certOrg">প্রতিষ্ঠানের নাম *</label><input id="certOrg" className={inputCls} value={cert.organization} onChange={(e) => setCert({ ...cert, organization: e.target.value })} placeholder="যেমন: ABC Academy" /></div>
                <div><label className="label" htmlFor="certTitle">সার্টিফিকেটের শিরোনাম *</label><input id="certTitle" className={inputCls} value={cert.title} onChange={(e) => setCert({ ...cert, title: e.target.value })} /></div>
                <div><label className="label" htmlFor="certRecipient">প্রাপকের নাম *</label><input id="certRecipient" className={inputCls} value={cert.recipient} onChange={(e) => setCert({ ...cert, recipient: e.target.value })} placeholder="যেমন: Ayesha Rahman" /></div>
                <div><label className="label" htmlFor="certNo">সার্টিফিকেট নম্বর (ঐচ্ছিক)</label><input id="certNo" className={inputCls} value={cert.certificateNo} onChange={(e) => setCert({ ...cert, certificateNo: e.target.value })} /></div>
                <div className="sm:col-span-2"><label className="label" htmlFor="certDesc">বিবরণ</label><textarea id="certDesc" rows="2" className={inputCls} value={cert.description} onChange={(e) => setCert({ ...cert, description: e.target.value })} placeholder="কিসের জন্য এই সার্টিফিকেট — এক লাইনে লিখুন" /></div>
                <div><label className="label" htmlFor="certDate">তারিখ</label><input id="certDate" className={inputCls} value={cert.date} onChange={(e) => setCert({ ...cert, date: e.target.value })} /></div>
                <div><label className="label" htmlFor="certSign">স্বাক্ষরকারীর নাম</label><input id="certSign" className={inputCls} value={cert.signatory} onChange={(e) => setCert({ ...cert, signatory: e.target.value })} /></div>
              </div>

              <div>
                <span className="label">থিম</span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {CERTIFICATE_THEME_LIST.map((t) => (
                    <button key={t.id} type="button" onClick={() => setCert({ ...cert, theme: t.id })}
                      className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-left text-[13px] font-extrabold transition ${cert.theme === t.id ? 'border-teal-600 bg-teal-50 shadow-md shadow-teal-600/15' : 'border-teal-900/10 bg-white hover:border-teal-600/40'}`}>
                      <span className="h-5 w-5 shrink-0 rounded-full border border-black/10" style={{ background: `linear-gradient(135deg, ${t.accent} 0%, ${t.accent} 55%, ${t.bg} 55%)` }} />
                      <span className="leading-tight text-teal-950">{t.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div><span className="label">কাগজ</span><Seg value={certPaper} onChange={setCertPaper} options={[['A4', 'A4'], ['A3', 'A3']]} /></div>
                <div><span className="label">দিক</span><Seg value={certOrient} onChange={setCertOrient} options={[['landscape', 'আড়াআড়ি'], ['portrait', 'খাড়া']]} /></div>
                <div><span className="label">রং</span><Seg value={certColor} onChange={setCertColor} options={[['color', 'রঙিন'], ['bw', 'সাদা-কালো']]} /></div>
              </div>
              <div><label className="label" htmlFor="certCopies">কয়টা সার্টিফিকেট</label><input id="certCopies" type="number" min="1" max="999" className={`${inputCls} sm:max-w-[180px]`} value={certCopies} onChange={(e) => setCertCopies(e.target.value)} /></div>

              <div>
                <span className="label">লাইভ preview — ঠিক এটাই ছাপা হবে</span>
                <div className="rounded-3xl border border-teal-900/10 bg-slate-50 p-3">
                  <div className="mx-auto w-full overflow-hidden rounded-xl bg-white shadow" style={{ aspectRatio: certSpec.aspectRatio, maxWidth: certOrient === 'portrait' ? 340 : 560 }}>
                    <CertificateArtwork certificate={cert} orientation={certOrient} unit={certSpec.previewUnit} colorMode={certColor} />
                  </div>
                </div>
              </div>
            </>
          )}

          <div className="border-t border-teal-900/10 pt-5">
            <span className="label">প্রিন্টার বাছুন{selectablePrinters.length > 0 ? ' *' : ''}</span>
            {printersLoading ? (
              <p className="flex items-center gap-2 rounded-2xl border border-teal-900/10 bg-slate-50/70 px-4 py-3.5 text-sm font-semibold text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-teal-600" /> Printer list লোড হচ্ছে…
              </p>
            ) : shopPrinters.length === 0 ? (
              <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-xs font-semibold leading-relaxed text-amber-800">
                এই দোকানে এখন কোনো printer connected নেই — order দিলে দোকান থেকে printer assign করা হবে।
              </p>
            ) : (
              <>
                <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Printer select">
                  {shopPrinters.map((pr) => {
                    const selectable = pr.online && !pr.offline;
                    const selected = selectedPrinterId === pr.id;
                    return (
                      <button
                        key={pr.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={!selectable}
                        onClick={() => setSelectedPrinterId(pr.id)}
                        className={`rounded-3xl border px-4 py-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${selected ? 'border-teal-600 bg-teal-50 shadow-md shadow-teal-600/15' : 'border-teal-900/10 bg-white hover:border-teal-600/40'}`}
                      >
                        <span className="flex items-center gap-2 text-sm font-extrabold text-teal-950">
                          <Printer className="h-4 w-4 shrink-0 text-teal-700" />
                          <span className="min-w-0 truncate">{pr.name}</span>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${pr.isColor ? 'bg-fuchsia-100 text-fuchsia-700' : 'bg-slate-200 text-slate-600'}`}>
                            {pr.isColor ? 'রঙিন' : 'সাদা-কালো'}
                          </span>
                        </span>
                        <span className="mt-1 block text-[11px] font-semibold leading-relaxed text-slate-500">
                          {pr.deviceName || 'এই দোকানের PC'} · {selectable ? 'connected' : pr.offline ? 'printer offline' : 'device offline'}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {selectablePrinters.length === 0 && (
                  <p className="mt-2 text-[11px] font-semibold leading-relaxed text-amber-700">
                    এখন কোনো printer connected নেই — order দিলে দোকান থেকে printer assign করা হবে।
                  </p>
                )}
              </>
            )}
          </div>

          <div>
            <span className="label">পেমেন্ট *</span>
            <div className={`grid gap-2 ${paymentModes.length === 3 ? 'sm:grid-cols-3' : paymentModes.length === 2 ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
              {hasBkashNumber && (
                <button type="button" onClick={() => setPaymentMethod('bkash_number')}
                  className={`rounded-3xl border px-4 py-3.5 text-left transition ${paymentMethod === 'bkash_number' ? 'border-pink-500 bg-pink-50 shadow-md shadow-pink-500/15' : 'border-teal-900/10 bg-white hover:border-pink-400'}`}>
                  <span className="flex items-center gap-2 text-sm font-extrabold text-teal-950"><Coins className="h-4 w-4 text-pink-600" /> বিকাশ নম্বর</span>
                  <span className="mt-1 block text-[11px] font-semibold leading-relaxed text-slate-500">
                    {`${shop.bkashNumber || 'দোকানের বিকাশ নম্বর'} এ Send Money করে TranxID দিন${shop.bkashAutoPrint ? ' — সরাসরি প্রিন্ট কিউতে যাবে।' : ' — দোকান যাচাই করে প্রিন্ট করবে।'}`}
                  </span>
                </button>
              )}
              {hasBkashPg && (
                <button type="button" onClick={() => setPaymentMethod('bkash_pg')}
                  className={`rounded-3xl border px-4 py-3.5 text-left transition ${paymentMethod === 'bkash_pg' ? 'border-pink-500 bg-pink-50 shadow-md shadow-pink-500/15' : 'border-teal-900/10 bg-white hover:border-pink-400'}`}>
                  <span className="flex items-center gap-2 text-sm font-extrabold text-teal-950"><Coins className="h-4 w-4 text-pink-600" /> বিকাশ মার্চেন্ট</span>
                  <span className="mt-1 block text-[11px] font-semibold leading-relaxed text-slate-500">
                    Checkout সম্পন্ন হলেই সরাসরি প্রিন্ট — অনুমোদন লাগবে না।
                  </span>
                </button>
              )}
              {hasCash && (
                <button type="button" onClick={() => setPaymentMethod('cash')}
                  className={`rounded-3xl border px-4 py-3.5 text-left transition ${paymentMethod === 'cash' ? 'border-amber-500 bg-amber-50 shadow-md shadow-amber-500/15' : 'border-teal-900/10 bg-white hover:border-amber-400'}`}>
                  <span className="flex items-center gap-2 text-sm font-extrabold text-teal-950"><Coins className="h-4 w-4 text-amber-600" /> ক্যাশ (কাউন্টারে)</span>
                  <span className="mt-1 block text-[11px] font-semibold leading-relaxed text-slate-500">কাউন্টারে টাকা দিয়ে যাবেন — দোকান approve করলেই প্রিন্ট শুরু হবে।</span>
                </button>
              )}
            </div>
          </div>

          {paymentMethod === 'bkash_number' && (
            <div className="rounded-3xl border border-pink-200 bg-pink-50/60 p-4">
              <p className="text-sm font-extrabold text-teal-950">বিকাশ নম্বর: <span className="rounded-lg bg-white px-2 py-0.5 font-mono text-pink-700 shadow-sm">{shop.bkashNumber || 'কাউন্টারে জিজ্ঞেস করুন'}</span></p>
              <p className="mt-1 text-xs font-semibold leading-relaxed text-slate-500">আগে {shop.bkashNumber} নম্বরে Send Money করুন, তারপর নিচে TranxID ও আপনার বিকাশ নম্বর দিন।</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div><label className="label" htmlFor="tranx">TranxID</label><input id="tranx" className={inputCls} value={tranxId} onChange={(e) => setTranxId(e.target.value)} placeholder="9HX7KLM2P1" /></div>
                <div><label className="label" htmlFor="sender">আপনার বিকাশ নম্বর</label><input id="sender" className={inputCls} value={senderNumber} onChange={(e) => setSenderNumber(e.target.value)} placeholder="01XXX-XXXXXX" /></div>
              </div>
            </div>
          )}

          {estimate && (
            <div className="flex items-center justify-between rounded-3xl bg-teal-950 px-5 py-3.5 text-white">
              <span className="text-sm font-bold text-white/70">মোট · {estimate.label}</span>
              <span className="font-bengali-head text-2xl">{formatTaka(estimate.total)}</span>
            </div>
          )}

          {error && <p className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-bold text-rose-700">{error}</p>}
          <button type="submit" disabled={busy} className="btn-hard w-full !py-4 text-base">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Printer className="h-5 w-5" />}
            Order দিন {paymentMethod === 'cash' ? '— ক্যাশে approve এর জন্য' : '— বিকাশে অটো প্রিন্ট'}
          </button>
          <p className="text-center text-[11px] font-semibold text-slate-400">প্রিন্ট শেষ হলেই আপনার file server থেকে মুছে যাবে।</p>
        </form>

        {/* Hidden exact-size certificate capture node */}
        {type === 'certificate' && (
          <div aria-hidden="true" style={{ position: 'fixed', left: -10000, top: 0, width: capW, height: capH, overflow: 'hidden', backgroundColor: '#ffffff' }}>
            <div ref={certCaptureRef} style={{ width: capW, height: capH, position: 'relative', overflow: 'hidden', containerType: 'inline-size', backgroundColor: '#ffffff' }}>
              <CertificateArtwork certificate={cert} orientation={certOrient} colorMode={certColor} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
