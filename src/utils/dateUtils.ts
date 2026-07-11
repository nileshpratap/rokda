/**
 * Date utility functions for budget calculations.
 * All functions are pure with no side effects.
 */

/**
 * Returns the number of days remaining in the month, including the given date.
 * Example: June 10 → 21 (June has 30 days, 30 - 10 + 1 = 21)
 */
export function getDaysRemainingIncludingToday(date: Date): number {
  const year = date.getFullYear();
  const month = date.getMonth();
  const dayOfMonth = date.getDate();
  // Day 0 of next month gives the last day of the current month
  const totalDaysInMonth = new Date(year, month + 1, 0).getDate();
  return totalDaysInMonth - dayOfMonth + 1;
}

/**
 * Returns a new Date representing the first day of the month at 00:00:00.000.
 */
export function getStartOfMonth(date: Date): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), 1);
  return result;
}

/**
 * Returns a new Date representing the same date at 00:00:00.000.
 */
export function getStartOfDay(date: Date): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return result;
}

/**
 * Returns true if the two dates are on different calendar days.
 */
export function isNewDay(lastCalculationDate: Date, currentDate: Date): boolean {
  return (
    lastCalculationDate.getFullYear() !== currentDate.getFullYear() ||
    lastCalculationDate.getMonth() !== currentDate.getMonth() ||
    lastCalculationDate.getDate() !== currentDate.getDate()
  );
}

/**
 * Formats a date as 'YYYY-MM-DD' for SQLite queries.
 */
export function formatDateForQuery(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
