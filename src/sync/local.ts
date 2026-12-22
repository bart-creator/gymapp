import type { SQLiteBindValue } from 'expo-sqlite';

import { expoDb } from '../db/client';
import type { LocalSql } from './engine';

const bind = (p: unknown[]) => p as SQLiteBindValue[];

/** The engine's raw-SQL view of the phone's database. */
export const localSql: LocalSql = {
  all: (sql, params = []) => expoDb.$client.getAllAsync(sql, bind(params)),
  run: async (sql, params = []) => {
    await expoDb.$client.runAsync(sql, bind(params));
  },
  transaction: (task) => expoDb.$client.withTransactionAsync(task),
};
