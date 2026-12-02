import { STATE_LABELS } from '../shared/states';
import type { ReceiptState } from '../shared/types';

/** State is shown as a symbol plus text, never by color alone. */
export function StatusBadge({ state }: { state: ReceiptState }) {
  const { symbol, label } = STATE_LABELS[state];
  return (
    <span className="badge">
      <span aria-hidden="true">{symbol} </span>
      {label}
    </span>
  );
}
