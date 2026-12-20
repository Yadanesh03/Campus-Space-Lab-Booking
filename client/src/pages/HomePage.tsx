import { ErrorState, LoadingState } from '../components/ui/States';
import { useCurrentUser } from '../features/auth/hooks';
import { useHealth } from '../features/system/useHealth';
import { normalizeError } from '../lib/api';

export function HomePage() {
  const health = useHealth();
  const { data: user } = useCurrentUser();

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">
          {user ? `Welcome, ${user.name}` : 'Welcome to CampusSpace'}
        </h1>
        <p className="mt-2 text-slate-600">Find and book rooms and labs across campus.</p>
      </div>

      <div className="max-w-md rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-medium text-slate-700">System status</h2>
        {health.isPending && <LoadingState label="Checking the API…" />}
        {health.isError && (
          <ErrorState
            title="API unavailable"
            message={normalizeError(health.error).message}
            onRetry={() => void health.refetch()}
          />
        )}
        {health.isSuccess && (
          <dl className="mt-2 grid grid-cols-2 gap-1 text-sm">
            <dt className="text-slate-500">API</dt>
            <dd>{health.data.status}</dd>
            <dt className="text-slate-500">Database</dt>
            <dd>{health.data.database}</dd>
            <dt className="text-slate-500">Campus time zone</dt>
            <dd>{health.data.timezone}</dd>
          </dl>
        )}
      </div>
    </section>
  );
}
