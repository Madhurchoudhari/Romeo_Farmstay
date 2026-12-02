import { useEffect, useState } from 'react';
import { Button } from '../ui/Primitives.js';

interface ConfirmActionDialogProps {
  open: boolean;
  title: string;
  summary: string;
  confirmLabel: string;
  variant?: 'primary' | 'danger';
  requireReason?: boolean;
  reasonLabel?: string;
  isPending?: boolean;
  onConfirm: (reason: string) => Promise<void> | void;
  onCancel: () => void;
}

export function ConfirmActionDialog({
  open,
  title,
  summary,
  confirmLabel,
  variant = 'danger',
  requireReason = true,
  reasonLabel = 'Reason',
  isPending = false,
  onConfirm,
  onCancel,
}: ConfirmActionDialogProps) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setReason('');
      setError('');
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (requireReason && reason.trim().length < 2) {
      setError('Please enter a reason (at least 2 characters).');
      return;
    }
    setError('');
    await onConfirm(reason.trim());
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-md rounded-lg border border-border bg-surface p-6 shadow-xl">
        <h2 id="confirm-dialog-title" className="font-serif text-xl font-semibold text-ink">
          {title}
        </h2>
        <p className="mt-2 text-sm text-ink-muted">{summary}</p>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          {requireReason && (
            <div>
              <label
                htmlFor="confirm-reason-input"
                className="block text-xs font-semibold uppercase tracking-wide text-ink-muted"
              >
                {reasonLabel} <span className="text-rose-700">*</span>
              </label>
              <textarea
                id="confirm-reason-input"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Provide a clear reason for audit history..."
                className="mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink"
              />
              {error && (
                <p role="alert" className="mt-1 text-xs text-rose-700">
                  {error}
                </p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onCancel} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" variant={variant} disabled={isPending}>
              {isPending ? 'Processing...' : confirmLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
