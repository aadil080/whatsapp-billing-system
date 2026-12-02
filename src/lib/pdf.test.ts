import { describe, expect, it } from 'vitest';
import { sanitizeTitle, validatePdf } from './pdf';

const pdf = (body: string) => new Blob([body], { type: 'application/pdf' });

describe('validatePdf', () => {
  it('accepts a PDF with a valid header', async () => {
    expect(await validatePdf(pdf('%PDF-1.7\n...%%EOF'), 'application/pdf')).toEqual({ ok: true });
  });

  it('rejects empty, wrong type, oversized, headerless and encrypted data', async () => {
    expect((await validatePdf(new Blob([]), 'application/pdf')).ok).toBe(false);
    expect((await validatePdf(pdf('%PDF-1.7'), 'text/html')).ok).toBe(false);
    expect((await validatePdf(pdf('%PDF-1.7 padding'), 'application/pdf', 4)).ok).toBe(false);
    expect((await validatePdf(pdf('<html></html>'), 'application/pdf')).ok).toBe(false);
    expect((await validatePdf(pdf('%PDF-1.7\ntrailer << /Encrypt 5 0 R >>'), 'application/pdf')).ok).toBe(false);
  });
});

describe('sanitizeTitle', () => {
  it('strips control characters, caps length and ignores non-strings', () => {
    expect(sanitizeTitle('Bill\u0000\n#42')).toBe('Bill  #42');
    expect(sanitizeTitle('x'.repeat(500))).toHaveLength(200);
    expect(sanitizeTitle(42)).toBeUndefined();
  });
});
