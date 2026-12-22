import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import type { DB } from './repo';
import * as schema from './schema';

export const expoDb = drizzle(openDatabaseSync('gym.db'), { schema });
export const db = expoDb as unknown as DB;

/** Runs several writes as one: either all land or none do. */
export const inTransaction = (task: () => Promise<void>) => expoDb.$client.withTransactionAsync(task);
