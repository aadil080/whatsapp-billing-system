# WhatsApp Receipt Sender — Frontend Requirements

**Document date:** December 2, 2026  
**Status:** Proposed specification; implementation has not started  
**Frontend direction:** Chrome browser extension, subject to print-capture proof of concept  
**Primary use case:** A supermarket cashier sends a PDF receipt to a customer through the supermarket's WhatsApp business account.  
**MVP scope:** PDF receipt delivery and history filtered only by capture date.

## 1. Product goal

Replace physical receipt printing when the customer chooses WhatsApp delivery, without changing the supermarket's existing web-based billing application.

The intended cashier experience is:

1. Complete the bill in the existing billing website.
2. Press Ctrl + P to open Chrome's print preview.
3. Select an extension-provided destination named **Send Bill to WhatsApp**.
4. Click Print.
5. See our extension window with a PDF preview and mobile-number field.
6. Confirm the recipient and permission to send the receipt.
7. Click Send.
8. Continue serving the next customer after the confirmed job is safely queued locally.
9. See delivery progress separately; local queueing is not proof of WhatsApp delivery.

Physical printing remains available through the existing printer destination. The extension must not alter or interrupt the billing application's normal checkout operations.

## 2. Changes from the earlier desktop-app design

| Earlier design | Revised extension design |
| --- | --- |
| C# WPF, C++ Qt, or JavaFX desktop frontend | Manifest V3 extension with TypeScript and React |
| Windows virtual printer installed through a native SDK | Investigate Chrome's extension-controlled print destination through the printerProvider API |
| Printer listed across Windows applications | Destination is scoped to Chrome's print preview, not Windows-wide printing |
| Native desktop installer and printer-driver deployment | Browser extension installation, subject to store distribution and browser policy |
| SQLite for local records | IndexedDB for receipt records and queued PDF blobs |
| App-managed PDF directory under Windows Local AppData | Browser Downloads subfolders for optional PDF exports; IndexedDB for managed local queueing |
| DPAPI available directly to the application | No direct DPAPI access in a pure extension; use browser-appropriate session handling |
| Desktop tray process | Event-driven extension service worker and a dedicated extension window |
| Desktop UI history | Extension history screen with capture-date filtering |
| Native helper potentially built into the product | No native helper in the initial extension MVP |

The backend direction remains ASP.NET Core on .NET 10, PostgreSQL, authenticated HTTPS endpoints, durable background processing, and Meta's official WhatsApp Cloud API.

**Do not purchase a printer SDK or build a native desktop frontend until the browser print-capture prototype has been evaluated.** A native fallback would be a separate architecture decision, not an assumed MVP dependency.

## 3. Confirmed capabilities and validation boundaries

### 3.1 Documented capabilities

Chrome's printerProvider API exposes events to:

- Supply extension-controlled printers/destinations.
- Return destination capabilities.
- Receive selected print jobs.
- Receive document data as a Blob, including application/pdf when PDF support is declared.

Chrome documents IndexedDB as a persistent option for extension data, including files and blobs. Its downloads API supports paths relative to the user's Downloads directory, including subdirectories. Native messaging can connect an extension to a separately installed application.

### 3.2 What is not yet proven for our product

The following require a real-browser proof of concept:

- Destination discovery and selection in the approved installed Chrome release on Windows.
- Correct operation of printerProvider in our Manifest V3 implementation, including receipt of usable PDF data after worker restarts.
- Completion of the print callback and opening of the recipient window without leaving print preview blocked.
- Preservation of the supermarket's complete receipt layout and all pages.
- Correct operation on the supermarket's actual checkout PC and browser policies.
- Behavior with multiple tabs, repeated print operations, cancelled jobs, and browser restarts.

Documentation and Chromium source support investigation of this route; they are not a substitute for these deployment tests.

### 3.3 Scope boundaries

- This destination does not register a Windows system printer.
- It is not available automatically in Word, standalone PDF readers, or other desktop software.
- Edge compatibility is a separate qualification exercise.
- The standard print job does not provide a guaranteed billing transaction ID or source-tab URL. Do not invent these fields from the document title.
- Receiving a printed PDF is not guaranteed to preserve the exact original PDF bytes. Chrome may render a new print document. Preserve the received document without further rewriting.
- This is an explicit user-selected print destination, not background interception of every bill or every print action.

## 4. Supported environments

### Primary target

- Windows 11 and qualified Windows 10 installations.
- A maintained Chrome release that passes the proof-of-concept and production test matrix.
- Desktop/laptop checkout devices; begin qualification on x64.

### Support policy

- Pin a minimum Chrome version after validating the required APIs and implementation.
- Confirm the actual Windows edition, build, browser version, and enterprise policies before the first pilot.
- For Windows 10, account for applicable ESU coverage or supported LTSC lifecycle rather than claiming all Windows 10 installations remain supported.
- Do not support Windows 8 or 8.1 in the MVP.
- Do not assume Firefox, Safari, mobile browsers, or Edge work identically.
- A browser extension reduces native runtime and driver dependencies; it does not repair an unsupported operating system or outdated browser.

## 5. Proposed frontend technology stack

| Area | Proposed choice | Requirement |
| --- | --- | --- |
| Extension platform | Manifest V3 | All required APIs must pass prototype tests |
| Language | TypeScript | Strict typing for job records, messages, and API contracts |
| UI | React | Dedicated recipient and history screens |
| Build | Vite with extension build configuration | Package all executable code locally |
| PDF preview | PDF.js | Bundle its worker and dependencies; do not rely on remote scripts |
| Local receipt records | IndexedDB | Transactional persistence of metadata and pending PDF blobs |
| Settings | Extension storage | Nonsecret preferences and configuration |
| Authentication | OAuth 2.0 / OpenID Connect with PKCE | Managed identity provider; Auth0 remains the proposed provider |
| Browser login flow | Chrome identity API | Registered extension-specific callback and validated OAuth state |
| HTTP | Fetch from trusted extension contexts | Authenticated HTTPS calls to the backend |
| Unit/component testing | Vitest and React Testing Library | Proposed tooling, not installed or verified in a project yet |
| Browser testing | Playwright where extension APIs permit, plus actual Chrome tests | Do not treat automation alone as proof of printer integration |

React is for the visible interface only. Print capture, storage, and network orchestration must be separate logical modules so a screen closing does not discard a job.

Do not add a separate web dashboard, Redux, a native desktop framework, OCR library, or browser-side SQL engine without a demonstrated requirement.

## 6. Frontend architecture

### Logical modules

1. **Print provider:** advertises the destination, returns capabilities, receives selected PDF jobs, and completes print callbacks.
2. **Extension service worker:** registers event listeners, routes jobs, coordinates persistence, uploads, and recovery.
3. **Recipient window:** previews the PDF, accepts the mobile number, records confirmation, and shows queueing feedback.
4. **History window:** lists receipt records and filters by capture date.
5. **Storage layer:** owns IndexedDB schema, transactions, migrations, and cleanup rules.
6. **Authentication client:** runs login, manages session state, and supplies access tokens to backend requests.
7. **Backend client:** implements the agreed receipt upload and status contracts.
8. **Optional PDF export:** saves a local copy using the browser's downloads API.

### Architectural rules

- Use a dedicated extension window or tab for recipient entry. Do not make a toolbar action popup the only working interface.
- Keep event listeners registered in the service worker's initialization path.
- Do not store the only copy of a job, PDF, upload result, or OAuth transaction in a global variable.
- Persist the incoming PDF and record before acknowledging successful local acceptance of a print job.
- Complete print callbacks after local acceptance, not after WhatsApp delivery.
- After accepting the print job locally, open the recipient window. If window creation fails, retain the receipt and expose it in history as requiring recipient entry.
- Do not rely on side-panel opening APIs accepting a print event as a user gesture; validate before choosing a side-panel-only UX.
- Distinguish a successful print callback from successful receipt delivery.
- The extension talks to our backend. It must not contain Meta app secrets, system-user tokens, or reusable WhatsApp API credentials.

## 7. Print destination and PDF capture requirements

### Destination discovery

- Advertise one clearly named destination: Send Bill to WhatsApp.
- Use a stable destination identifier within the extension.
- Return valid capabilities declaring PDF support.
- Validate that extension destinations are not blocked by browser policy.
- Avoid unnecessary USB permissions; this destination is not controlling a physical USB printer.

### Receipt fidelity

- Keep the complete print document, including every page.
- Test A4 and relevant receipt-width layouts, including 58 mm/80 mm where used.
- Test long receipts, page breaks, fonts, logos, QR codes, and barcodes.
- Check scaling, margins, orientation, and browser-added headers/footers.
- Do not silently default every receipt to A4 if that damages the store's existing layout.
- Store and send the received PDF. Preview rendering must not replace the original stored document with an image or rewritten PDF.
- Do not extract invoice dates, totals, product information, or customer details from the PDF in the MVP.

### Validation

- Check that PDF data exists and is nonempty.
- Check content type, basic PDF validity, and an agreed file-size limit.
- Perform authoritative upload validation on the backend as well; frontend checks are not a security boundary.
- The backend must publish the effective size limit, which must not exceed the selected WhatsApp media/template constraints.
- Handle password-protected, unreadable, empty, unsupported, or oversized documents clearly.
- For the MVP, block sending when the PDF cannot be validated or previewed. Retain the capture with an actionable error rather than sending a receipt the cashier cannot verify.
- Treat titles, filenames, and metadata as untrusted input.

## 8. Screens and cashier experience

### 8.1 Sign-in screen

- Explain that the cashier is signing into our receipt-sending service, not into the billing website or the customer's WhatsApp.
- Provide a user-initiated sign-in action.
- Display the signed-in staff member and selected store once authenticated.
- Explain expired sessions and provide a sign-in action without losing a captured receipt.

### 8.2 Store/device setup

- Bind the browser profile installation to an authorized store/checkout device.
- Obtain store timezone, permitted actions, WhatsApp readiness, and limits from the backend.
- Show whether WhatsApp onboarding/template setup is ready.
- Store selection must be restricted to server-authorized memberships.
- Owners manage setup; cashiers must not edit WhatsApp credentials or assign themselves store access.

### 8.3 Recipient and preview window

Display:

- Store identity.
- PDF preview and page count when available.
- Capture date/time in the store's timezone.
- Mobile-number field with an explicit country-code selection/default.
- Read-back of the normalized recipient number before sending.
- Explicit confirmation that the customer wants this receipt through WhatsApp.
- Send and Cancel actions.
- Job status and an actionable error area.

Behavior:

- Focus the mobile-number field and support keyboard-only use.
- Do not reuse a previous customer's number automatically.
- Do not select a customer by guessing from an existing receipt title.
- Validate the number format and normalize to E.164. Format validation does not prove number ownership or WhatsApp availability.
- Do not require a customer account or OTP for the MVP.
- Disable duplicate Send actions while the confirmed job is being committed or uploaded.
- Release the cashier after confirmed local persistence, with a clearly labelled Queued state.
- If the recipient window closes before confirmation, retain the captured receipt without sending it.
- Handle several captured bills without mixing PDFs, mobile numbers, or confirmations. Keep a separate job identity for each capture.
- Prevent an incoming second job from overwriting the active customer's form or stealing focus during entry. Queue it for subsequent handling.

### 8.4 History screen

Include only the agreed date-based filtering:

- Today.
- Yesterday.
- Custom inclusive start/end dates.

List:

- Capture date/time.
- Local receipt reference.
- Masked recipient number, when present.
- Sending status.
- Actions permitted for that state: View, Complete recipient entry, Retry, or explicitly confirmed Resend.

Requirements:

- Filter using capture date in the store's configured timezone.
- Store capture timestamps in UTC and preserve the timezone context used for display/filtering.
- Do not substitute the upload date for the capture date when a receipt was queued offline.
- Use indexed queries and pagination rather than scanning downloaded folders. Index by authorized store context, capture timestamp, and stable receipt ID for deterministic ordering.
- Restrict local history to the signed-in authorized context; do not show a different store's cached receipts after an account/store switch.
- Clearly define history as records captured by this extension, not all supermarket sales.
- Treat browser-profile history and server-side store history as different scopes. The MVP local screen should not imply synchronization across tills.
- Do not include product filters, phone-number filters, sales totals, revenue charts, annotations, loyalty tools, or marketing campaigns in the MVP.

### 8.5 Accessibility and keyboard operation

- Support the full capture-confirm-send flow without a mouse.
- Use labelled inputs, visible keyboard focus, and accessible error/status announcements.
- Do not communicate sending status through color alone.
- Support Windows display scaling and browser zoom without hiding Send, Cancel, or the recipient field.
- Use readable contrast and touch-friendly controls for checkout screens.
- Do not steal keyboard focus from an active receipt when another capture arrives.
- Require an explicit Send action; do not send solely because a field lost focus.

### 8.6 Settings and diagnostics

- Show store/device identity, extension version, connection/session status, and WhatsApp readiness.
- Expose local-copy preference and the applicable retention policy.
- Allow sign-out without silently deleting unsent receipts.
- Provide concise diagnostics using job references and error categories, without full phone numbers or PDF contents.
- Advanced configuration should not clutter the cashier's sending screen.

## 9. Local persistence and PDF files

### 9.1 IndexedDB is the managed local store

Use IndexedDB for:

- Captured PDF blobs that are waiting for recipient confirmation or server acceptance.
- Receipt metadata and delivery-state records.
- Upload/recovery information needed after worker or browser restarts.

Persist the job and its PDF together transactionally where practical. Do not display Queued until the confirmed sending intent and required PDF are committed.

Proposed receipt-record fields:

| Field | Purpose |
| --- | --- |
| Local receipt/job ID | Unique identifier generated for this capture |
| Schema version | Safe data migrations |
| Store ID and device ID | Authorized ownership/context |
| Captured-at UTC | Date history and ordering |
| Store timezone | Correct local date interpretation |
| Document title | Optional display-only, untrusted metadata |
| MIME type, byte size, page count | Validation and display; page count may be unavailable |
| PDF reference/blob | Local content needed before successful server acceptance |
| Normalized recipient | Restricted sensitive field, populated after entry |
| Consent/confirmation timestamp | Evidence of explicit receipt-sending confirmation |
| Current state | Accurate operational status |
| Idempotency key | Safe repeated upload of the same confirmed job |
| Backend receipt ID | Server-side identity after acceptance |
| Delivery attempt/reference | Track retry/resend without inflating receipt counts |
| Last error category | User-facing recovery information |
| Updated-at timestamp | Reconciliation and display |
| Optional download ID | Link to an exported copy, not an unrestricted filesystem handle |

Never use a phone number as a filename or primary record identifier.

### 9.2 Optional filesystem copies

The browser downloads API can save PDF copies into a date-organized subfolder of the user's Downloads directory. Use unique receipt IDs in filenames and account for configured download policies/prompts.

Limitations:

- The extension cannot use this API to choose arbitrary absolute Windows paths.
- Knowing a downloaded file's local path does not grant permission to read its contents later.
- A user can move or delete exported copies.
- Downloads-history availability is not a substitute for our own receipt records.
- Downloaded PDFs are ordinary local files, not an automatically encrypted vault.

The managed pending job must not depend on reading the exported PDF back from disk.

If automatic management of a custom directory becomes mandatory, assess a separately installed native-messaging helper. That would reintroduce installer, permissions, update, filesystem-security, and OS-compatibility requirements and is outside this MVP.

### 9.3 Quota, retention, and recovery

- Handle storage quota exhaustion before reporting that a job has been safely queued.
- Never automatically purge an unsent confirmed job or its only PDF copy.
- Set limits and retention for unconfirmed captures to prevent unlimited accumulation; make cleanup behavior visible and avoid unexpected deletion.
- After server acceptance, local PDF removal is governed by the approved retention/preview policy, not merely by a generic success flag.
- If we remove a local PDF, define whether later preview is available through authorized server retrieval or no longer available. Do not leave a misleading View action.
- Request expanded storage permissions only if measured requirements justify them.
- Browser-profile deletion or extension uninstallation can remove IndexedDB data. Do not market extension storage as a permanent backup.
- Test schema migrations with pending jobs present.

## 10. Authentication, authorization, and session handling

### Staff identities

Use the proposed managed OIDC provider with Authorization Code + PKCE through the browser identity flow.

Requirements:

- Register callback URLs for the actual published extension IDs and each qualified browser distribution.
- Validate OAuth state, PKCE, and OIDC nonce where applicable.
- Preserve a short-lived pending authentication transaction across worker shutdown as required by the chosen implementation, without exposing it to content scripts.
- Do not embed a client secret in the extension.
- Store short-lived API access tokens in trusted extension session storage, not page storage or sync storage.
- Treat session storage as lifecycle-limited storage, not as OS-encrypted credential storage.
- Select and validate the renewal strategy with the identity provider. If refresh tokens are issued, use rotation and explicit protected-handling rules; do not casually persist them in ordinary local storage.
- If renewal fails, require sign-in while preserving the receipt and recipient entry.
- Sign-out clears session credentials. Define whether already accepted backend jobs continue; normally acceptance means processing continues independently.
- Offline local capture may be possible for an enrolled installation; upload and sending require a valid authorized session.

### Roles

- **Owner:** store/device setup and authorized configuration/history management.
- **Cashier:** capture, recipient confirmation, sending, and allowed receipt-history actions.

Backend authorization must validate token issuer, audience, expiry, store membership, device enrollment/revocation, and action permissions. Frontend role hiding is only a UX feature, not authorization.

### WhatsApp identity

- Customer receipt messages must use the supermarket's authorized WhatsApp business identity.
- Meta credentials and token renewal remain backend responsibilities.
- Owner WhatsApp onboarding is separate from cashier sign-in.
- For a multi-business commercial product, Meta onboarding/app-review requirements must be resolved by the backend/product workstream before rollout.

## 11. Sending state machine

| State | Meaning | Allowed next action |
| --- | --- | --- |
| Captured | PDF stored; recipient not confirmed | Preview, enter recipient, cancel |
| Queued locally | PDF and confirmed sending intent persisted | Upload when online and authorized |
| Uploading | Transfer to backend in progress | Wait; recover using the same job identity if interrupted |
| Queued on server | Backend confirms durable PDF and job acceptance | Backend processing; query status |
| Accepted by provider | Meta returned a message reference | Wait for status updates; not proof of delivery |
| Sent | Provider's sent status recorded | Wait for delivered/failed status |
| Delivered | Provider delivery confirmation recorded | View; explicitly confirmed resend if permitted |
| Failed | A known local/server/provider failure | Appropriate state-aware recovery |
| Needs attention | Outcome uncertain, session/setup problem, or manual recovery needed | Reconcile or complete required action |
| Cancelled | Unsent capture/intention cancelled | No sending; retention follows policy |

Rules:

- Print acceptance, local queueing, server acceptance, provider acceptance, and customer delivery are different events.
- Repeated upload of the same confirmed job reuses its idempotency key.
- Explicit resend is a new delivery attempt associated with the original receipt, with explicit user confirmation.
- Do not assume a timeout means Meta did not send the message.
- Do not promise exactly-once external delivery. Use duplicate prevention and reconciliation, and avoid blind retries for uncertain outcomes.
- Backend webhook processing must handle duplicates and out-of-order events without regressing Delivered to Sent.
- A new print event generates a new capture ID. Without a reliable billing transaction ID, the extension cannot perfectly deduplicate separate reprints of the same bill.

## 12. Backend interface requirements

These are proposed contracts for agreement with backend implementation, not existing endpoints.

### Configuration/session context

The backend must provide:

- Authorized store membership and selected device/store context.
- Store display name and timezone.
- Staff permissions.
- WhatsApp account/template readiness.
- Effective PDF-size and sending limits.
- Retention and recovery policies.

### Receipt submission

A proposed authenticated receipt-submission endpoint accepts:

- PDF bytes, not a local file path.
- Stable local job/idempotency identifier.
- Authorized store/device context, validated server-side.
- Capture timestamp and timezone context.
- Normalized recipient.
- Explicit receipt-delivery confirmation information.

Return durable server acceptance only after the backend can recover both the job and its PDF following a restart. If permanent cloud archiving is optional, temporary durable server-side PDF staging is still required for queued processing until the provider can consume the media.

The response should contain a backend receipt reference, initial state, and a way to obtain current status. It must not claim delivery merely because the upload succeeded.

### Status and document access

- Provide authenticated status retrieval for accepted receipt IDs.
- Reconcile active jobs on extension startup, after authentication recovery, and when history is opened.
- Use bounded status checks while relevant UI is open; do not keep a service worker alive indefinitely solely to poll.
- Provide authorized document retrieval only if server-side preview/archive is part of the selected retention policy.
- Reject cross-store access even if a client guesses a valid receipt ID.

### Error contract

Return stable error categories for:

- Unauthenticated/expired session.
- Unauthorized store/device or revoked installation.
- Invalid/oversized PDF.
- Invalid recipient.
- WhatsApp onboarding/template unavailable.
- Rate limit/quota reached.
- Temporary upload/service failure.
- Uncertain provider-send outcome.

User messages should be actionable without exposing internal responses, tokens, or customer data.

## 13. Low-latency and reliability requirements

The goal is a responsive checkout experience, not a promise of instantaneous external delivery.

- Run no heavy synchronous PDF processing on the UI thread.
- Preview lazily and render only the pages needed; preserve the stored PDF.
- Keep React and dependencies lean, with no external script fetches on the critical path.
- Persist locally before releasing the cashier.
- Begin uploads only after recipient/permission confirmation.
- Upload asynchronously with stable job IDs and bounded retries.
- Transfer control to a durable backend worker after server acceptance.
- Keep cloud API, storage, and database in a nearby common region.
- Avoid backend scale-to-zero on the critical acceptance path if measured cold starts disrupt checkout.
- Use IndexedDB indexes for date history and paginate results.
- Recover from service-worker termination and browser restarts by reading persisted records.
- Resume local queued work when the browser is running, online, and authenticated. Do not promise processing while the browser is closed.
- Handle PDF storage, upload, authentication, and provider outages independently.

Measure separately:

1. Print submission to PDF receipt by extension.
2. PDF receipt to usable recipient window.
3. Send confirmation to durable local queueing.
4. Upload to durable backend acceptance.
5. Backend acceptance to provider acceptance.
6. Provider acceptance to delivery confirmation.

Set performance acceptance thresholds after measuring representative checkout PCs and receipt sizes. Do not invent benchmark results or treat Meta delivery latency as fully controlled by the frontend.

## 14. Security and privacy requirements

### Permission plan

- printerProvider: advertise the destination and receive explicitly selected print jobs.
- storage: store nonsecret configuration and trusted session state.
- identity: support the registered staff authentication flow.
- downloads: request only if local PDF export is enabled; explain that it saves receipt copies.
- Backend host access: restrict cross-origin network access to our configured backend origin and any specifically required authentication endpoints.
- offscreen: add only if a validated implementation needs a document context for Blob URLs or related browser operations; do not assume the service worker has DOM APIs.
- alarms: add only if needed for event-driven recovery scheduling. Persist jobs and recheck them when triggered; do not use in-memory timers as the durable scheduler.
- Do not request broad tabs, all-sites, debugger, USB, or nativeMessaging permissions by default. Any additional permission needs a documented use and deployment review.

### Data and application security

- HTTPS for backend traffic.
- Minimum extension permissions, requested with clear purpose.
- No all-sites access unless a separately justified integration requires it. Print-provider capture does not inherently require scraping the billing website.
- Explicit customer receipt-delivery confirmation; no automatic marketing enrollment.
- Recipient read-back/confirmation to reduce wrong-number disclosure.
- No Meta credentials or application secrets in the extension bundle.
- No remote executable JavaScript, dynamic downloaded code, or remote PDF.js workers.
- A restrictive content security policy and locally packaged dependencies.
- Treat document titles, PDF contents, page messages, and server text as untrusted.
- Never render an untrusted title/error as raw HTML.
- Keep tokens and sensitive internal messages unavailable to content scripts and web pages.
- If any website integration/message bridge is later added, validate sender identity and payloads; do not expose arbitrary authenticated fetch, filesystem, or sending operations.
- Keep original receipt bytes unchanged after capture.
- Do not log full mobile numbers, access tokens, PDF content, or sensitive PDF URLs.
- Mask recipient numbers in routine history and diagnostics.
- Browser profile storage is not automatically a secure credential vault. Define encryption/key management, retention, and shared-PC access requirements before production; do not claim DPAPI protection without a native component.
- Document that exported PDF files are ordinary files and may be visible to users with filesystem access.
- Use backend authorization and private staging/storage for uploaded receipts.
- Define what happens to unconfirmed receipts, unsent confirmed jobs, and sent receipts on sign-out, store change, profile removal, and uninstallation.
- Complete browser-store privacy disclosures and organizational review before distribution.

## 15. Testing and acceptance criteria

### Print capture

- Destination appears in qualified Chrome print preview without installing a Windows printer driver.
- Selecting the destination and clicking Print produces the complete PDF.
- PDF receipt is persisted before successful print acknowledgement.
- Recipient window opens, or the captured receipt remains recoverable in history.
- Physical print destination continues to work unchanged.
- Cancelled print preview does not send anything.
- A4, receipt-width, long/multipage, image-heavy, and QR/barcode receipts remain usable.
- Print callback behavior is correct after service-worker shutdown/revival.

### Recipient and sending

- No previous customer's mobile number carries into a new capture.
- Invalid input is rejected; country code is visible.
- No upload/sending occurs before required confirmation.
- Double-clicking Send does not create two backend jobs for the same confirmed capture.
- Two bills from different tabs cannot exchange recipients or PDFs.
- Session expiry preserves pending work.
- Offline jobs resume without a new implicit customer confirmation or duplicate job creation.
- Known failures are distinguishable from uncertain provider outcomes.

### Storage and history

- Browser/worker restart preserves pending PDFs and records.
- Quota/full-storage failure never reports successful local queueing.
- Today/Yesterday/custom-range filters use store-local capture dates correctly across midnight.
- Offline capture retains its capture date after a later upload.
- Moving/deleting an exported PDF does not corrupt the managed queue.
- Missing local preview data is handled accurately.
- Database migrations preserve pending jobs.
- Retention cleanup does not silently discard the only copy of an unsent confirmed receipt.

### Authentication/security

- Login callbacks and PKCE are validated for the actual extension ID.
- A cashier cannot access another store by changing client-provided IDs.
- Revoked devices cannot submit new jobs.
- No Meta secrets, tokens, or customer content appear in logs or packaged source maps.
- Only necessary permissions are requested.
- Shared-profile access and sign-out behavior match the approved privacy model.

### Browser/platform qualification

- Test actual approved Chrome on the initial Windows 10/11 pilot machines.
- Test extension installation, update, profile restart, managed-browser policies, and disabled extension behavior.
- Qualify Edge separately if later included.
- Use automated tests for logic and screens, but manually validate the real print-dialog integration as well.

## 16. Distribution, updates, and operations

- Choose a reviewed Chrome Web Store or approved managed-enterprise distribution route.
- Do not use permanent developer-mode loading as the commercial deployment plan.
- Investigate organizational extension restrictions before promising effortless installation.
- Publish a privacy policy and accurate permission justification.
- Keep extension IDs stable; authentication callbacks depend on them.
- Version data schemas independently from UI changes and migrate safely.
- Preserve pending jobs across updates.
- Include extension/backend versions and non-sensitive job references in diagnostics.
- Monitor failures in capture, local persistence, upload, authentication, and delivery separately.
- A native helper is not required for the initial plan; if one is added later, define signed installation and secure origin-restricted messaging separately.

## 17. MVP exclusions

The following are deliberately not included:

- Product-level extraction, OCR, or invoice-text parsing.
- Sales totals, profit/revenue reporting, or claims to represent every store sale.
- Filters other than capture date.
- Annotations and custom tags.
- Loyalty, offers, or marketing campaigns.
- Payment links or payment reconciliation.
- Customer account creation or OTP verification.
- A Windows-wide printer driver.
- Automatic arbitrary-folder scanning or management.
- Native tray application/helper.
- Guaranteed cross-browser compatibility.
- Automatic synchronized history across checkout PCs.
- Permanent cloud receipt archive by default.

A backend store/job registry is still required for authorization and reliable sending, even if cross-device history and permanent archiving are excluded.

## 18. Implementation sequence and decision gates

### Gate 1 — Real Chrome print-capture proof of concept

Validate destination registration, capabilities, PDF reception, Manifest V3 worker behavior, local persistence, print acknowledgement, and recipient-window opening using the supermarket's receipt and checkout PC.

If this fails, investigate the specific failure before choosing a different route. Do not assume website scraping, an alternate print API, or a native driver will be needed until the cause is known.

### Gate 2 — Local frontend flow

Build PDF preview, recipient confirmation, IndexedDB queue, date history, multiple-job handling, and offline/restart recovery. Use clearly labelled mock backend states during this stage; do not imply live WhatsApp sending.

### Gate 3 — Authentication and backend acceptance

Implement store/device authorization, PKCE login, session recovery, PDF submission, idempotent acceptance, and status reconciliation against agreed backend contracts.

### Gate 4 — Real WhatsApp delivery

Use an authorized test business account and approved receipt template. Validate document sending, status webhooks, known failures, uncertain outcomes, and retry/resend behavior. The backend performs media upload and sending.

### Gate 5 — Pilot readiness

Complete security review, storage/retention decisions, browser-store distribution, update testing, Windows/browser qualification, and measurements on actual checkout hardware.

No code, dependencies, browser extensions, cloud resources, or paid SDKs have been installed by creation of this document.

## 19. Decisions needed before production

1. Actual supermarket Windows edition/build and installed Chrome version.
2. Whether the checkout browser is managed and allows printer-provider extensions.
3. Required receipt paper sizes and representative PDF samples.
4. Final minimum Chrome version and whether Edge is required.
5. Whether browser Downloads copies are sufficient or a custom directory is mandatory.
6. Local PDF/metadata retention and shared-PC access policy.
7. Whether post-send preview needs local retention or authorized temporary server retrieval.
8. Authentication provider configuration and session-renewal strategy.
9. Meta business onboarding, template, media constraints, and commercial app-review path.
10. Backend API contracts and durable staging/acceptance semantics.
11. Handling of device-clock errors; preserve capture and server-received timestamps rather than silently treating them as the same event.
12. Whether x86 qualification is necessary based on customer hardware.

## 20. Reference documentation

### Browser extension

- [Chrome printerProvider API](https://developer.chrome.com/docs/extensions/reference/api/printerProvider)
- [Chromium printerProvider permission/platform configuration](https://github.com/chromium/chromium/blob/main/extensions/common/api/_permission_features.json)
- [Chromium extension printer handler](https://github.com/chromium/chromium/blob/main/chrome/browser/ui/webui/print_preview/extension_printer_handler.cc)
- [Chrome extension service-worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)
- [Chrome downloads API](https://developer.chrome.com/docs/extensions/reference/api/downloads)
- [Chrome identity API](https://developer.chrome.com/docs/extensions/reference/api/identity)
- [Chrome native messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging)

### Authentication and WhatsApp

- [Auth0 Authorization Code with PKCE](https://auth0.com/docs/get-started/authentication-and-authorization-flow/authorization-code-flow-with-pkce)
- [Meta WhatsApp template fundamentals](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview.md/)
- [Meta WhatsApp webhooks](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview.md/)

### Platform lifecycle

- [Windows 10 commercial Extended Security Updates](https://learn.microsoft.com/en-us/windows/whats-new/extended-security-updates)
- [Windows 8.1 end of support](https://learn.microsoft.com/en-us/lifecycle/announcements/windows-8-1-end-support-january-2023)

References document platform behavior. The exact printer integration and deployment compatibility remain subject to the proof-of-concept gates above.
