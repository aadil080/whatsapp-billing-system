import { describe, expect, it } from 'vitest';
import { maskRecipient, normalizePhone } from './phone';

describe('normalizePhone', () => {
  it('applies the selected country code and drops the trunk prefix', () => {
    expect(normalizePhone('098765 43210', '91')).toEqual({ ok: true, e164: '+919876543210' });
  });

  it('keeps a leading zero for +1 numbers', () => {
    expect(normalizePhone('(415) 555-0132', '1')).toEqual({ ok: true, e164: '+14155550132' });
  });

  it('treats a leading + as a full international number', () => {
    expect(normalizePhone('+44 7911 123456', '91')).toEqual({ ok: true, e164: '+447911123456' });
  });

  it('rejects empty, non-numeric and out-of-range input', () => {
    expect(normalizePhone('', '91').ok).toBe(false);
    expect(normalizePhone('98abc', '91').ok).toBe(false);
    expect(normalizePhone('123', '91').ok).toBe(false);
    expect(normalizePhone('1'.repeat(16), '91').ok).toBe(false);
  });
});

describe('maskRecipient', () => {
  it('keeps only the last four digits', () => {
    expect(maskRecipient('+919876543210')).toBe('+••••••••3210');
    expect(maskRecipient(undefined)).toBe('');
  });
});
