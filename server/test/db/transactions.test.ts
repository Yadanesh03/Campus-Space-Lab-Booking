import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';

/**
 * Guards the test infrastructure itself: booking creation depends on
 * multi-document transactions, which only work on a replica set.
 */
const Probe = mongoose.model(
  'TransactionProbe',
  new mongoose.Schema({ label: { type: String, required: true } }),
);

describe('MongoMemoryReplSet', () => {
  it('commits writes made inside a transaction', async () => {
    await mongoose.connection.transaction(async (session) => {
      await Probe.create([{ label: 'committed' }], { session });
    });
    expect(await Probe.countDocuments({ label: 'committed' })).toBe(1);
  });

  it('rolls back writes when the transaction callback throws', async () => {
    await expect(
      mongoose.connection.transaction(async (session) => {
        await Probe.create([{ label: 'rolled-back' }], { session });
        throw new Error('abort');
      }),
    ).rejects.toThrow('abort');
    expect(await Probe.countDocuments({ label: 'rolled-back' })).toBe(0);
  });
});
