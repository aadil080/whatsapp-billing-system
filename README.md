# Send Bill to WhatsApp (frontend)

Manifest V3 Chrome extension (TypeScript, React, Vite, PDF.js). It adds a **Send Bill to WhatsApp** print destination, previews the captured PDF, collects the customer's mobile number and queues the receipt locally in IndexedDB.

Current stage: Gates 1–2 of the requirements plan. No backend, sign-in or WhatsApp sending exists yet; the UI is labelled as mock mode.

## Commands

- `npm install`
- `npm run build` – typecheck and build to `dist/`
- `npm run dev` – rebuild on change
- `npm test` – Vitest

## Load for testing

1. Run `npm run build`.
2. Open `chrome://extensions`, enable Developer mode, choose **Load unpacked** and select `dist/`.
3. On any page press Ctrl + P and choose **Send Bill to WhatsApp**.

The print destination, PDF reception, service-worker revival and receipt layout must still be validated in real Chrome on the checkout PC (Gate 1).
