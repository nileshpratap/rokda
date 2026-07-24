/**
 * Pattern Engine — Regex-based amount extraction from known bank SMS formats.
 * Ported from scripts/sms-extraction/patternEngine.js.
 */

import { ExtractionResult, PatternDefinition } from './types';
import { parseAmountString } from './AmountParser';
import { ICICI_PATTERNS } from './patterns/icici';
import { SLICE_PATTERNS } from './patterns/slice';
import { KOTAK_PATTERNS } from './patterns/kotak';
import { AIRTEL_PATTERNS } from './patterns/airtel';
import { AXIO_PATTERNS } from './patterns/axio';

/**
 * All registered patterns, sorted by priority at module load.
 */
const ALL_PATTERNS: PatternDefinition[] = [
  ...ICICI_PATTERNS,
  ...SLICE_PATTERNS,
  ...KOTAK_PATTERNS,
  ...AIRTEL_PATTERNS,
  ...AXIO_PATTERNS,
].sort((a, b) => b.priority - a.priority);

/**
 * Attempt to extract transaction amount from SMS using known bank patterns.
 * Returns null if no pattern matches.
 * Confidence: 0.95 for bank-specific matches.
 */
export function extractAmount(
  body: string,
  sender: string,
): ExtractionResult | null {
  for (const pattern of ALL_PATTERNS) {
    if (!pattern.senderPattern.test(sender)) {
      continue;
    }

    const amountMatch = pattern.amountPattern.exec(body);
    if (!amountMatch) {
      continue;
    }

    const amount = parseAmountString(amountMatch[1]);
    if (amount === null) {
      continue;
    }

    let merchant = '';
    if (pattern.merchantPattern) {
      const merchantMatch = pattern.merchantPattern.exec(body);
      if (merchantMatch) {
        merchant = merchantMatch[1].trim();
      }
    }

    return {
      amount,
      confidence: 0.95,
      currency: 'INR',
      bankName: pattern.bankName,
      merchant,
      transactionType: pattern.transactionType,
      rawMatch: amountMatch[0],
    };
  }

  return null;
}

/**
 * Generic fallback extraction for unknown bank formats.
 * Tries common debit patterns without sender-specific matching.
 * Confidence: 0.70 (lower certainty).
 */
export function extractAmountGeneric(body: string): ExtractionResult | null {
  const genericPatterns: RegExp[] = [
    /(?:debited|debit)\s*(?:for\s*)?(?:Rs\.?\s*|INR\s*|₹\s*)([\d,]+(?:\.\d{1,2})?)/i,
    /(?:Rs\.?\s*|INR\s*|₹\s*)([\d,]+(?:\.\d{1,2})?)\s*(?:debited|debit)/i,
    /(?:Rs\.?\s*|INR\s*|₹\s*)([\d,\u200B-\u200F\u2028-\u202F\u2060\uFEFF]+(?:\.\d{1,2})?)\s*sent from/i,
    /Sent\s*(?:Rs\.?\s*|INR\s*|₹\s*)([\d,]+(?:\.\d{1,2})?)\s*from/i,
    /(?:Rs\.?\s*|INR\s*|₹\s*)([\d,]+(?:\.\d{1,2})?)\s*spent/i,
    /amount of Rs\.?\s*([\d,]+(?:\.\d{1,2})?).*has been debited/i,
    /Payment of Rs\.?\s*([\d,]+(?:\.\d{1,2})?).*has been/i,
    /Pay Later credit of Rs\.?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ];

  for (const pattern of genericPatterns) {
    const match = pattern.exec(body);
    if (match) {
      const amount = parseAmountString(match[1]);
      if (amount !== null) {
        return {
          amount,
          confidence: 0.70,
          currency: 'INR',
          bankName: 'Unknown',
          merchant: '',
          transactionType: 'unknown',
          rawMatch: match[0],
        };
      }
    }
  }

  return null;
}

/**
 * Export ALL_PATTERNS for testing purposes (round-trip property tests).
 */
export { ALL_PATTERNS };
