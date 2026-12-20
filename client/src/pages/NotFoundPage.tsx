import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section className="py-12 text-center">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-slate-600">The page you are looking for does not exist.</p>
      <Link to="/" className="mt-4 inline-block text-indigo-700 underline">
        Back to home
      </Link>
    </section>
  );
}
