import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Award, Coins, FileText, FileUp, Image as ImageIcon, Loader2, MapPin, Phone, Printer,
} from 'lucide-react';
import CertificateArtwork from '../components/CertificateArtwork';
import { CERTIFICATE_THEME_LIST, getCertificatePageSpec } from '../lib/certificates';
import { cloudApi, fileToBase64, formatTaka } from '../lib/cloudApi';

const PHOTO_PAPERS = [
  { key: '4R', label: '4R', sub: '৪×৬ ইঞ্চি', mm: [102, 152], rateKey: 'photoR4', def: 15 },
  { key: '5R', label: '5R', sub: '৫×৭ ইঞ্চি', mm: [127, 178], rateKey: 'photoR5', def: 25 },
  { key: '6R', label: '6R', sub: '৬×৮ ইঞ্চি', mm: [152, 203], rateKey: 'photoR6', def: 35 },
  { key: '8R', label: '8R', sub: '৮×১০ ইঞ্চি', mm: [203, 254], rateKey: 'photoR8', def: 60 },
  { key: 'A4', label: 'A4', sub: '210×297 মিমি', mm: [210, 297], rateKey: 'photoA4', def: 40 },
  { key: 'A3', label: 'A3', sub: '297×420 মিমি', mm: [297, 420], rateKey: 'photoA3', def: 80 },
];

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || '').split(',')[1] || '');
    r.onerror = () => reject(new Error('File তৈরি করা যায়নি।'));
    r.readAsDataURL(blob);
  });
}

async function imageFileToPdf(file, paperKey) {
  const paper = PHOTO_PAPERS.find((p) => p.key === paperKey) || PHOTO_PAPERS[0];
  const dataUrl = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
    r.readAsDataURL(file);
  });
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
    i.src = dataUrl;
  });
  const landscape = img.naturalWidth > img.naturalHeight;
  const [baseW, baseH] = paper.mm;
  const widthMm = landscape ? baseH : baseW;
  const heightMm = landscape ? baseW : baseH;
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'mm', format: [widthMm, heightMm], compress: true });
  const scale = Math.min(widthMm / img.naturalWidth, heightMm / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  const format = dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
  pdf.addImage(dataUrl, format, (widthMm - dw) / 2, (heightMm - dh) / 2, dw, dh, undefined, 'FAST');
  const blob = pdf.output('blob');
  return { base64: await blobToBase64(blob), fileName: `${file.name.replace(/\.[^.]+$/, '')}.pdf` };
}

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
  const [imgFile, setImgFile] = useState(null);
  const [imgPreview, setImgPreview] = useState('');

  const [contact, setContact] = useState({ customerName: '', mobile: '' });
  const [doc, setDoc] = useState({ colorMode: 'bw', paperSize: 'A4', copies: 1, duplex: false, pageRange: '' });
  const [img, setImg] = useState({ paper: '4R', copies: 1, colorMode: 'color' });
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
        if (r.shop.paymentMode !== 'cash_only') setPaymentMethod('bkash');
      })
      .catch((e) => setLoadError(e.message));
  }, [slug]);

  useEffect(() => {
    if (!imgFile) { setImgPreview(''); return; }
    const url = URL.createObjectURL(imgFile);
    setImgPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imgFile]);

  const estPages = useMemo(() => {
    if (!doc.pageRange) return null;
    let n = 0;
    for (const part of doc.pageRange.split(',')) {
      const m = part.trim().match(/^(\d+)(?:-(\d+))?$/);
      if (m) n += (m[2] ? Number(m[2]) : Number(m[1])) - Number(m[1]) + 1;
    }
    return n || null;
  }, [doc.pageRange]);

  const photoRate = (paperKey) => {
    const p = PHOTO_PAPERS.find((x) => x.key === paperKey) || PHOTO_PAPERS[0];
    return Number(shop?.pricing?.[p.rateKey]) || p.def;
  };

  const estimate = useMemo(() => {
    if (!shop) return null;
    const pr = shop.pricing || {};
    if (type === 'image') {
      const rate = photoRate(img.paper);
      return { total: rate * Number(img.copies || 1), label: `${formatTaka(rate)} × ${img.copies}টি প্রিন্ট` };
    }
    if (type === 'certificate') {
      const rate = certPaper === 'A3' ? (certColor === 'color' ? pr.a3color : pr.a3bw) : (certColor === 'color' ? pr.a4color : pr.a4bw);
      return { total: (Number(rate) || 0) * Number(certCopies || 1), label: `${formatTaka(rate)} × ${certCopies}টি সার্টিফিকেট` };
    }
    if (!estPages) return null;
    const rate = doc.paperSize === 'A3' ? (doc.colorMode === 'color' ? pr.a3color : pr.a3bw) : (doc.colorMode === 'color' ? pr.a4color : pr.a4bw);
    const sides = doc.duplex ? Math.ceil(estPages / 2) : estPages;
    let total = (Number(rate) || 0) * sides * Number(doc.copies || 1);
    if (doc.duplex && pr.duplexDiscount) total -= (total * pr.duplexDiscount) / 100;
    return { total: Math.round(total * 100) / 100, label: `${estPages} পেজ × ${doc.copies} কপি` };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop, type, doc, img, certPaper, certColor, certCopies, estPages]);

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
      let payload;
      if (type === 'pdf') {
        if (!pdfFile) throw new Error('একটি PDF file বাছুন।');
        if (pdfFile.type !== 'application/pdf' && !pdfFile.name.toLowerCase().endsWith('.pdf')) throw new Error('এই ট্যাবের জন্য শুধু PDF file চলবে। ছবির জন্য ছবি ট্যাব ব্যবহার করুন।');
        if (pdfFile.size > 30 * 1024 * 1024) throw new Error('File 30 MB এর বড়।');
        payload = {
          orderType: 'pdf', fileBase64: await fileToBase64(pdfFile), fileName: pdfFile.name,
          colorMode: doc.colorMode, paperSize: doc.paperSize, copies: Number(doc.copies) || 1,
          duplex: doc.duplex, pageRange: doc.pageRange.trim(),
        };
      } else if (type === 'image') {
        if (!imgFile) throw new Error('একটি ছবি বাছুন।');
        if (!imgFile.type.startsWith('image/')) throw new Error('ছবির file বাছুন (JPG/PNG/WebP)।');
        if (imgFile.size > 30 * 1024 * 1024) throw new Error('ছবি 30 MB এর বড়।');
        const converted = await imageFileToPdf(imgFile, img.paper);
        payload = {
          orderType: 'image', fileBase64: converted.base64, fileName: converted.fileName,
          colorMode: img.colorMode, paperSize: img.paper, copies: Number(img.copies) || 1, duplex: false, pageRange: '',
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
        customerName: contact.customerName, mobile: contact.mobile,
        paymentMethod, tranxId: tranxId.trim(), senderNumber: senderNumber.trim(),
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
  const bkashOptions = shop.paymentMode !== 'cash_only';
  const TYPES = [
    ['pdf', FileText, 'ডকুমেন্ট', 'PDF ফাইল ছাপুন'],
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
                <span className="label">PDF file *</span>
                <label className="grid cursor-pointer place-items-center gap-2 rounded-3xl border-2 border-dashed border-teal-700/30 bg-teal-50/50 px-4 py-8 text-center transition hover:border-teal-600 hover:bg-teal-50">
                  <FileUp className="h-8 w-8 text-teal-600" />
                  <span className="text-sm font-extrabold text-teal-950">{pdfFile ? pdfFile.name : 'PDF বাছতে এখানে tap করুন'}</span>
                  <span className="text-xs font-semibold text-slate-500">{pdfFile ? `${(pdfFile.size / 1024 / 1024).toFixed(2)} MB · বদলাতে আবার tap করুন` : 'সর্বোচ্চ 30 MB · PDF only'}</span>
                  <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => setPdfFile(e.target.files?.[0] || null)} />
                </label>
              </div>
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
              <div>
                <span className="label">ছবি *</span>
                <label className="grid cursor-pointer place-items-center gap-2 rounded-3xl border-2 border-dashed border-teal-700/30 bg-teal-50/50 px-4 py-7 text-center transition hover:border-teal-600 hover:bg-teal-50">
                  {imgPreview
                    ? <img src={imgPreview} alt="আপনার ছবি" className="max-h-44 rounded-2xl object-contain shadow" />
                    : <ImageIcon className="h-9 w-9 text-teal-600" />}
                  <span className="text-sm font-extrabold text-teal-950">{imgFile ? imgFile.name : 'ছবি বাছতে tap করুন'}</span>
                  <span className="text-xs font-semibold text-slate-500">JPG, PNG, WebP · সর্বোচ্চ 30 MB · ছবির অনুপাত অনুযায়ী কাগজে বসবে</span>
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => setImgFile(e.target.files?.[0] || null)} />
                </label>
              </div>
              <div>
                <span className="label">কাগজের সাইজ (প্রতি প্রিন্টের দামসহ)</span>
                <div className="grid grid-cols-3 gap-2">
                  {PHOTO_PAPERS.map((p) => (
                    <button key={p.key} type="button" onClick={() => setImg({ ...img, paper: p.key })}
                      className={`rounded-2xl border px-3 py-2.5 text-left transition ${img.paper === p.key ? 'border-teal-600 bg-teal-50 shadow-md shadow-teal-600/15' : 'border-teal-900/10 bg-white hover:border-teal-600/40'}`}>
                      <span className="block text-sm font-extrabold text-teal-950">{p.label} <span className="text-[11px] font-semibold text-slate-400">{p.sub}</span></span>
                      <span className="mt-0.5 block text-xs font-bold text-teal-700">{formatTaka(photoRate(p.key))}/টি</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><span className="label">রং</span><Seg value={img.colorMode} onChange={(v) => setImg({ ...img, colorMode: v })} options={[['color', 'রঙিন'], ['bw', 'সাদা-কালো']]} /></div>
                <div><label className="label" htmlFor="imgCopies">কয়টা প্রিন্ট</label><input id="imgCopies" type="number" min="1" max="999" className={inputCls} value={img.copies} onChange={(e) => setImg({ ...img, copies: e.target.value })} /></div>
              </div>
              <p className="rounded-2xl bg-teal-50 px-4 py-3 text-xs font-semibold leading-relaxed text-teal-900">
                একই ছবি বারবার ছাপতে কপি বাড়ান — passport size sheet, group photo ইত্যাদির জন্য দোকানের studio tools dashboard থেকে ব্যবহার করা যাবে।
              </p>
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

          <div className="grid gap-4 border-t border-teal-900/10 pt-5 sm:grid-cols-2">
            <div><label className="label" htmlFor="cname">আপনার নাম *</label><input id="cname" required className={inputCls} value={contact.customerName} onChange={(e) => setContact({ ...contact, customerName: e.target.value })} placeholder="যেমন: আরিফ হোসেন" /></div>
            <div><label className="label" htmlFor="mobile">মোবাইল নম্বর *</label><input id="mobile" required className={inputCls} value={contact.mobile} onChange={(e) => setContact({ ...contact, mobile: e.target.value })} placeholder="01XXX-XXXXXX" /></div>
          </div>

          <div>
            <span className="label">পেমেন্ট *</span>
            <div className={`grid gap-2 ${bkashOptions ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
              {bkashOptions && (
                <button type="button" onClick={() => setPaymentMethod('bkash')}
                  className={`rounded-3xl border px-4 py-3.5 text-left transition ${paymentMethod === 'bkash' ? 'border-pink-500 bg-pink-50 shadow-md shadow-pink-500/15' : 'border-teal-900/10 bg-white hover:border-pink-400'}`}>
                  <span className="flex items-center gap-2 text-sm font-extrabold text-teal-950"><Coins className="h-4 w-4 text-pink-600" /> বিকাশে পেমেন্ট</span>
                  <span className="mt-1 block text-[11px] font-semibold leading-relaxed text-slate-500">
                    {shop.paymentMode === 'bkash_pg'
                      ? 'Checkout সম্পন্ন হলেই সরাসরি প্রিন্ট — অনুমোদন লাগবে না।'
                      : `${shop.bkashNumber || 'দোকানের বিকাশ নম্বর'} এ পাঠিয়ে TranxID দিন${shop.bkashAutoPrint ? ' — সরাসরি প্রিন্ট কিউতে যাবে।' : ' — দোকান যাচাই করে প্রিন্ট করবে।'}`}
                  </span>
                </button>
              )}
              <button type="button" onClick={() => setPaymentMethod('cash')}
                className={`rounded-3xl border px-4 py-3.5 text-left transition ${paymentMethod === 'cash' ? 'border-amber-500 bg-amber-50 shadow-md shadow-amber-500/15' : 'border-teal-900/10 bg-white hover:border-amber-400'}`}>
                <span className="flex items-center gap-2 text-sm font-extrabold text-teal-950"><Coins className="h-4 w-4 text-amber-600" /> ক্যাশ (কাউন্টারে)</span>
                <span className="mt-1 block text-[11px] font-semibold leading-relaxed text-slate-500">কাউন্টারে টাকা দিয়ে যাবেন — দোকান approve করলেই প্রিন্ট শুরু হবে।</span>
              </button>
            </div>
          </div>

          {paymentMethod === 'bkash' && shop.paymentMode === 'bkash_number' && (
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
            Order দিন {paymentMethod === 'bkash' ? '— বিকাশে অটো প্রিন্ট' : '— ক্যাশে approve এর জন্য'}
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
