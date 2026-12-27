import { PAPER_SIZES } from './print';

export const CERTIFICATE_THEMES = {
  royal: {
    id: 'royal',
    name: 'Royal Navy & Gold',
    style: 'classic',
    bg: '#fffdf7',
    ink: '#0f2147',
    accent: '#b8892d',
    accentDark: '#87621b',
    border: '#c9a24a',
    panel: '#faf4e6',
    seal: '#12264f',
    sealInk: '#f2d58f',
    corner: '#b8892d',
    titleSerif: true,
  },
  burgundy: {
    id: 'burgundy',
    name: 'Burgundy & Copper',
    style: 'ornate',
    bg: '#fffaf8',
    ink: '#4a1421',
    accent: '#c58b4a',
    accentDark: '#8f5a24',
    border: '#b8763e',
    panel: '#faede7',
    seal: '#6d1f33',
    sealInk: '#f8e3bd',
    corner: '#b8763e',
    titleSerif: true,
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald & Gold',
    style: 'ornate',
    bg: '#f9fdfb',
    ink: '#103d32',
    accent: '#b08a3e',
    accentDark: '#7f6427',
    border: '#2f7a63',
    panel: '#eaf5ef',
    seal: '#145a46',
    sealInk: '#f1dfad',
    corner: '#2f7a63',
    titleSerif: true,
  },
  sky: {
    id: 'sky',
    name: 'Modern Sky Blue',
    style: 'modern',
    bg: '#f8fbff',
    ink: '#0f2744',
    accent: '#2563eb',
    accentDark: '#1d4ed8',
    border: '#60a5fa',
    panel: '#eaf3ff',
    seal: '#1d4ed8',
    sealInk: '#ffffff',
    corner: '#3b82f6',
    titleSerif: false,
  },
};

export const CERTIFICATE_THEME_LIST = Object.values(CERTIFICATE_THEMES);

export function getCertificateTheme(id) {
  return CERTIFICATE_THEMES[id] || CERTIFICATE_THEMES.royal;
}

function todayLong() {
  return new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function createDefaultCertificate(overrides = {}) {
  return {
    theme: 'royal',
    organization: 'My Smart Print Academy',
    title: 'Certificate of Achievement',
    subtitle: 'This certificate is proudly presented to',
    recipient: 'Ayesha Rahman',
    description:
      'for successfully completing the Advanced Digital Skills Program with dedication, creativity and excellence.',
    date: todayLong(),
    signatory: 'Md. Tanvir Ahmed',
    signatoryTitle: 'Course Instructor',
    certificateNo: 'MSP-CERT-2026-0001',
    ...overrides,
  };
}

export function getCertificatePageSpec(paperSize = 'A4', orientation = 'landscape') {
  const size = PAPER_SIZES[paperSize] ? paperSize : 'A4';
  const info = PAPER_SIZES[size];
  const layout = orientation === 'portrait' ? 'portrait' : 'landscape';
  const widthMm = layout === 'portrait' ? info.widthMm : info.heightMm;
  const heightMm = layout === 'portrait' ? info.heightMm : info.widthMm;
  const baseWidth = layout === 'portrait' ? 210 : 297;
  const baseUnit = layout === 'portrait' ? 3.65 : 4.8;
  const unitMm = Math.round(baseUnit * (widthMm / baseWidth) * 1000) / 1000;
  return {
    paperSize: size,
    orientation: layout,
    widthMm,
    heightMm,
    unitMm,
    previewUnit: layout === 'portrait' ? '1.74cqw' : '1.62cqw',
    aspectRatio: `${widthMm} / ${heightMm}`,
    pageCss: `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }`,
  };
}
