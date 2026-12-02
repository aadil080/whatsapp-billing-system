import { useEffect, useState } from 'react';
import { COUNTRIES } from '../lib/phone';
import { STATE_LABELS } from '../shared/states';
import type { ExtensionSettings, ReceiptState } from '../shared/types';
import { countByState } from '../storage/db';
import { UNCONFIRMED_RETENTION_DAYS, getSettings, saveSettings } from '../storage/settings';
import { MockBanner, Nav } from '../ui/Chrome';

export function SettingsApp() {
  const [settings, setSettings] = useState<ExtensionSettings | null>(null);
  const [counts, setCounts] = useState<Partial<Record<ReceiptState, number>>>({});
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void getSettings().then(async (s) => {
      setSettings(s);
      setCounts(await countByState(s.storeId));
    });
  }, []);

  async function toggleExport(enabled: boolean) {
    setMessage(null);
    if (enabled) {
      const granted = await chrome.permissions.request({ permissions: ['downloads'] });
      if (!granted) {
        setMessage('The downloads permission was not granted, so no copies will be saved.');
        return;
      }
    }
    setSettings(await saveSettings({ exportLocalCopy: enabled }));
  }

  async function changeCountry(dialCode: string) {
    setSettings(await saveSettings({ defaultDialCode: dialCode }));
  }

  if (!settings) return <main className="page">Loading…</main>;

  const manifest = chrome.runtime.getManifest();
  const countEntries = Object.entries(counts) as [ReceiptState, number][];

  return (
    <main className="page">
      <Nav current="settings" />
      <MockBanner />
      <h1>Settings and diagnostics</h1>

      <h2>Identity and status</h2>
      <dl>
        <dt>Store</dt>
        <dd>{settings.storeName}</dd>
        <dt>Store time zone</dt>
        <dd>{settings.storeTimezone}</dd>
        <dt>Device ID</dt>
        <dd>{settings.deviceId.slice(0, 8).toUpperCase()}</dd>
        <dt>Extension version</dt>
        <dd>{manifest.version}</dd>
        <dt>Session</dt>
        <dd>Not signed in – sign-in is not available yet.</dd>
        <dt>WhatsApp readiness</dt>
        <dd>Unknown – no backend is connected.</dd>
      </dl>

      <h2>Preferences</h2>
      <div className="field">
        <label htmlFor="default-country">Default country code</label>
        <select id="default-country" value={settings.defaultDialCode} onChange={(e) => void changeCountry(e.target.value)}>
          {COUNTRIES.map((c) => (
            <option key={c.iso} value={c.dialCode}>
              {c.name} (+{c.dialCode})
            </option>
          ))}
        </select>
      </div>
      <div className="consent">
        <input
          id="export"
          type="checkbox"
          checked={settings.exportLocalCopy}
          onChange={(e) => void toggleExport(e.target.checked)}
        />
        <label htmlFor="export">
          Save a PDF copy of each confirmed receipt in the Downloads folder (WhatsApp Receipts, one folder per
          date). Copies are ordinary files and may be visible to anyone with access to this computer.
        </label>
      </div>
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}

      <h2>Retention</h2>
      <ul>
        <li>
          Captures that are never confirmed are cancelled after {UNCONFIRMED_RETENTION_DAYS} days. Their PDF is
          removed and the record stays in history as Cancelled.
        </li>
        <li>Confirmed receipts that have not been sent are never removed automatically.</li>
        <li>Clearing browser data or uninstalling the extension removes locally stored receipts.</li>
      </ul>

      <h2>Diagnostics</h2>
      <p className="muted">Counts only. No phone numbers or receipt contents are shown here.</p>
      {countEntries.length === 0 ? (
        <p>No receipts have been captured on this device.</p>
      ) : (
        <ul>
          {countEntries.map(([state, count]) => (
            <li key={state}>
              {STATE_LABELS[state].label}: {count}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
