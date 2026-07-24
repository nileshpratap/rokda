/**
 * Amount Parser — Extracts numeric amount from Indian currency format strings.
 * Handles Rs, INR, ₹, commas, zero-width characters.
 * Ported from scripts/sms-extraction/amountParser.js.
 */

/**
 * Parse a raw amount string into a number.
 * Strips zero-width chars, commas, currency prefixes.
 * Returns null if the result is not a valid positive number.
 */
export function parseAmountString(raw: string): number | null {
  // Remove zero-width characters (Slice uses \u200C etc.)
  let cleaned = raw.replace(/[\u200B-\u200F\u2028-\u202F\u2060\uFEFF]/g, '');

  // Remove commas
  cleaned = cleaned.replace(/,/g, '');

  // Remove currency prefixes
  cleaned = cleaned.replace(/^(Rs\.?\s*|INR\s*|₹\s*)/i, '');

  // Trim whitespace
  cleaned = cleaned.trim();

  const num = parseFloat(cleaned);

  if (isNaN(num) || num <= 0 || !isFinite(num)) {
    return null;
  }

  return num;
}

/**
 * Regex that captures Indian currency amounts in various formats.
 * Global flag — reset lastIndex before use.
 */
export const AMOUNT_REGEX =
  /(?:Rs\.?\s*|INR\s*|₹\s*)([\d,\u200B-\u200F\u2028-\u202F\u2060\uFEFF]+(?:\.\d{1,2})?)/gi;

/**
 * Extracts all currency amounts found in a text body.
 * Returns them in order of appearance.
 */
export function extractAllAmounts(body: string): number[] {
  const amounts: number[] = [];
  AMOUNT_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = AMOUNT_REGEX.exec(body)) !== null) {
    const parsed = parseAmountString(match[1]);
    if (parsed !== null) {
      amounts.push(parsed);
    }
  }

  return amounts;
}
