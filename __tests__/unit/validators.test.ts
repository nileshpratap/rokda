import {
  isValidExpenseAmount,
  isValidBudgetAmount,
} from '../../src/domain/validators';

describe('Validators', () => {
  describe('isValidExpenseAmount', () => {
    it('accepts a valid positive integer string', () => {
      expect(isValidExpenseAmount('100')).toBe(true);
    });

    it('accepts a valid positive decimal string', () => {
      expect(isValidExpenseAmount('49.99')).toBe(true);
    });

    it('accepts a string with leading/trailing whitespace around a valid number', () => {
      expect(isValidExpenseAmount('  250  ')).toBe(true);
    });

    it('rejects an empty string', () => {
      expect(isValidExpenseAmount('')).toBe(false);
    });

    it('rejects a whitespace-only string', () => {
      expect(isValidExpenseAmount('   ')).toBe(false);
    });

    it('rejects zero', () => {
      expect(isValidExpenseAmount('0')).toBe(false);
    });

    it('rejects a negative number', () => {
      expect(isValidExpenseAmount('-50')).toBe(false);
    });

    it('rejects non-numeric strings', () => {
      expect(isValidExpenseAmount('abc')).toBe(false);
    });

    it('rejects strings with mixed numbers and letters', () => {
      expect(isValidExpenseAmount('12abc')).toBe(false);
    });

    it('rejects Infinity', () => {
      expect(isValidExpenseAmount('Infinity')).toBe(false);
    });

    it('rejects NaN string', () => {
      expect(isValidExpenseAmount('NaN')).toBe(false);
    });

    it('rejects special characters', () => {
      expect(isValidExpenseAmount('$100')).toBe(false);
    });
  });

  describe('isValidBudgetAmount', () => {
    it('accepts a valid positive integer string', () => {
      expect(isValidBudgetAmount('30000')).toBe(true);
    });

    it('accepts a valid positive decimal string', () => {
      expect(isValidBudgetAmount('25000.50')).toBe(true);
    });

    it('rejects an empty string', () => {
      expect(isValidBudgetAmount('')).toBe(false);
    });

    it('rejects zero', () => {
      expect(isValidBudgetAmount('0')).toBe(false);
    });

    it('rejects a negative number', () => {
      expect(isValidBudgetAmount('-1000')).toBe(false);
    });

    it('rejects non-numeric input', () => {
      expect(isValidBudgetAmount('hello')).toBe(false);
    });

    it('rejects Infinity', () => {
      expect(isValidBudgetAmount('Infinity')).toBe(false);
    });
  });
});
