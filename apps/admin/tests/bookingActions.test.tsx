import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmActionDialog } from '../src/components/bookings/ConfirmActionDialog.js';

describe('ConfirmActionDialog', () => {
  it('requires a reason before confirming and disables submit while pending', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const user = userEvent.setup();

    const { rerender } = render(
      <ConfirmActionDialog
        open
        title="Reject Booking"
        summary="Reject RF-123"
        confirmLabel="Reject Request"
        requireReason
        isPending={false}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    // Clicking without reason shows validation error and does not call onConfirm
    await user.click(screen.getByRole('button', { name: /reject request/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/please enter a reason/i);
    expect(onConfirm).not.toHaveBeenCalled();

    // Entering reason calls onConfirm once
    await user.type(screen.getByLabelText(/reason/i), 'Property maintenance');
    await user.click(screen.getByRole('button', { name: /reject request/i }));
    expect(onConfirm).toHaveBeenCalledWith('Property maintenance');

    // While pending, button is disabled (double-click safe)
    rerender(
      <ConfirmActionDialog
        open
        title="Reject Booking"
        summary="Reject RF-123"
        confirmLabel="Reject Request"
        requireReason
        isPending
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
    expect(screen.getByRole('button', { name: /processing/i })).toBeDisabled();
  });
});
