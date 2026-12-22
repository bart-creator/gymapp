import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import { taskQueue } from './queue';
import type { DB } from './repo';
import * as schema from './schema';

export const expoDb = drizzle(openDatabaseSync('gym.db'), { schema });
export const db = expoDb as unknown as DB;

const enqueue = taskQueue();

/** Runs several writes as one: either all land or none do. Waits for any other transaction; never nest these. */
export const inTransaction = (task: () => Promise<void>) => enqueue(() => expoDb.$client.withTransactionAsync(task));
