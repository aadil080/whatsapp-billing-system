// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReceiptForm } from './ReceiptForm';

afterEach(cleanup);

function setup(overrides: Partial<Parameters<typeof ReceiptForm>[0]> = {}) {
  const onSend = vi.fn();
  render(
    <ReceiptForm defaultDialCode="91" canSend busy={false} onSend={onSend} onCancel={() => undefined} {...overrides} />,
  );
  return { onSend, send: screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement };
}

describe('ReceiptForm', () => {
  it('focuses the mobile field and starts empty', () => {
    setup();
    const input = screen.getByLabelText('Customer mobile number') as HTMLInputElement;
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('');
  });

  it('requires a valid number and explicit consent before sending', () => {
    const { onSend, send } = setup();
    expect(send.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Customer mobile number'), { target: { value: '9876543210' } });
    expect(screen.getByText('+919876543210')).toBeTruthy();
    expect(send.disabled).toBe(true);

    fireEvent.click(screen.getByRole('checkbox'));
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    expect(onSend).toHaveBeenCalledWith('+919876543210');
  });

  it('blocks sending while busy or when the preview failed', () => {
    const { send } = setup({ canSend: false });
    fireEvent.change(screen.getByLabelText('Customer mobile number'), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByRole('checkbox'));
    expect(send.disabled).toBe(true);
  });
});
