export const RECEIPT_SCHEMA_VERSION = 1;

export type ReceiptState =
  | 'captured'
  | 'queued_locally'
  | 'uploading'
  | 'queued_on_server'
  | 'accepted_by_provider'
  | 'sent'
  | 'delivered'
  | 'failed'
  | 'needs_attention'
  | 'cancelled';

export type ErrorCategory =
  | 'unauthenticated'
  | 'unauthorized_store'
  | 'invalid_pdf'
  | 'invalid_recipient'
  | 'whatsapp_unavailable'
  | 'rate_limited'
  | 'temporary_failure'
  | 'uncertain_outcome'
  | 'storage_quota'
  | 'recipient_window_failed'
  | 'expired_unconfirmed';

export interface ReceiptRecord {
  id: string;
  schemaVersion: number;
  storeId: string;
  deviceId: string;
  /** ISO-8601 UTC, always produced by Date.toISOString() so it sorts lexicographically. */
  capturedAtUtc: string;
  storeTimezone: string;
  /** Display-only and untrusted. */
  documentTitle?: string;
  mimeType: string;
  byteSize: number;
  pageCount?: number;
  hasLocalPdf: boolean;
  /** Normalized E.164. Restricted sensitive field; never use as a key or filename. */
  recipient?: string;
  consentConfirmedAtUtc?: string;
  state: ReceiptState;
  idempotencyKey: string;
  backendReceiptId?: string;
  deliveryAttempt: number;
  lastErrorCategory?: ErrorCategory;
  updatedAtUtc: string;
  downloadId?: number;
}

export interface ExtensionSettings {
  storeId: string;
  storeName: string;
  deviceId: string;
  storeTimezone: string;
  /** Calling code without '+', used as the default country selection. */
  defaultDialCode: string;
  exportLocalCopy: boolean;
}
