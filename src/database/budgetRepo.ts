import { getDatabase } from './schema';

/**
 * Retrieves the monthly budget amount.
 * Returns null if no budget has been set yet.
 */
export async function getMonthlyBudget(): Promise<number | null> {
  const db = await getDatabase();
  const [results] = await db.executeSql(
    `SELECT monthly_amount FROM budget WHERE id = 1`,
  );

  if (results.rows.length === 0) {
    return null;
  }

  return results.rows.item(0).monthly_amount;
}

/**
 * Sets the monthly budget amount using an upsert (INSERT OR REPLACE) pattern.
 * Always targets the single-row with id=1.
 */
export async function setMonthlyBudget(amount: number): Promise<void> {
  const db = await getDatabase();
  await db.executeSql(
    `INSERT OR REPLACE INTO budget (id, monthly_amount, updated_at) VALUES (1, ?, datetime('now'))`,
    [amount],
  );
}
