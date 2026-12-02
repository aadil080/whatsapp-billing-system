import { isExtensionMessage } from '../shared/messages';
import { expireUnconfirmed } from '../storage/db';
import { UNCONFIRMED_RETENTION_DAYS, getSettings } from '../storage/settings';
import {
  clearRecipientWindow,
  destinationCapabilities,
  exportLocalCopy,
  handlePrintJob,
  listDestinations,
  showRecipientWindow,
} from './print-provider';

// All listeners are registered synchronously at the top level so a revived worker receives its events.

chrome.printerProvider.onGetPrintersRequested.addListener((callback) => {
  callback(listDestinations());
});

chrome.printerProvider.onGetCapabilityRequested.addListener((_printerId, callback) => {
  callback(destinationCapabilities());
});

chrome.printerProvider.onPrintRequested.addListener((job, resultCallback) => {
  void handlePrintJob(job).then(({ result, id }) => {
    // The callback reports local acceptance only, never WhatsApp delivery.
    resultCallback(result as chrome.printerProvider.PrintError);
    if (id) void showRecipientWindow(id);
  });
});

chrome.windows.onRemoved.addListener((windowId) => {
  void clearRecipientWindow(windowId);
});

chrome.action.onClicked.addListener(() => {
  void chrome.tabs.create({ url: chrome.runtime.getURL('history.html') });
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (sender.id !== chrome.runtime.id || !isExtensionMessage(message)) return false;
  if (message.type === 'receipt-confirmed') void exportLocalCopy(message.id).catch(() => undefined);
  return false;
});

async function startup(): Promise<void> {
  await getSettings();
  const cutoff = new Date(Date.now() - UNCONFIRMED_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await expireUnconfirmed(cutoff);
}

chrome.runtime.onInstalled.addListener(() => void startup());
chrome.runtime.onStartup.addListener(() => void startup());
