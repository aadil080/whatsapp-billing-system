export type ExtensionMessage =
  | { type: 'receipts-changed' }
  | { type: 'receipt-confirmed'; id: string };

export function isExtensionMessage(value: unknown): value is ExtensionMessage {
  if (typeof value !== 'object' || value === null) return false;
  const message = value as { type?: unknown; id?: unknown };
  if (message.type === 'receipts-changed') return true;
  return message.type === 'receipt-confirmed' && typeof message.id === 'string';
}

export function sendMessage(message: ExtensionMessage): void {
  // No receiver is a normal condition (e.g. no history page open).
  chrome.runtime.sendMessage(message).catch(() => undefined);
}
