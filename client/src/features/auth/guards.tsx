import type { Role } from '@campusspace/shared';
import { Navigate, Outlet, useLocation } from 'react-router';
import { ErrorState, LoadingState } from '../../components/ui/States';
import { normalizeError } from '../../lib/api';
import { useCurrentUser } from './hooks';

interface RedirectState {
  from?: string;
}

/** Only same-app paths are honoured as a post-login destination. */
function safeRedirectTarget(state: unknown): string {
  const from = (state as RedirectState | null)?.from;
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/';
}

/**
 * Layout route for signed-in pages. Anonymous users go to /login (and come back after
 * signing in); signed-in users without one of `roles` see a 403 page.
 */
export function RequireAuth({ roles }: { roles?: readonly Role[] }) {
  const location = useLocation();
  const { data: user, isPending, isError, error, refetch } = useCurrentUser();

  if (isPending) return <LoadingState label="Checking your session…" />;
  if (isError) {
    return (
      <ErrorState
        title="Could not verify your session"
        message={normalizeError(error).message}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!user) {
    const state: RedirectState = { from: location.pathname + location.search };
    return <Navigate to="/login" replace state={state} />;
  }
  if (roles && !roles.includes(user.role)) return <ForbiddenNotice />;
  return <Outlet />;
}

/** Layout route for /login and /register: signed-in users are sent on. */
export function GuestOnly() {
  const location = useLocation();
  const { data: user, isPending } = useCurrentUser();

  if (isPending) return <LoadingState label="Checking your session…" />;
  if (user) return <Navigate to={safeRedirectTarget(location.state)} replace />;
  return <Outlet />;
}

function ForbiddenNotice() {
  return (
    <section role="alert" className="mx-auto max-w-lg py-12 text-center">
      <h1 className="text-2xl font-semibold">Access denied</h1>
      <p className="mt-2 text-slate-600">
        Your account does not have permission to view this page.
      </p>
    </section>
  );
}
