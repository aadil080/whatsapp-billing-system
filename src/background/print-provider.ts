import { validatePdf, sanitizeTitle } from '../lib/pdf';
import { dateInZone } from '../lib/dates';
import { sendMessage } from '../shared/messages';
import { createRecipientWindow } from '../shared/windows';
import { StorageError, createCapture, getPdf, getReceipt, newReceiptRecord, updateReceipt } from '../storage/db';
import { getSettings } from '../storage/settings';

export const DESTINATION_ID = 'send-bill-to-whatsapp';
export const DESTINATION_NAME = 'Send Bill to WhatsApp';

const WINDOW_KEY = 'recipientWindowId';

export function listDestinations(): chrome.printerProvider.PrinterInfo[] {
  return [
    {
      id: DESTINATION_ID,
      name: DESTINATION_NAME,
      description: 'Send this bill to the customer as a PDF over WhatsApp',
    },
  ];
}

export function destinationCapabilities(): Record<string, unknown> {
  return {
    version: '1.0',
    printer: {
      supported_content_type: [{ content_type: 'application/pdf' }],
    },
  };
}

/**
 * Persists the PDF and record before the print callback is completed. Returns the result for
 * the print callback and, when the job was retained, its receipt ID.
 */
export type PrintResult = 'OK' | 'FAILED' | 'INVALID_DATA';

export async function handlePrintJob(job: chrome.printerProvider.PrintJob): Promise<{ result: PrintResult; id?: string }> {
  if (job.printerId !== DESTINATION_ID) return { result: 'FAILED' };
  const document = job.document;
  if (!document || document.size === 0) return { result: 'INVALID_DATA' };

  try {
    const settings = await getSettings();
    const validation = await validatePdf(document, job.contentType);
    const record = newReceiptRecord(
      {
        storeId: settings.storeId,
        deviceId: settings.deviceId,
        storeTimezone: settings.storeTimezone,
        mimeType: job.contentType,
        byteSize: document.size,
        documentTitle: sanitizeTitle(job.title),
      },
      // An unvalidated capture is retained but can never be sent.
      validation.ok ? {} : { state: 'failed', lastErrorCategory: validation.category },
    );
    await createCapture(record, document);
    return { result: 'OK', id: record.id };
  } catch (error) {
    console.error('Print capture was not stored', error instanceof StorageError ? error.category : 'unknown');
    return { result: 'FAILED' };
  }
}

/** Opens the recipient window, or lets the one already open pick up the new capture without taking focus. */
export async function showRecipientWindow(jobId: string): Promise<void> {
  try {
    const stored = (await chrome.storage.session.get(WINDOW_KEY))[WINDOW_KEY] as number | undefined;
    if (stored !== undefined) {
      const existing = await chrome.windows.get(stored).catch(() => undefined);
      if (existing) {
        sendMessage({ type: 'receipts-changed' });
        return;
      }
    }
    const created = await createRecipientWindow(jobId);
    if (created.id !== undefined) await chrome.storage.session.set({ [WINDOW_KEY]: created.id });
  } catch {
    const record = await getReceipt(jobId);
    if (record?.state === 'captured') await updateReceipt(jobId, { lastErrorCategory: 'recipient_window_failed' });
    sendMessage({ type: 'receipts-changed' });
  }
}

export async function clearRecipientWindow(windowId: number): Promise<void> {
  const stored = (await chrome.storage.session.get(WINDOW_KEY))[WINDOW_KEY] as number | undefined;
  if (stored === windowId) await chrome.storage.session.remove(WINDOW_KEY);
}

/** Saves an optional copy under Downloads; the managed queue never reads it back. */
export async function exportLocalCopy(id: string): Promise<void> {
  const settings = await getSettings();
  if (!settings.exportLocalCopy) return;
  if (!(await chrome.permissions.contains({ permissions: ['downloads'] }))) return;

  const [record, pdf] = await Promise.all([getReceipt(id), getPdf(id)]);
  if (!record || !pdf) return;

  const folder = dateInZone(new Date(record.capturedAtUtc), record.storeTimezone);
  const url = await blobToDataUrl(pdf);
  const downloadId = await chrome.downloads.download({
    url,
    filename: `WhatsApp Receipts/${folder}/receipt-${record.id}.pdf`,
    conflictAction: 'uniquify',
    saveAs: false,
  });
  await updateReceipt(id, { downloadId });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
