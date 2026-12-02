import type { ErrorCategory } from '../shared/types';

/** Placeholder until the backend publishes the effective limit (never above WhatsApp media limits). */
export const DEFAULT_MAX_PDF_BYTES = 10 * 1024 * 1024;

export type PdfValidation =
  | { ok: true }
  | { ok: false; category: ErrorCategory; message: string };

const invalid = (message: string): PdfValidation => ({ ok: false, category: 'invalid_pdf', message });

/** Basic frontend checks only; the backend remains the authority. The bytes are never modified. */
export async function validatePdf(
  blob: Blob,
  contentType: string,
  maxBytes: number = DEFAULT_MAX_PDF_BYTES,
): Promise<PdfValidation> {
  if (blob.size === 0) return invalid('The receipt PDF is empty.');
  if (contentType !== 'application/pdf') return invalid('The receipt is not a PDF document.');
  if (blob.size > maxBytes) return invalid('The receipt PDF is larger than the allowed size.');

  const head = new TextDecoder('latin1').decode(await blob.slice(0, 1024).arrayBuffer());
  if (!head.includes('%PDF-')) return invalid('The receipt data is not a valid PDF.');

  const tail = new TextDecoder('latin1').decode(await blob.slice(Math.max(0, blob.size - 2048)).arrayBuffer());
  if (tail.includes('/Encrypt')) return invalid('The receipt PDF is password-protected.');

  return { ok: true };
}

/** Titles come from the page and are untrusted: strip control characters and cap the length. */
export function sanitizeTitle(title: unknown): string | undefined {
  if (typeof title !== 'string') return undefined;
  // eslint-disable-next-line no-control-regex
  const cleaned = title.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200);
  return cleaned || undefined;
}
