// PrintKori cloud API client (backend/server.mjs via Vite proxy /api).
const TOKEN_KEY = 'printkori_token';

export function getOwnerToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}
export function setOwnerToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* private mode */ }
}

async function request(path, { method = 'GET', body, auth = false } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth) {
    const token = getOwnerToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json = {};
  try { json = text ? JSON.parse(text) : {}; } catch { /* ignore */ }
  if (!res.ok) {
    const e = new Error(json.error || `Server error (${res.status})`);
    e.status = res.status; e.code = json.code || '';
    e.pendingCredential = json.pendingCredential || ''; e.email = json.email || '';
    throw e;
  }
  return json;
}

export const cloudApi = {
  register: (payload) => request('/api/auth/register', { method: 'POST', body: payload }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: payload }),
  googleLogin: (payload) => request('/api/auth/google', { method: 'POST', body: payload }),
  me: () => request('/api/auth/me', { auth: true }),
  getPublicShop: (slug) => request(`/api/public/shops/${encodeURIComponent(slug)}`),
  getPublicPrinters: (slug) => request(`/api/public/shops/${encodeURIComponent(slug)}/printers`),
  createPublicOrder: (slug, payload) => request(`/api/public/shops/${encodeURIComponent(slug)}/orders`, { method: 'POST', body: payload }),
  trackOrder: (token) => request(`/api/public/orders/${encodeURIComponent(token)}`),
  bkashCallback: (token, payload) => request(`/api/public/orders/${encodeURIComponent(token)}/bkash-callback`, { method: 'POST', body: payload }),
  ownerOrders: () => request('/api/owner/orders', { auth: true }),
  approveOrder: (id) => request(`/api/owner/orders/${encodeURIComponent(id)}/approve`, { method: 'POST', body: {}, auth: true }),
  rejectOrder: (id) => request(`/api/owner/orders/${encodeURIComponent(id)}/reject`, { method: 'POST', body: {}, auth: true }),
  cancelOrder: (id) => request(`/api/owner/orders/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: {}, auth: true }),
  updateShop: (payload) => request('/api/owner/shop', { method: 'PATCH', body: payload, auth: true }),
  devices: () => request('/api/owner/devices', { auth: true }),
  pairingCode: () => request('/api/owner/devices/pairing-code', { method: 'POST', body: {}, auth: true }),
  updatePrinter: (id, payload) => request(`/api/owner/printers/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload, auth: true }),
  releaseOrders: (ids) => request('/api/owner/orders/release', { method: 'POST', body: { ids }, auth: true }),
  subscription: () => request('/api/owner/subscription', { auth: true }),
  claimSubscription: (payload) => request('/api/owner/subscription/claim', { method: 'POST', body: payload, auth: true }),
  referral: () => request('/api/owner/referral', { auth: true }),
};

export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('File পড়া যায়নি।'));
    reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
    reader.readAsDataURL(file);
  });
}

export const ORDER_TYPE_BN = {
  pdf: 'ডকুমেন্ট (PDF)',
  image: 'ছবি প্রিন্ট',
  certificate: 'সার্টিফিকেট',
};

export const ORDER_STATUS_BN = {
  CASH_PENDING: 'ক্যাশ অনুমোদনের অপেক্ষায়',
  PAYMENT_CLAIMED: 'পেমেন্ট দাবি — যাচাই বাকি',
  PAYMENT_PENDING: 'বিকাশ পেমেন্ট বাকি',
  QUEUED: 'কিউতে অপেক্ষায়',
  PRINTING: 'প্রিন্ট হচ্ছে',
  PRINTED: 'সম্পন্ন',
  FAILED: 'ব্যর্থ',
  REJECTED: 'প্রত্যাখ্যাত',
  CANCELLED: 'বাতিল',
};

export function formatTaka(n) {
  const v = Number(n) || 0;
  return `৳${v.toLocaleString('en-IN', { maximumFractionDigits: v % 1 ? 2 : 0 })}`;
}
