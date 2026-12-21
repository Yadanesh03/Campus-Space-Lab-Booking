import type { BookingDto, UserDto } from '@campusspace/shared';
import { useBookingAction } from './hooks';
import { ReasonConfirm } from './ReasonConfirm';
import { isCancellable } from './status';

/**
 * The status changes this user may make to this booking: approve/reject for admins on a
 * pending request, cancel for the owner or an admin (who must give the owner a reason).
 * Renders nothing when no action applies.
 */
export function BookingActions({
  booking,
  user,
  onDone,
}: {
  booking: BookingDto;
  user: UserDto | null | undefined;
  /** Called after a successful change, e.g. to close a panel. */
  onDone?: () => void;
}) {
  const action = useBookingAction();
  const isOwner = user?.id === booking.user.id;
  const isAdmin = user?.role === 'ADMIN';
  const run =
    (kind: 'approve' | 'reject' | 'cancel') =>
    async (reason: string | undefined): Promise<void> => {
      await action.mutateAsync({ id: booking.id, action: kind, reason });
      onDone?.();
    };

  const canDecide = isAdmin && booking.status === 'PENDING';
  const canCancel = (isOwner || isAdmin) && isCancellable(booking);
  if (!canDecide && !canCancel) return null;

  return (
    <div className="flex flex-wrap gap-3">
      {canDecide && (
        <>
          <ReasonConfirm
            triggerLabel="Approve"
            confirmLabel="Confirm approval"
            variant="primary"
            reasonLabel="Note (optional)"
            pending={action.isPending}
            onConfirm={run('approve')}
          />
          <ReasonConfirm
            triggerLabel="Reject"
            confirmLabel="Confirm rejection"
            variant="danger"
            reasonLabel="Reason (required)"
            reasonRequired
            pending={action.isPending}
            onConfirm={run('reject')}
          />
        </>
      )}
      {canCancel && (
        <ReasonConfirm
          triggerLabel="Cancel booking"
          confirmLabel="Confirm cancel"
          reasonLabel={isOwner ? 'Reason (optional)' : 'Reason (required, sent to the owner)'}
          reasonRequired={!isOwner}
          pending={action.isPending}
          onConfirm={run('cancel')}
        />
      )}
    </div>
  );
}
