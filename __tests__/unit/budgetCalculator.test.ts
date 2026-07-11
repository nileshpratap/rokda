import {
  calculateDailyBudget,
  calculateDailyBalance,
  calculateNetSpends,
} from '../../src/domain/budgetCalculator';
import { Transaction } from '../../src/types';

describe('BudgetCalculator', () => {
  describe('calculateDailyBudget', () => {
    it('calculates daily budget correctly with no prior spending', () => {
      // 30000 budget, 0 spent, 30 days remaining
      expect(calculateDailyBudget(30000, 0, 30)).toBe(1000);
    });

    it('calculates daily budget correctly with prior spending', () => {
      // 30000 budget, 9000 spent (days 1-9), 21 days remaining
      expect(calculateDailyBudget(30000, 9000, 21)).toBe(1000);
    });

    it('returns higher daily budget when less has been spent', () => {
      // 30000 budget, 3000 spent, 27 days remaining
      expect(calculateDailyBudget(30000, 3000, 27)).toBe(1000);
    });

    it('handles single day remaining', () => {
      // 30000 budget, 29000 spent, 1 day remaining
      expect(calculateDailyBudget(30000, 29000, 1)).toBe(1000);
    });

    it('can return negative daily budget when overspent', () => {
      // 30000 budget, 31000 spent, 1 day remaining
      expect(calculateDailyBudget(30000, 31000, 1)).toBe(-1000);
    });
  });

  describe('calculateDailyBalance', () => {
    it('returns full daily budget when no transactions today', () => {
      expect(calculateDailyBalance(1000, [])).toBe(1000);
    });

    it('subtracts single transaction from daily budget', () => {
      const transactions: Transaction[] = [
        { id: '1', amount: 200, createdAt: new Date() },
      ];
      expect(calculateDailyBalance(1000, transactions)).toBe(800);
    });

    it('subtracts multiple transactions from daily budget', () => {
      const transactions: Transaction[] = [
        { id: '1', amount: 150, createdAt: new Date() },
        { id: '2', amount: 80, createdAt: new Date() },
        { id: '3', amount: 50, createdAt: new Date() },
      ];
      expect(calculateDailyBalance(1000, transactions)).toBe(720);
    });

    it('can return negative balance when overspent today', () => {
      const transactions: Transaction[] = [
        { id: '1', amount: 600, createdAt: new Date() },
        { id: '2', amount: 500, createdAt: new Date() },
      ];
      expect(calculateDailyBalance(1000, transactions)).toBe(-100);
    });
  });

  describe('calculateNetSpends', () => {
    it('returns 0 for empty transactions', () => {
      expect(calculateNetSpends([])).toBe(0);
    });

    it('sums a single transaction', () => {
      const transactions: Transaction[] = [
        { id: '1', amount: 500, createdAt: new Date() },
      ];
      expect(calculateNetSpends(transactions)).toBe(500);
    });

    it('sums multiple transactions', () => {
      const transactions: Transaction[] = [
        { id: '1', amount: 500, createdAt: new Date() },
        { id: '2', amount: 300, createdAt: new Date() },
        { id: '3', amount: 200, createdAt: new Date() },
      ];
      expect(calculateNetSpends(transactions)).toBe(1000);
    });
  });
});
