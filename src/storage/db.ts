import {
  RECEIPT_SCHEMA_VERSION,
  type ErrorCategory,
  type ReceiptRecord,
  type ReceiptState,
} from '../shared/types';

const DB_NAME = 'receipt-sender';
const DB_VERSION = 1;
const RECEIPTS = 'receipts';
const PDFS = 'pdfs';

export class StorageError extends Error {
  constructor(
    readonly category: ErrorCategory | 'storage_failure',
    message: string,
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

let dbPromise: Promise<IDBDatabase> | undefined;

/** Migrations run in order; each must preserve existing pending jobs. */
function migrate(db: IDBDatabase, tx: IDBTransaction, oldVersion: number): void {
  if (oldVersion < 1) {
    const receipts = db.createObjectStore(RECEIPTS, { keyPath: 'id' });
    receipts.createIndex('by_store_captured', ['storeId', 'capturedAtUtc', 'id']);
    receipts.createIndex('by_state', 'state');
    db.createObjectStore(PDFS);
  }
  void tx;
}

export function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => migrate(request.result, request.transaction!, event.oldVersion);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = undefined;
      reject(toStorageError(request.error));
    };
  });
  return dbPromise;
}

function toStorageError(error: DOMException | Error | null): StorageError {
  if (error?.name === 'QuotaExceededError') {
    return new StorageError('storage_quota', 'Browser storage is full.');
  }
  return new StorageError('storage_failure', 'Local storage failed.');
}

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(toStorageError(r.error));
  });
}

function committed(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(toStorageError(tx.error));
    tx.onabort = () => reject(toStorageError(tx.error));
  });
}

async function transaction(stores: string[], mode: IDBTransactionMode): Promise<IDBTransaction> {
  const db = await openDb();
  return db.transaction(stores, mode);
}

/** Stores the record and its PDF in one transaction; resolves only after the commit. */
export async function createCapture(record: ReceiptRecord, pdf: Blob): Promise<void> {
  const tx = await transaction([RECEIPTS, PDFS], 'readwrite');
  const done = committed(tx);
  tx.objectStore(RECEIPTS).put(record);
  tx.objectStore(PDFS).put(pdf, record.id);
  await done;
}

export async function getReceipt(id: string): Promise<ReceiptRecord | undefined> {
  const tx = await transaction([RECEIPTS], 'readonly');
  return request<ReceiptRecord | undefined>(tx.objectStore(RECEIPTS).get(id));
}

export async function getPdf(id: string): Promise<Blob | undefined> {
  const tx = await transaction([PDFS], 'readonly');
  return request<Blob | undefined>(tx.objectStore(PDFS).get(id));
}

async function mutate(
  id: string,
  change: (record: ReceiptRecord, pdfs: IDBObjectStore) => ReceiptRecord | undefined,
): Promise<ReceiptRecord | undefined> {
  const tx = await transaction([RECEIPTS, PDFS], 'readwrite');
  const done = committed(tx);
  const receipts = tx.objectStore(RECEIPTS);
  const current = await request<ReceiptRecord | undefined>(receipts.get(id));
  let result = current;
  if (current) {
    const next = change(current, tx.objectStore(PDFS));
    if (next) {
      receipts.put(next);
      result = next;
    }
  }
  await done;
  return result;
}

export function updateReceipt(id: string, patch: Partial<ReceiptRecord>): Promise<ReceiptRecord | undefined> {
  return mutate(id, (record) => ({ ...record, ...patch, id: record.id, updatedAtUtc: new Date().toISOString() }));
}

/**
 * Commits the sending intent. A repeated call for an already confirmed job returns the
 * existing record unchanged, so a double click cannot create a second job.
 */
export function confirmSend(id: string, recipient: string): Promise<ReceiptRecord | undefined> {
  return mutate(id, (record) => {
    if (record.state !== 'captured' || !record.hasLocalPdf) return undefined;
    const now = new Date().toISOString();
    return {
      ...record,
      recipient,
      consentConfirmedAtUtc: now,
      state: 'queued_locally',
      deliveryAttempt: 1,
      lastErrorCategory: undefined,
      updatedAtUtc: now,
    };
  });
}

function cancelledRecord(record: ReceiptRecord, error?: ErrorCategory): ReceiptRecord {
  return {
    ...record,
    state: 'cancelled',
    hasLocalPdf: false,
    lastErrorCategory: error,
    updatedAtUtc: new Date().toISOString(),
  };
}

/** Only an unconfirmed capture can be cancelled; its PDF is removed with it. */
export function cancelCapture(id: string, error?: ErrorCategory): Promise<ReceiptRecord | undefined> {
  return mutate(id, (record, pdfs) => {
    if (record.state !== 'captured') return undefined;
    pdfs.delete(id);
    return cancelledRecord(record, error);
  });
}

/** Retry (failed / needs attention) or explicitly confirmed resend (delivered) as a new attempt. */
export function requeue(id: string, resend: boolean): Promise<ReceiptRecord | undefined> {
  return mutate(id, (record) => {
    const allowed: ReceiptState[] = resend ? ['delivered'] : ['failed', 'needs_attention'];
    if (!allowed.includes(record.state) || !record.recipient) return undefined;
    const now = new Date().toISOString();
    return {
      ...record,
      state: 'queued_locally',
      deliveryAttempt: resend ? record.deliveryAttempt + 1 : record.deliveryAttempt,
      consentConfirmedAtUtc: resend ? now : record.consentConfirmedAtUtc,
      lastErrorCategory: undefined,
      updatedAtUtc: now,
    };
  });
}

export interface ListQuery {
  storeId: string;
  /** Inclusive lower bound (ISO UTC). */
  fromUtc: string;
  /** Exclusive upper bound (ISO UTC). */
  toUtc: string;
  limit: number;
  /** Continue after this item (newest-first ordering). */
  after?: { capturedAtUtc: string; id: string };
}

/** Newest first, ordered by store, capture timestamp and receipt id. */
export async function listReceipts(query: ListQuery): Promise<ReceiptRecord[]> {
  const tx = await transaction([RECEIPTS], 'readonly');
  const index = tx.objectStore(RECEIPTS).index('by_store_captured');
  const lower: IDBValidKey = [query.storeId, query.fromUtc, ''];
  const upper: IDBValidKey = query.after
    ? [query.storeId, query.after.capturedAtUtc, query.after.id]
    : [query.storeId, query.toUtc, ''];
  const range = IDBKeyRange.bound(lower, upper, false, true);

  return new Promise((resolve, reject) => {
    const items: ReceiptRecord[] = [];
    const cursorRequest = index.openCursor(range, 'prev');
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor || items.length >= query.limit) {
        resolve(items);
        return;
      }
      items.push(cursor.value as ReceiptRecord);
      cursor.continue();
    };
    cursorRequest.onerror = () => reject(toStorageError(cursorRequest.error));
  });
}

export async function listByState(storeId: string, state: ReceiptState): Promise<ReceiptRecord[]> {
  const tx = await transaction([RECEIPTS], 'readonly');
  const all = await request<ReceiptRecord[]>(tx.objectStore(RECEIPTS).index('by_state').getAll(state));
  return all.filter((r) => r.storeId === storeId).sort((a, b) => a.capturedAtUtc.localeCompare(b.capturedAtUtc));
}

export async function countByState(storeId: string): Promise<Partial<Record<ReceiptState, number>>> {
  const tx = await transaction([RECEIPTS], 'readonly');
  const all = await request<ReceiptRecord[]>(tx.objectStore(RECEIPTS).getAll());
  const counts: Partial<Record<ReceiptState, number>> = {};
  for (const record of all) {
    if (record.storeId === storeId) counts[record.state] = (counts[record.state] ?? 0) + 1;
  }
  return counts;
}

/**
 * Cancels unconfirmed captures older than the cutoff. Confirmed jobs are never touched, and the
 * record stays in history as Cancelled so cleanup is visible.
 */
export async function expireUnconfirmed(cutoffUtc: string): Promise<number> {
  const tx = await transaction([RECEIPTS], 'readonly');
  const captured = await request<ReceiptRecord[]>(tx.objectStore(RECEIPTS).index('by_state').getAll('captured'));
  let expired = 0;
  for (const record of captured) {
    if (record.capturedAtUtc < cutoffUtc) {
      const result = await cancelCapture(record.id, 'expired_unconfirmed');
      if (result) expired += 1;
    }
  }
  return expired;
}

export function newReceiptRecord(
  init: Pick<ReceiptRecord, 'storeId' | 'deviceId' | 'storeTimezone' | 'mimeType' | 'byteSize' | 'documentTitle'>,
  overrides: Partial<ReceiptRecord> = {},
): ReceiptRecord {
  const now = new Date().toISOString();
  return {
    ...init,
    id: crypto.randomUUID(),
    schemaVersion: RECEIPT_SCHEMA_VERSION,
    capturedAtUtc: now,
    hasLocalPdf: true,
    state: 'captured',
    idempotencyKey: crypto.randomUUID(),
    deliveryAttempt: 0,
    updatedAtUtc: now,
    ...overrides,
  };
}
