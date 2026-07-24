/**
 * Validation Layer — Validates extraction outputs before creating expenses.
 * Never trust model/regex output blindly.
 */

import { ExtractionResult, ValidationResult } from './types';

const MAX_AMOUNT = 10_00_000; // 10 lakh INR

/**
 * Validate an extraction result.
 * Returns { valid: true } or { valid: false, reason: "..." }.
 */
export function validateExtraction(result: ExtractionResult): ValidationResult {
  if (result.amount === null || result.amount === undefined) {
    return { valid: false, reason: 'Amount is null or undefined' };
  }

  if (typeof result.amount !== 'number') {
    return { valid: false, reason: 'Amount is not a number' };
  }

  if (isNaN(result.amount)) {
    return { valid: false, reason: 'Amount is NaN' };
  }

  if (!isFinite(result.amount)) {
    return { valid: false, reason: 'Amount is not finite' };
  }

  if (result.amount <= 0) {
    return { valid: false, reason: `Amount must be positive, got ${result.amount}` };
  }

  if (result.amount < 0.01) {
    return { valid: false, reason: `Amount below minimum (0.01), got ${result.amount}` };
  }

  if (result.amount > MAX_AMOUNT) {
    return { valid: false, reason: `Amount exceeds maximum (${MAX_AMOUNT}), got ${result.amount}` };
  }

  return { valid: true };
}
