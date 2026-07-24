import SQLite from 'react-native-sqlite-storage';

SQLite.enablePromise(true);

const DATABASE_NAME = 'rokda.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;

/**
 * Opens (or creates) the SQLite database and runs the schema migrations.
 * Safe to call multiple times — subsequent calls return the cached instance.
 */
export async function initializeDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }

  const db = await SQLite.openDatabase({
    name: DATABASE_NAME,
    location: 'default',
  });

  await db.executeSql(`
    CREATE TABLE IF NOT EXISTS budget (
      id INTEGER PRIMARY KEY DEFAULT 1,
      monthly_amount REAL NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  await db.executeSql(`
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      amount REAL NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  await db.executeSql(`
    CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date(created_at));
  `);

  dbInstance = db;
  return db;
}

/**
 * Returns the initialized database instance.
 * Throws if `initializeDatabase()` has not been called yet.
 */
export function getDatabase(): SQLite.SQLiteDatabase {
  if (!dbInstance) {
    throw new Error(
      'Database not initialized. Call initializeDatabase() first.',
    );
  }
  return dbInstance;
}
