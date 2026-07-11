/**
 * Core type definitions for the Rokda Budget Tracker app.
 */

export interface Transaction {
  id: string; // UUID
  amount: number; // Positive number representing expense
  description?: string;
  createdAt: Date;
}

export interface Budget {
  id: number; // Always 1 (single row)
  monthlyAmount: number;
  updatedAt: Date;
}

export interface DailySnapshot {
  dailyBudget: number; // Frozen at midnight
  dailyBalance: number; // dailyBudget - sum(today's transactions)
  netSpends: number; // sum of ALL transactions from day 1 through latest
  todaySpent: number; // sum of today's transaction amounts
}
