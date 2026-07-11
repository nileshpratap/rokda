import { create } from 'zustand';
import { Transaction } from '../types';
import {
  calculateDailyBudget,
  calculateDailyBalance,
  calculateNetSpends,
} from '../domain/budgetCalculator';
import * as transactionRepo from '../database/transactionRepo';
import * as budgetRepo from '../database/budgetRepo';
import {
  getDaysRemainingIncludingToday,
  getStartOfMonth,
  getStartOfDay,
  isNewDay,
  formatDateForQuery,
} from '../utils/dateUtils';
import { updateWidgetData, triggerWidgetRefresh } from '../widget/WidgetBridge';

export interface BudgetState {
  monthlyBudget: number;
  dailyBudget: number;
  dailyBalance: number;
  netSpends: number;
  todayTransactions: Transaction[];
  lastCalculationDate: Date;

  setMonthlyBudget: (amount: number) => Promise<void>;
  addTransaction: (amount: number, description?: string) => Promise<void>;
  editTransaction: (id: string, amount: number, description?: string) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  refreshDailyBudget: () => Promise<void>;
  refresh: () => Promise<void>;
}

export const useBudgetStore = create<BudgetState>((set, get) => ({
  monthlyBudget: 0,
  dailyBudget: 0,
  dailyBalance: 0,
  netSpends: 0,
  todayTransactions: [],
  lastCalculationDate: new Date(0), // Epoch — ensures isNewDay is true on first launch

  setMonthlyBudget: async (amount: number) => {
    await budgetRepo.setMonthlyBudget(amount);
    set({ monthlyBudget: amount });

    // Recalculate daily budget with new monthly budget
    await get().refreshDailyBudget();

    // Notify widget of updated values
    await updateWidgetData(get().dailyBudget, get().dailyBalance);
    await triggerWidgetRefresh();
  },

  addTransaction: async (amount: number, description?: string) => {
    const transaction = await transactionRepo.create(amount, description);

    const updatedTodayTransactions = [...get().todayTransactions, transaction];

    // Recalculate dailyBalance from updated today's transactions
    const dailyBalance = calculateDailyBalance(
      get().dailyBudget,
      updatedTodayTransactions,
    );

    // Recalculate netSpends from all month's transactions
    const now = new Date();
    const startOfMonth = getStartOfMonth(now);
    const allMonthTransactions = await transactionRepo.getByDateRange(
      formatDateForQuery(startOfMonth),
      formatDateForQuery(now),
    );
    const netSpends = calculateNetSpends(allMonthTransactions);

    set({
      todayTransactions: updatedTodayTransactions,
      dailyBalance,
      netSpends,
    });

    // Notify widget of updated values
    await updateWidgetData(get().dailyBudget, get().dailyBalance);
    await triggerWidgetRefresh();
  },

  editTransaction: async (id: string, amount: number, description?: string) => {
    await transactionRepo.update(id, amount, description);

    // Reload today's transactions to get updated data
    const now = new Date();
    const todayStr = formatDateForQuery(now);
    const updatedTodayTransactions = await transactionRepo.getByDate(todayStr);

    // Recalculate dailyBalance from updated today's transactions
    const dailyBalance = calculateDailyBalance(
      get().dailyBudget,
      updatedTodayTransactions,
    );

    // Recalculate netSpends from all month's transactions
    const startOfMonth = getStartOfMonth(now);
    const allMonthTransactions = await transactionRepo.getByDateRange(
      formatDateForQuery(startOfMonth),
      formatDateForQuery(now),
    );
    const netSpends = calculateNetSpends(allMonthTransactions);

    set({
      todayTransactions: updatedTodayTransactions,
      dailyBalance,
      netSpends,
    });

    // Notify widget of updated values
    await updateWidgetData(get().dailyBudget, get().dailyBalance);
    await triggerWidgetRefresh();
  },

  deleteTransaction: async (id: string) => {
    await transactionRepo.deleteTransaction(id);

    // Reload today's transactions after deletion
    const now = new Date();
    const todayStr = formatDateForQuery(now);
    const updatedTodayTransactions = await transactionRepo.getByDate(todayStr);

    // Recalculate dailyBalance from updated today's transactions
    const dailyBalance = calculateDailyBalance(
      get().dailyBudget,
      updatedTodayTransactions,
    );

    // Recalculate netSpends from all month's transactions
    const startOfMonth = getStartOfMonth(now);
    const allMonthTransactions = await transactionRepo.getByDateRange(
      formatDateForQuery(startOfMonth),
      formatDateForQuery(now),
    );
    const netSpends = calculateNetSpends(allMonthTransactions);

    set({
      todayTransactions: updatedTodayTransactions,
      dailyBalance,
      netSpends,
    });

    // Notify widget of updated values
    await updateWidgetData(get().dailyBudget, get().dailyBalance);
    await triggerWidgetRefresh();
  },

  refreshDailyBudget: async () => {
    const now = new Date();
    const { monthlyBudget } = get();

    // Get all transactions from start of month through yesterday
    const startOfMonth = getStartOfMonth(now);
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);

    let spendsUntilYesterday = 0;

    // Only fetch spends through yesterday if we're past day 1
    if (yesterday.getMonth() === now.getMonth() && yesterday.getDate() >= startOfMonth.getDate()) {
      const transactionsUntilYesterday = await transactionRepo.getByDateRange(
        formatDateForQuery(startOfMonth),
        formatDateForQuery(yesterday),
      );
      spendsUntilYesterday = transactionsUntilYesterday.reduce(
        (sum, t) => sum + t.amount,
        0,
      );
    }

    const daysRemaining = getDaysRemainingIncludingToday(now);
    const dailyBudget = calculateDailyBudget(
      monthlyBudget,
      spendsUntilYesterday,
      daysRemaining,
    );

    // Recalculate daily balance with the new daily budget
    const dailyBalance = calculateDailyBalance(dailyBudget, get().todayTransactions);

    set({
      dailyBudget,
      dailyBalance,
      lastCalculationDate: getStartOfDay(now),
    });
  },

  refresh: async () => {
    const now = new Date();

    // Read monthly budget from DB
    const storedBudget = await budgetRepo.getMonthlyBudget();
    const monthlyBudget = storedBudget ?? 0;

    set({ monthlyBudget });

    // Check if date has changed and call refreshDailyBudget if needed
    const { lastCalculationDate } = get();
    if (isNewDay(lastCalculationDate, now)) {
      await get().refreshDailyBudget();
    }

    // Load today's transactions
    const todayStr = formatDateForQuery(now);
    const todayTransactions = await transactionRepo.getByDate(todayStr);

    // Recalculate dailyBalance and netSpends
    const dailyBalance = calculateDailyBalance(get().dailyBudget, todayTransactions);

    const startOfMonth = getStartOfMonth(now);
    const allMonthTransactions = await transactionRepo.getByDateRange(
      formatDateForQuery(startOfMonth),
      formatDateForQuery(now),
    );
    const netSpends = calculateNetSpends(allMonthTransactions);

    set({
      todayTransactions,
      dailyBalance,
      netSpends,
    });
  },
}));
