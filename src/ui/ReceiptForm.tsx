import { useState, type FormEvent } from 'react';
import { COUNTRIES, normalizePhone } from '../lib/phone';

interface Props {
  defaultDialCode: string;
  /** False when the PDF could not be previewed; sending is blocked. */
  canSend: boolean;
  busy: boolean;
  error?: string | null;
  onSend: (recipientE164: string) => void;
  onCancel: () => void;
}

/** Mount with a `key` per receipt so a previous customer's number can never carry over. */
export function ReceiptForm({ defaultDialCode, canSend, busy, error, onSend, onCancel }: Props) {
  const [dialCode, setDialCode] = useState(defaultDialCode);
  const [number, setNumber] = useState('');
  const [consent, setConsent] = useState(false);
  const [touched, setTouched] = useState(false);

  const phone = normalizePhone(number, dialCode);
  const showPhoneError = touched && !phone.ok && number.trim() !== '';

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (phone.ok && consent && canSend && !busy) onSend(phone.e164);
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="row">
        <div className="field">
          <label htmlFor="country">Country code</label>
          <select id="country" value={dialCode} onChange={(e) => setDialCode(e.target.value)}>
            {COUNTRIES.map((c) => (
              <option key={c.iso} value={c.dialCode}>
                {c.name} (+{c.dialCode})
              </option>
            ))}
          </select>
        </div>
        <div className="field grow">
          <label htmlFor="mobile">Customer mobile number</label>
          <input
            id="mobile"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            autoFocus
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            onBlur={() => setTouched(true)}
            aria-invalid={showPhoneError}
            aria-describedby="mobile-help"
          />
        </div>
      </div>

      <div id="mobile-help" aria-live="polite">
        {phone.ok ? (
          <p className="readback">
            Send to: <span>{phone.e164}</span>
          </p>
        ) : (
          showPhoneError && (
            <p className="error" role="alert">
              {phone.reason}
            </p>
          )
        )}
      </div>

      <div className="consent">
        <input
          id="consent"
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        <label htmlFor="consent">
          The customer has asked to receive this receipt on WhatsApp
          {phone.ok ? ` at ${phone.e164}` : ''}.
        </label>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="actions">
        <button type="submit" className="primary" disabled={busy || !canSend || !phone.ok || !consent}>
          {busy ? 'Queuing…' : 'Send'}
        </button>
        <button type="button" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}
