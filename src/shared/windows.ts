export function recipientWindowUrl(jobId: string): string {
  return chrome.runtime.getURL(`recipient.html?job=${encodeURIComponent(jobId)}`);
}

export async function createRecipientWindow(jobId: string, focused = true): Promise<chrome.windows.Window> {
  const created = await chrome.windows.create({
    url: recipientWindowUrl(jobId),
    type: 'popup',
    width: 620,
    height: 820,
    focused,
  });
  if (!created) throw new Error('The recipient window could not be created.');
  return created;
}
