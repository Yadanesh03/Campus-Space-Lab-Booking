import { Link, useRouteError } from 'react-router';

/** Shown when rendering a route throws; keeps the app usable instead of a blank screen. */
export function RouteErrorPage() {
  const error = useRouteError();
  const message = error instanceof Error ? error.message : 'An unexpected error occurred.';

  return (
    <section role="alert" className="mx-auto max-w-lg py-16 text-center">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-slate-600">{message}</p>
      <Link to="/" className="mt-4 inline-block text-indigo-700 underline">
        Back to home
      </Link>
    </section>
  );
}
