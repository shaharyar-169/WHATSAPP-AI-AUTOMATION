const STATUS_VARIANTS = {
  overdue: 'danger',
  blocked: 'danger',
  cancelled: 'danger',
  unpaid: 'danger',
  defaulted: 'danger',
  'partially paid': 'warning',
  partially_paid: 'warning',
  pending: 'warning',
  upcoming: 'warning',
  ordered: 'warning',
  paid: 'success',
  completed: 'success',
  active: 'success',
  received: 'success',
  installment: 'info',
  credit: 'info',
  cash: 'success',
  bank_transfer: 'info',
  'bank transfer': 'info',
  mobile_wallet: 'info',
  'mobile wallet': 'info',
};

export function isKnownStatusValue(text) {
  if (typeof text !== 'string') return false;
  const key = text.trim().toLowerCase();
  return key in STATUS_VARIANTS;
}

export default function AIStatusBadge({ value }) {
  const text = String(value ?? '').trim();
  if (!text) return null;

  const variant = STATUS_VARIANTS[text.toLowerCase()] || 'neutral';
  return <span className={`ai-status-pill ai-status-${variant}`}>{text}</span>;
}
