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

  // SMS Expense Tracking: Add source column to transactions
  // Using try/catch since ALTER TABLE fails if column already exists
  try {
    await db.executeSql(
      `ALTER TABLE transactions ADD COLUMN source TEXT NOT NULL DEFAULT 'manual';`,
    );
  } catch (_) {
    // Column already exists — safe to ignore
  }

  // SMS Processing Log — deduplication and audit trail
  await db.executeSql(`
    CREATE TABLE IF NOT EXISTS sms_processing_log (
      id TEXT PRIMARY KEY,
      message_body TEXT NOT NULL,
      message_hash TEXT NOT NULL UNIQUE,
      sender TEXT NOT NULL,
      processing_status TEXT NOT NULL DEFAULT 'pending',
      extracted_amount REAL,
      confidence REAL,
      processing_comment TEXT,
      arrived_at TEXT NOT NULL,
      processed_at TEXT
    );
  `);

  await db.executeSql(`
    CREATE INDEX IF NOT EXISTS idx_sms_log_hash ON sms_processing_log(message_hash);
  `);

  await db.executeSql(`
    CREATE INDEX IF NOT EXISTS idx_sms_log_arrived ON sms_processing_log(arrived_at);
  `);

  // SMS Settings — tracking enabled, processing mode
  await db.executeSql(`
    CREATE TABLE IF NOT EXISTS sms_settings (
      id INTEGER PRIMARY KEY DEFAULT 1,
      tracking_enabled INTEGER NOT NULL DEFAULT 0,
      processing_mode TEXT NOT NULL DEFAULT 'confirm',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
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
