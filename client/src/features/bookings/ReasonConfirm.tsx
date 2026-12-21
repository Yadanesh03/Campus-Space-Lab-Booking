import { useId, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';

/**
 * Two-step confirmation with a reason box, used for cancel / approve / reject.
 * Shows the trigger button until clicked, then an inline form.
 */
export function ReasonConfirm({
  triggerLabel,
  confirmLabel,
  variant = 'secondary',
  reasonLabel,
  reasonRequired = false,
  pending,
  onConfirm,
}: {
  triggerLabel: string;
  confirmLabel: string;
  variant?: 'primary' | 'secondary' | 'danger';
  reasonLabel: string;
  reasonRequired?: boolean;
  pending: boolean;
  /** Resolve to close the form; reject to keep it open (the error is toasted by the hook). */
  onConfirm: (reason: string | undefined) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  if (!open) {
    return (
      <Button variant={variant} className="px-3 py-1.5" onClick={() => setOpen(true)}>
        {triggerLabel}
      </Button>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = reason.trim();
    if (reasonRequired && trimmed.length < 3) {
      setError('Give a reason of at least 3 characters');
      return;
    }
    onConfirm(trimmed || undefined).then(
      () => {
        setOpen(false);
        setReason('');
      },
      () => undefined,
    );
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <div>
        <label htmlFor={id} className="block text-xs font-medium text-slate-600">
          {reasonLabel}
        </label>
        <input
          id={id}
          value={reason}
          maxLength={500}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => {
            setReason(e.target.value);
            setError(null);
          }}
          className="mt-1 w-56 rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        />
        {error && (
          <p id={`${id}-error`} className="mt-1 text-xs text-red-600">
            {error}
          </p>
        )}
      </div>
      <Button
        type="submit"
        variant={variant === 'secondary' ? 'danger' : variant}
        className="px-3 py-1.5"
        loading={pending}
        loadingText="Saving…"
      >
        {confirmLabel}
      </Button>
      <Button variant="secondary" className="px-3 py-1.5" onClick={() => setOpen(false)}>
        Back
      </Button>
    </form>
  );
}
