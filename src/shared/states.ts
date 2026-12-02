import type { ErrorCategory, ReceiptRecord, ReceiptState } from './types';

export const STATE_LABELS: Record<ReceiptState, { symbol: string; label: string }> = {
  captured: { symbol: '◔', label: 'Captured – recipient not confirmed' },
  queued_locally: { symbol: '⏳', label: 'Queued locally – not yet sent' },
  uploading: { symbol: '⇧', label: 'Uploading' },
  queued_on_server: { symbol: '☁', label: 'Queued on server' },
  accepted_by_provider: { symbol: '➜', label: 'Accepted by WhatsApp – not yet delivered' },
  sent: { symbol: '✓', label: 'Sent' },
  delivered: { symbol: '✓✓', label: 'Delivered' },
  failed: { symbol: '✖', label: 'Failed' },
  needs_attention: { symbol: '⚠', label: 'Needs attention' },
  cancelled: { symbol: '⊘', label: 'Cancelled' },
};

export const ERROR_MESSAGES: Record<ErrorCategory, string> = {
  unauthenticated: 'Your session has expired. Sign in again; the receipt is kept.',
  unauthorized_store: 'This device is not authorized for the store. Contact the store owner.',
  invalid_pdf: 'The receipt PDF could not be validated, so it cannot be sent.',
  invalid_recipient: 'The mobile number was rejected. Check the number and try again.',
  whatsapp_unavailable: 'WhatsApp setup is not ready for this store. Contact the store owner.',
  rate_limited: 'Sending limit reached. Try again later.',
  temporary_failure: 'A temporary problem occurred. Try again.',
  uncertain_outcome: 'The outcome is uncertain. Check before sending again to avoid duplicates.',
  storage_quota: 'Browser storage is full. The receipt was not queued.',
  recipient_window_failed: 'The recipient window could not open. Complete recipient entry from history.',
  expired_unconfirmed: 'Unconfirmed capture expired and was cancelled.',
};

export type ReceiptAction = 'view' | 'complete_recipient' | 'retry' | 'resend';

const NON_RETRYABLE: ReadonlySet<ErrorCategory> = new Set(['invalid_pdf', 'invalid_recipient']);

export function allowedActions(record: ReceiptRecord): ReceiptAction[] {
  const actions: ReceiptAction[] = [];
  if (record.hasLocalPdf) actions.push('view');
  switch (record.state) {
    case 'captured':
      actions.push('complete_recipient');
      break;
    case 'failed':
    case 'needs_attention':
      if (!record.lastErrorCategory || !NON_RETRYABLE.has(record.lastErrorCategory)) {
        actions.push('retry');
      }
      break;
    case 'delivered':
      actions.push('resend');
      break;
    default:
      break;
  }
  return actions;
}
