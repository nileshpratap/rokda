import {
  getDaysRemainingIncludingToday,
  getStartOfMonth,
  getStartOfDay,
  isNewDay,
  formatDateForQuery,
} from '../../src/utils/dateUtils';

describe('getDaysRemainingIncludingToday', () => {
  it('returns 21 for June 10 (30 - 10 + 1)', () => {
    const date = new Date(2024, 5, 10); // June 10, 2024
    expect(getDaysRemainingIncludingToday(date)).toBe(21);
  });

  it('returns 1 on the last day of the month', () => {
    const date = new Date(2024, 0, 31); // January 31
    expect(getDaysRemainingIncludingToday(date)).toBe(1);
  });

  it('returns total days in month on the first day', () => {
    const date = new Date(2024, 1, 1); // February 1, 2024 (leap year)
    expect(getDaysRemainingIncludingToday(date)).toBe(29);
  });

  it('handles leap year February correctly', () => {
    const date = new Date(2024, 1, 29); // Feb 29, 2024
    expect(getDaysRemainingIncludingToday(date)).toBe(1);
  });

  it('handles non-leap year February correctly', () => {
    const date = new Date(2023, 1, 1); // Feb 1, 2023
    expect(getDaysRemainingIncludingToday(date)).toBe(28);
  });
});

describe('getStartOfMonth', () => {
  it('returns first day of the month at midnight', () => {
    const date = new Date(2024, 5, 15, 14, 30, 45); // June 15, 2:30:45 PM
    const result = getStartOfMonth(date);
    expect(result.getFullYear()).toBe(2024);
    expect(result.getMonth()).toBe(5);
    expect(result.getDate()).toBe(1);
    expect(result.getHours()).toBe(0);
    expect(result.getMinutes()).toBe(0);
    expect(result.getSeconds()).toBe(0);
    expect(result.getMilliseconds()).toBe(0);
  });

  it('does not mutate the original date', () => {
    const date = new Date(2024, 5, 15, 14, 30);
    const original = date.getTime();
    getStartOfMonth(date);
    expect(date.getTime()).toBe(original);
  });
});

describe('getStartOfDay', () => {
  it('returns same date at midnight', () => {
    const date = new Date(2024, 5, 15, 14, 30, 45, 123);
    const result = getStartOfDay(date);
    expect(result.getFullYear()).toBe(2024);
    expect(result.getMonth()).toBe(5);
    expect(result.getDate()).toBe(15);
    expect(result.getHours()).toBe(0);
    expect(result.getMinutes()).toBe(0);
    expect(result.getSeconds()).toBe(0);
    expect(result.getMilliseconds()).toBe(0);
  });

  it('does not mutate the original date', () => {
    const date = new Date(2024, 5, 15, 14, 30);
    const original = date.getTime();
    getStartOfDay(date);
    expect(date.getTime()).toBe(original);
  });
});

describe('isNewDay', () => {
  it('returns false for same calendar day', () => {
    const date1 = new Date(2024, 5, 15, 8, 0);
    const date2 = new Date(2024, 5, 15, 23, 59);
    expect(isNewDay(date1, date2)).toBe(false);
  });

  it('returns true for different days', () => {
    const date1 = new Date(2024, 5, 15, 23, 59);
    const date2 = new Date(2024, 5, 16, 0, 0);
    expect(isNewDay(date1, date2)).toBe(true);
  });

  it('returns true for different months same day number', () => {
    const date1 = new Date(2024, 4, 15);
    const date2 = new Date(2024, 5, 15);
    expect(isNewDay(date1, date2)).toBe(true);
  });

  it('returns true for different years', () => {
    const date1 = new Date(2023, 11, 31, 23, 59);
    const date2 = new Date(2024, 0, 1, 0, 0);
    expect(isNewDay(date1, date2)).toBe(true);
  });
});

describe('formatDateForQuery', () => {
  it('formats date as YYYY-MM-DD', () => {
    const date = new Date(2024, 5, 15); // June 15, 2024
    expect(formatDateForQuery(date)).toBe('2024-06-15');
  });

  it('pads single-digit month and day with zeros', () => {
    const date = new Date(2024, 0, 5); // January 5, 2024
    expect(formatDateForQuery(date)).toBe('2024-01-05');
  });

  it('handles December 31 correctly', () => {
    const date = new Date(2024, 11, 31); // December 31, 2024
    expect(formatDateForQuery(date)).toBe('2024-12-31');
  });
});
