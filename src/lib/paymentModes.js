// Shop payment modes — a shop may enable several at once
// (cash + bKash number Send Money + bKash merchant PG). The customer picks
// one per order. Legacy single values ('cash_only' | 'bkash_number' |
// 'bkash_pg') still parse, and new shops store a comma-joined list.
export const PAYMENT_MODE_VALUES = ['cash', 'bkash_number', 'bkash_pg'];

export function sanitizePaymentModes(input) {
  let arr = [];
  if (Array.isArray(input)) arr = input;
  else if (typeof input === 'string') arr = input === 'cash_only' ? ['cash'] : input.split(',');
  const clean = PAYMENT_MODE_VALUES.filter((m) => arr.map((x) => (x === 'cash_only' ? 'cash' : x)).includes(m));
  return clean.length ? clean : ['cash'];
}

export function parsePaymentModes(value) {
  return sanitizePaymentModes(value);
}

export function togglePaymentMode(list, value) {
  const cur = sanitizePaymentModes(list);
  if (cur.includes(value)) {
    // Keep at least one payment mode enabled.
    return cur.length > 1 ? cur.filter((m) => m !== value) : cur;
  }
  return PAYMENT_MODE_VALUES.filter((m) => [...cur, value].includes(m));
}
