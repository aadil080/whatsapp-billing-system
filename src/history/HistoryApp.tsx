import { useCallback, useEffect, useState } from 'react';
import { addDays, dateInZone, dayRangeUtc, formatInZone } from '../lib/dates';
import { maskRecipient } from '../lib/phone';
import { ERROR_MESSAGES, allowedActions, type ReceiptAction } from '../shared/states';
import type { ExtensionSettings, ReceiptRecord } from '../shared/types';
import { listReceipts, requeue } from '../storage/db';
import { getSettings } from '../storage/settings';
import { createRecipientWindow } from '../shared/windows';
import { MockBanner, Nav } from '../ui/Chrome';
import { StatusBadge } from '../ui/StatusBadge';

type Filter = 'today' | 'yesterday' | 'custom';

const PAGE_SIZE = 25;

const ACTION_LABELS: Record<ReceiptAction, string> = {
  view: 'View',
  complete_recipient: 'Complete recipient entry',
  retry: 'Retry',
  resend: 'Resend',
};

export function HistoryApp() {
  const [settings, setSettings] = useState<ExtensionSettings | null>(null);
  const [filter, setFilter] = useState<Filter>('today');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [items, setItems] = useState<ReceiptRecord[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    void getSettings().then((s) => {
      setSettings(s);
      const today = dateInZone(new Date(), s.storeTimezone);
      setStartDate(today);
      setEndDate(today);
    });
  }, []);

  useEffect(() => {
    const listener = (message: unknown, sender: chrome.runtime.MessageSender) => {
      if (sender.id === chrome.runtime.id && (message as { type?: string })?.type === 'receipts-changed') {
        setVersion((v) => v + 1);
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  const range = useCallback(() => {
    if (!settings) return null;
    const tz = settings.storeTimezone;
    const today = dateInZone(new Date(), tz);
    if (filter === 'today') return dayRangeUtc(today, today, tz);
    if (filter === 'yesterday') {
      const yesterday = addDays(today, -1);
      return dayRangeUtc(yesterday, yesterday, tz);
    }
    if (!startDate || !endDate || startDate > endDate) return null;
    return dayRangeUtc(startDate, endDate, tz);
  }, [settings, filter, startDate, endDate]);

  const customInvalid = filter === 'custom' && (!startDate || !endDate || startDate > endDate);

  useEffect(() => {
    const bounds = range();
    if (!settings || !bounds) {
      setItems([]);
      setHasMore(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void listReceipts({ storeId: settings.storeId, ...bounds, limit: PAGE_SIZE + 1 }).then((rows) => {
      if (cancelled) return;
      setItems(rows.slice(0, PAGE_SIZE));
      setHasMore(rows.length > PAGE_SIZE);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [settings, range, version]);

  async function loadMore() {
    const bounds = range();
    const last = items[items.length - 1];
    if (!settings || !bounds || !last) return;
    setLoading(true);
    const rows = await listReceipts({
      storeId: settings.storeId,
      ...bounds,
      limit: PAGE_SIZE + 1,
      after: { capturedAtUtc: last.capturedAtUtc, id: last.id },
    });
    setItems((current) => [...current, ...rows.slice(0, PAGE_SIZE)]);
    setHasMore(rows.length > PAGE_SIZE);
    setLoading(false);
  }

  async function act(action: ReceiptAction, record: ReceiptRecord) {
    setMessage(null);
    if (action === 'view' || action === 'complete_recipient') {
      try {
        await createRecipientWindow(record.id);
      } catch {
        setMessage('The receipt window could not be opened.');
      }
      return;
    }
    if (action === 'resend' && !window.confirm('Send this receipt again? The customer will receive a second message.')) {
      return;
    }
    const result = await requeue(record.id, action === 'resend');
    setMessage(result ? 'Queued locally – not yet sent.' : 'This receipt cannot be queued again.');
    setVersion((v) => v + 1);
  }

  if (!settings) return <main className="page">Loading…</main>;

  return (
    <main className="page">
      <Nav current="history" />
      <MockBanner />
      <h1>Receipt history</h1>
      <p className="muted">
        Receipts captured by this browser profile on this checkout device. This is not a list of all store
        sales, and it is not synchronized with other tills. Dates use the store time zone ({settings.storeTimezone}).
      </p>

      <fieldset>
        <legend>Capture date</legend>
        <div className="row">
          {(['today', 'yesterday', 'custom'] as const).map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="filter"
                value={value}
                checked={filter === value}
                onChange={() => setFilter(value)}
              />{' '}
              {value === 'today' ? 'Today' : value === 'yesterday' ? 'Yesterday' : 'Custom range'}
            </label>
          ))}
        </div>
        {filter === 'custom' && (
          <div className="row">
            <div className="field">
              <label htmlFor="start">Start date</label>
              <input id="start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="end">End date (inclusive)</label>
              <input id="end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>
        )}
        {customInvalid && (
          <p className="error" role="alert">
            Choose a start date that is on or before the end date.
          </p>
        )}
      </fieldset>

      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}

      <table>
        <caption className="visually-hidden">Receipts captured on this device</caption>
        <thead>
          <tr>
            <th scope="col">Captured</th>
            <th scope="col">Reference</th>
            <th scope="col">Recipient</th>
            <th scope="col">Status</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((record) => (
            <tr key={record.id}>
              <td>{formatInZone(record.capturedAtUtc, record.storeTimezone)}</td>
              <td>{record.id.slice(0, 8).toUpperCase()}</td>
              <td>{maskRecipient(record.recipient)}</td>
              <td>
                <StatusBadge state={record.state} />
                {record.lastErrorCategory && <div className="muted">{ERROR_MESSAGES[record.lastErrorCategory]}</div>}
              </td>
              <td>
                <div className="row">
                  {allowedActions(record).map((action) => (
                    <button key={action} type="button" onClick={() => void act(action, record)}>
                      {ACTION_LABELS[action]}
                      <span className="visually-hidden"> receipt {record.id.slice(0, 8).toUpperCase()}</span>
                    </button>
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!loading && items.length === 0 && !customInvalid && <p role="status">No receipts were captured in this period.</p>}
      {loading && <p role="status">Loading…</p>}
      {hasMore && !loading && (
        <div className="actions">
          <button type="button" onClick={() => void loadMore()}>
            Load more
          </button>
        </div>
      )}
    </main>
  );
}
