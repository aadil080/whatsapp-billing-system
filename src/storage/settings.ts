import type { ExtensionSettings } from '../shared/types';

const KEY = 'settings';

/** Retention for captures that were never confirmed, shown to staff in Settings. */
export const UNCONFIRMED_RETENTION_DAYS = 7;

// Placeholder identity until store/device binding comes from the backend.
function defaults(): ExtensionSettings {
  return {
    storeId: 'mock-store',
    storeName: 'Mock store (not connected to a backend)',
    deviceId: crypto.randomUUID(),
    storeTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    defaultDialCode: '91',
    exportLocalCopy: false,
  };
}

export async function getSettings(): Promise<ExtensionSettings> {
  const stored = (await chrome.storage.local.get(KEY))[KEY] as Partial<ExtensionSettings> | undefined;
  const settings = { ...defaults(), ...stored };
  // Persist once so the generated device ID stays stable.
  if (!stored?.deviceId) await chrome.storage.local.set({ [KEY]: settings });
  return settings;
}

export async function saveSettings(patch: Partial<ExtensionSettings>): Promise<ExtensionSettings> {
  const next = { ...(await getSettings()), ...patch };
  await chrome.storage.local.set({ [KEY]: next });
  return next;
}
