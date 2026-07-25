import { getDatabase } from './schema';
import { Transaction } from '../types';

/**
 * Generate a UUID v4 without relying on crypto.getRandomValues()
 * which is not available in React Native's Hermes engine.
 */
function generateUUID(): string {
  let d = Date.now();
  let d2 =
    (typeof performance !== 'undefined' && performance.now && performance.now() * 1000) || 0;
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    let r = Math.random() * 16;
    if (d > 0) {
      r = (d + r) % 16 | 0;
      d = Math.floor(d / 16);
    } else {
      r = (d2 + r) % 16 | 0;
      d2 = Math.floor(d2 / 16);
    }
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Maps a raw SQLite row to a Transaction object.
 */
function mapRowToTransaction(row: any): Transaction {
  return {
    id: row.id,
    amount: row.amount,
    description: row.description ?? undefined,
    createdAt: new Date(row.created_at),
  };
}

/**
 * Creates a new transaction with the given amount and optional description.
 * Generates a UUID for the ID and sets created_at to the current timestamp.
 */
export async function create(
  amount: number,
  description?: string,
): Promise<Transaction> {
  const db = await getDatabase();
  const id = generateUUID();
  const now = new Date();
  // Store as local datetime string (YYYY-MM-DD HH:MM:SS) to match
  // formatDateForQuery which also uses local time. This avoids UTC offset
  // issues where transactions after 5:30 PM IST would be stored as next UTC day.
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  const createdAt = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;

  await db.executeSql(
    `INSERT INTO transactions (id, amount, description, created_at) VALUES (?, ?, ?, ?)`,
    [id, amount, description ?? null, createdAt],
  );

  return {
    id,
    amount,
    description,
    createdAt: now,
  };
}

/**
 * Retrieves a transaction by its ID. Returns null if not found.
 */
export async function getById(id: string): Promise<Transaction | null> {
  const db = await getDatabase();
  const [results] = await db.executeSql(
    `SELECT id, amount, description, created_at FROM transactions WHERE id = ?`,
    [id],
  );

  if (results.rows.length === 0) {
    return null;
  }

  return mapRowToTransaction(results.rows.item(0));
}

/**
 * Retrieves all transactions for a given date (format: 'YYYY-MM-DD').
 */
export async function getByDate(date: string): Promise<Transaction[]> {
  const db = await getDatabase();
  const [results] = await db.executeSql(
    `SELECT id, amount, description, created_at FROM transactions WHERE date(created_at) = ?`,
    [date],
  );

  const transactions: Transaction[] = [];
  for (let i = 0; i < results.rows.length; i++) {
    transactions.push(mapRowToTransaction(results.rows.item(i)));
  }
  return transactions;
}

/**
 * Retrieves all transactions within a date range (inclusive).
 * Dates should be in 'YYYY-MM-DD' format.
 */
export async function getByDateRange(
  startDate: string,
  endDate: string,
): Promise<Transaction[]> {
  const db = await getDatabase();
  const [results] = await db.executeSql(
    `SELECT id, amount, description, created_at FROM transactions WHERE date(created_at) >= ? AND date(created_at) <= ?`,
    [startDate, endDate],
  );

  const transactions: Transaction[] = [];
  for (let i = 0; i < results.rows.length; i++) {
    transactions.push(mapRowToTransaction(results.rows.item(i)));
  }
  return transactions;
}

/**
 * Updates an existing transaction's amount and description.
 * Returns the updated transaction. Throws if the transaction is not found.
 */
export async function update(
  id: string,
  amount: number,
  description?: string,
): Promise<Transaction> {
  const db = await getDatabase();

  await db.executeSql(
    `UPDATE transactions SET amount = ?, description = ? WHERE id = ?`,
    [amount, description ?? null, id],
  );

  const updated = await getById(id);
  if (!updated) {
    throw new Error(`Transaction with id ${id} not found`);
  }
  return updated;
}

/**
 * Deletes a transaction by its ID.
 */
export async function deleteTransaction(id: string): Promise<void> {
  const db = await getDatabase();
  await db.executeSql(`DELETE FROM transactions WHERE id = ?`, [id]);
}
