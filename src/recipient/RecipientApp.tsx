import { useCallback, useEffect, useState } from 'react';
import { formatInZone } from '../lib/dates';
import { sendMessage } from '../shared/messages';
import { ERROR_MESSAGES } from '../shared/states';
import type { ExtensionSettings, ReceiptRecord } from '../shared/types';
import {
  StorageError,
  cancelCapture,
  confirmSend,
  getPdf,
  getReceipt,
  listByState,
  updateReceipt,
} from '../storage/db';
import { getSettings } from '../storage/settings';
import { MockBanner } from '../ui/Chrome';
import { PdfPreview, type PreviewStatus } from '../ui/PdfPreview';
import { ReceiptForm } from '../ui/ReceiptForm';
import { StatusBadge } from '../ui/StatusBadge';

type Outcome = 'queued' | 'cancelled' | null;

export function RecipientApp() {
  const [settings, setSettings] = useState<ExtensionSettings | null>(null);
  const [activeId, setActiveId] = useState<string | null>(() => new URLSearchParams(location.search).get('job'));
  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const [record, setRecord] = useState<ReceiptRecord | null>(null);
  const [pdf, setPdf] = useState<Blob | null>(null);
  const [previewOk, setPreviewOk] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [version, setVersion] = useState(0);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    void getSettings().then(setSettings);
  }, []);

  // New captures arrive as messages; they join the queue and never replace the active form.
  useEffect(() => {
    const listener = (message: unknown, sender: chrome.runtime.MessageSender) => {
      if (sender.id === chrome.runtime.id && (message as { type?: string })?.type === 'receipts-changed') refresh();
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, [refresh]);

  useEffect(() => {
    if (!settings) return;
    let cancelled = false;
    void (async () => {
      const pending = await listByState(settings.storeId, 'captured');
      if (cancelled) return;
      setPendingIds(pending.map((r) => r.id));
      if (activeId === null && outcome === null && pending[0]) setActiveId(pending[0].id);
    })();
    return () => {
      cancelled = true;
    };
  }, [settings, version, activeId, outcome]);

  useEffect(() => {
    setRecord(null);
    setPdf(null);
    setPreviewOk(null);
    setError(null);
    if (!settings || !activeId) return;
    let cancelled = false;
    void (async () => {
      const found = await getReceipt(activeId);
      if (cancelled) return;
      // Records of another store are never shown.
      if (!found || found.storeId !== settings.storeId) {
        setError('This receipt was not found.');
        return;
      }
      setRecord(found);
      setPdf((found.hasLocalPdf ? await getPdf(activeId) : undefined) ?? null);
    })();
    return () => {
      cancelled = true;
    };
    // Deliberately not keyed on `version`: an arriving capture must not reset the active form.
  }, [settings, activeId]);

  async function onPreviewStatus(status: PreviewStatus) {
    setPreviewOk(status.ok);
    if (status.ok && status.pageCount && record?.state === 'captured' && record.pageCount !== status.pageCount) {
      await updateReceipt(record.id, { pageCount: status.pageCount });
    }
  }

  async function onSend(recipient: string) {
    if (!record || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await confirmSend(record.id, recipient);
      if (result?.state === 'queued_locally') {
        setOutcome('queued');
        sendMessage({ type: 'receipt-confirmed', id: record.id });
        sendMessage({ type: 'receipts-changed' });
      } else {
        setError('This receipt was already handled.');
      }
    } catch (e) {
      setError(e instanceof StorageError && e.category === 'storage_quota' ? ERROR_MESSAGES.storage_quota : 'The receipt could not be queued. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function onCancel() {
    if (!record || busy) return;
    setBusy(true);
    try {
      await cancelCapture(record.id);
      setOutcome('cancelled');
      sendMessage({ type: 'receipts-changed' });
    } finally {
      setBusy(false);
    }
  }

  function next() {
    const following = pendingIds.find((id) => id !== activeId) ?? null;
    setOutcome(null);
    setActiveId(following);
    refresh();
  }

  if (!settings) return <main className="page">Loading…</main>;

  const waiting = pendingIds.filter((id) => id !== activeId).length;

  if (outcome) {
    return (
      <main className="page">
        <MockBanner />
        <h1>{outcome === 'queued' ? 'Queued' : 'Cancelled'}</h1>
        <p className="notice" role="status">
          {outcome === 'queued'
            ? 'Queued locally – not yet sent to WhatsApp. You can serve the next customer.'
            : 'Cancelled. Nothing was sent.'}
        </p>
        <div className="actions">
          {waiting > 0 ? (
            <button type="button" className="primary" onClick={next} autoFocus>
              Next receipt ({waiting} waiting)
            </button>
          ) : (
            <button type="button" className="primary" onClick={() => window.close()} autoFocus>
              Close window
            </button>
          )}
        </div>
      </main>
    );
  }

  if (!record) {
    return (
      <main className="page">
        <MockBanner />
        <h1>Send Bill to WhatsApp</h1>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : (
          <p role="status">{activeId ? 'Loading receipt…' : 'No receipts are waiting for a recipient.'}</p>
        )}
        <div className="actions">
          <button type="button" onClick={() => window.close()}>
            Close window
          </button>
        </div>
      </main>
    );
  }

  const editable = record.state === 'captured';

  return (
    <main className="page">
      <MockBanner />
      <h1>Send Bill to WhatsApp</h1>
      <p>
        <strong>{settings.storeName}</strong>
        <br />
        Captured {formatInZone(record.capturedAtUtc, record.storeTimezone)} ({record.storeTimezone})
        {record.pageCount ? ` · ${record.pageCount} page${record.pageCount === 1 ? '' : 's'}` : ''}
      </p>
      {waiting > 0 && (
        <p className="notice" role="status">
          {waiting} more receipt{waiting === 1 ? '' : 's'} waiting. They will open after this one.
        </p>
      )}

      {pdf ? (
        <PdfPreview pdf={pdf} onStatus={(s) => void onPreviewStatus(s)} />
      ) : (
        <p className="error" role="alert">
          The receipt PDF is not available on this device.
        </p>
      )}

      {editable ? (
        <>
          {previewOk === false && (
            <p className="error" role="alert">
              The receipt could not be previewed, so it cannot be sent. Cancel to discard it.
            </p>
          )}
          {record.lastErrorCategory && (
            <p className="error" role="alert">
              {ERROR_MESSAGES[record.lastErrorCategory]}
            </p>
          )}
          <ReceiptForm
            key={record.id}
            defaultDialCode={settings.defaultDialCode}
            canSend={previewOk === true}
            busy={busy}
            error={error}
            onSend={(r) => void onSend(r)}
            onCancel={() => void onCancel()}
          />
        </>
      ) : (
        <section aria-label="Receipt status">
          <p role="status">
            <StatusBadge state={record.state} />
          </p>
          {record.lastErrorCategory && (
            <p className="error" role="alert">
              {ERROR_MESSAGES[record.lastErrorCategory]}
            </p>
          )}
          <div className="actions">
            <button type="button" onClick={() => window.close()}>
              Close window
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
