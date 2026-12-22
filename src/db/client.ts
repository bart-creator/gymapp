import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import type { DB } from './repo';
import * as schema from './schema';

export const expoDb = drizzle(openDatabaseSync('gym.db'), { schema });
export const db = expoDb as unknown as DB;
