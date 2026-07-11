import { Transaction } from '../types';

/**
 * Calculate the daily budget based on remaining monthly funds and days left.
 *
 * Formula: (monthlyBudget - spendsUntilYesterday) / daysRemainingIncludingToday
 *
 * This value is frozen at midnight and does not change during the day.
 */
export function calculateDailyBudget(
  monthlyBudget: number,
  spendsUntilYesterday: number,
  daysRemainingIncludingToday: number,
): number {
  return (monthlyBudget - spendsUntilYesterday) / daysRemainingIncludingToday;
}

/**
 * Calculate the daily balance remaining for today.
 *
 * Formula: dailyBudget - sum(todayTransactions.amount)
 *
 * Updates in real-time with each transaction added/edited/deleted today.
 */
export function calculateDailyBalance(
  dailyBudget: number,
  todayTransactions: Transaction[],
): number {
  const todaySpent = todayTransactions.reduce(
    (sum, transaction) => sum + transaction.amount,
    0,
  );
  return dailyBudget - todaySpent;
}

/**
 * Calculate net spends for the current month.
 *
 * Formula: sum(allTransactionsThisMonth.amount)
 *
 * This is the running total of all expenses from day 1 of the month through
 * the latest transaction (including today).
 */
export function calculateNetSpends(
  allTransactionsThisMonth: Transaction[],
): number {
  return allTransactionsThisMonth.reduce(
    (sum, transaction) => sum + transaction.amount,
    0,
  );
}
