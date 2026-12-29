import mongoose, { ClientSession } from 'mongoose';
import { env } from './env';

let supportsTransactionsCache: boolean | null = null;

export async function connectDatabase(uri: string = env.MONGODB_URI): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  supportsTransactionsCache = null;
}

export async function disconnectDatabase(): Promise<void> {
  supportsTransactionsCache = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

/**
 * Checks whether the current MongoDB topology supports multi-document ACID transactions
 * (replica set or sharded cluster). Caches the result for the active connection.
 */
export async function checkTransactionSupport(): Promise<boolean> {
  if (supportsTransactionsCache !== null) {
    return supportsTransactionsCache;
  }
  if (!isDatabaseConnected() || !mongoose.connection.db) {
    return false;
  }
  try {
    const admin = mongoose.connection.db.admin();
    const hello = await admin.command({ hello: 1 });
    const supported = Boolean(hello.setName || hello.msg === 'isdbgrid');
    supportsTransactionsCache = supported;
    return supported;
  } catch {
    supportsTransactionsCache = false;
    return false;
  }
}

/**
 * Runs a callback inside a MongoDB transaction when supported by the topology.
 * On standalone deployments where transactions are unsupported, runs without a session
 * and relies on atomic conditional writes & unique indexes in the caller.
 */
export async function withOptionalTransaction<T>(
  fn: (session: ClientSession | null) => Promise<T>
): Promise<{ result: T; usedTransaction: boolean }> {
  const canUseTransactions = await checkTransactionSupport();
  if (!canUseTransactions) {
    const result = await fn(null);
    return { result, usedTransaction: false };
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return { result, usedTransaction: true };
  } catch (err: unknown) {
    const error = err as { code?: number; message?: string };
    // Handle unexpected standalone/transaction-unsupported server response safely
    if (error?.code === 20 || error?.message?.includes('Transaction numbers are only allowed')) {
      supportsTransactionsCache = false;
      const result = await fn(null);
      return { result, usedTransaction: false };
    }
    throw err;
  } finally {
    await session.endSession();
  }
}
