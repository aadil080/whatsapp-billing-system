export interface Country {
  iso: string;
  name: string;
  dialCode: string;
}

export const COUNTRIES: readonly Country[] = [
  { iso: 'IN', name: 'India', dialCode: '91' },
  { iso: 'US', name: 'United States', dialCode: '1' },
  { iso: 'CA', name: 'Canada', dialCode: '1' },
  { iso: 'GB', name: 'United Kingdom', dialCode: '44' },
  { iso: 'AE', name: 'United Arab Emirates', dialCode: '971' },
  { iso: 'SA', name: 'Saudi Arabia', dialCode: '966' },
  { iso: 'SG', name: 'Singapore', dialCode: '65' },
  { iso: 'AU', name: 'Australia', dialCode: '61' },
  { iso: 'ZA', name: 'South Africa', dialCode: '27' },
  { iso: 'BR', name: 'Brazil', dialCode: '55' },
  { iso: 'MX', name: 'Mexico', dialCode: '52' },
  { iso: 'ID', name: 'Indonesia', dialCode: '62' },
  { iso: 'PK', name: 'Pakistan', dialCode: '92' },
  { iso: 'BD', name: 'Bangladesh', dialCode: '880' },
  { iso: 'NG', name: 'Nigeria', dialCode: '234' },
  { iso: 'KE', name: 'Kenya', dialCode: '254' },
];

export type PhoneResult =
  | { ok: true; e164: string }
  | { ok: false; reason: string };

const MIN_DIGITS = 8;
const MAX_DIGITS = 15;

/**
 * Format validation only: it does not prove number ownership or WhatsApp availability.
 * Input beginning with '+' is treated as a full international number and the selected
 * country is ignored.
 */
export function normalizePhone(input: string, dialCode: string): PhoneResult {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, reason: 'Enter the customer’s mobile number.' };
  if (!/^\+?[\d\s().-]+$/.test(trimmed)) {
    return { ok: false, reason: 'Use digits only, with optional spaces, dashes or brackets.' };
  }

  const digits = trimmed.replace(/\D/g, '');
  let full: string;
  if (trimmed.startsWith('+')) {
    full = digits;
  } else {
    // A leading 0 is a national trunk prefix everywhere except the +1 plan.
    const national = dialCode === '1' ? digits : digits.replace(/^0+/, '');
    full = dialCode + national;
  }

  if (full.startsWith('0')) return { ok: false, reason: 'The country code cannot start with 0.' };
  if (full.length < MIN_DIGITS || full.length > MAX_DIGITS) {
    return { ok: false, reason: 'The number has too few or too many digits.' };
  }
  return { ok: true, e164: `+${full}` };
}

export function maskRecipient(e164: string | undefined): string {
  if (!e164) return '';
  const digits = e164.replace(/\D/g, '');
  if (digits.length <= 4) return '••••';
  return `+${'•'.repeat(digits.length - 4)}${digits.slice(-4)}`;
}
