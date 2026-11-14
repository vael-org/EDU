import { parsePhoneNumberFromString } from 'libphonenumber-js';

export type Identifier = { type: 'email'; value: string } | { type: 'phone'; value: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(input: string): string | null {
  const v = input.trim().toLowerCase();
  return v.length <= 254 && EMAIL_RE.test(v) ? v : null;
}

/**
 * Normalizes to E.164. Numbers without a country code are treated as Myanmar,
 * so "09 7812 34567" and "+959781234567" become the same value.
 */
export function normalizePhone(input: string): string | null {
  const cleaned = input.replace(/[\s\-().]/g, '');
  if (!/^\+?\d{6,15}$/.test(cleaned)) return null;
  const parsed = parsePhoneNumberFromString(cleaned, 'MM');
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
}

/** Accepts an email or a phone number typed into a single field. */
export function parseIdentifier(input: string): Identifier | null {
  if (input.includes('@')) {
    const email = normalizeEmail(input);
    return email ? { type: 'email', value: email } : null;
  }
  const phone = normalizePhone(input);
  return phone ? { type: 'phone', value: phone } : null;
}

/** "a***e@gmail.com" / "+95978*****67" — safe to show in UI and logs. */
export function maskIdentifier(id: Identifier): string {
  if (id.type === 'email') {
    const [local = '', domain = ''] = id.value.split('@');
    const head = local.slice(0, 1);
    const tail = local.length > 2 ? local.slice(-1) : '';
    return `${head}***${tail}@${domain}`;
  }
  return id.value.slice(0, 6) + '*'.repeat(Math.max(0, id.value.length - 8)) + id.value.slice(-2);
}
