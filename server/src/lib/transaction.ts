import mongoose, { type ClientSession } from 'mongoose';

/**
 * Runs `work` in a transaction and always ends the session. `withTransaction` retries the
 * whole callback on transient errors such as write conflicts, so `work` must be safe to
 * run again (no side effects outside the session).
 */
export async function inTransaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result: T | undefined;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result as T;
  } finally {
    await session.endSession();
  }
}
