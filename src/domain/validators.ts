/**
 * Input validators for expense and budget amounts.
 *
 * Both validators share the same logic: the input string must parse to
 * a finite positive number (> 0). They are kept as separate functions
 * for semantic clarity at the call site.
 */

/**
 * Validate an expense amount entered as a string.
 *
 * Rejects: empty strings, whitespace, non-numeric characters, negative
 * numbers, zero, NaN, and Infinity.
 *
 * @param input - Raw string from the text input field
 * @returns true if the input represents a valid positive expense amount
 */
export function isValidExpenseAmount(input: string): boolean {
  return isPositiveNumericString(input);
}

/**
 * Validate a budget amount entered as a string.
 *
 * Rejects: empty strings, whitespace, non-numeric characters, negative
 * numbers, zero, NaN, and Infinity.
 *
 * @param input - Raw string from the text input field
 * @returns true if the input represents a valid positive budget amount
 */
export function isValidBudgetAmount(input: string): boolean {
  return isPositiveNumericString(input);
}

/**
 * Internal helper: checks that a string represents a finite positive number.
 */
function isPositiveNumericString(input: string): boolean {
  if (input === null || input === undefined) {
    return false;
  }

  // Reject empty or whitespace-only strings
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return false;
  }

  // parseFloat is too lenient (e.g. "123abc" → 123), so we use Number()
  // which rejects trailing non-numeric characters.
  const value = Number(trimmed);

  // Reject NaN, Infinity, -Infinity, zero, and negative numbers
  if (!Number.isFinite(value)) {
    return false;
  }

  if (value <= 0) {
    return false;
  }

  return true;
}
