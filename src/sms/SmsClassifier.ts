/**
 * SMS Classifier — Determines if an SMS is a debit, credit, OTP, promo, or unrelated.
 * Ported from scripts/sms-extraction/classifier.js (100% accuracy on labeled corpus).
 */

import { SmsCategory, ClassificationResult } from './types';

const BANK_SENDER_PATTERNS: Record<string, string> = {
  ICICIT: 'ICICI Bank',
  SLCBNK: 'Slice',
  KOTAKB: 'Kotak Bank',
  AIRBNK: 'Airtel Payments Bank',
  AxioPe: 'Axio Pay Later',
  axioPL: 'Axio Pay Later',
  axioFS: 'Axio Pay Later',
  HDFCBK: 'HDFC Bank',
  SBIINB: 'SBI',
  AXISBK: 'Axis Bank',
};

const DEBIT_KEYWORDS: RegExp[] = [
  /\bdebited\b/i,
  /\bdebit\b/i,
  /\bsent from a\/c\b/i,
  /\bSent Rs/i,
  /\bspent\b/i,
  /\bpaid\b/i,
  /\bpurchase\b/i,
  /\bwithdraw/i,
  /\bCASH WDL\b/i,
  /\bNFS\*CASH/i,
  /\bPay Later credit of Rs/i,
];

const CREDIT_KEYWORDS: RegExp[] = [
  /\bcredited\b/i,
  /\breceived in.*A\/c\b/i,
  /\bReceived Rs/i,
  /\brefund\b/i,
  /\bcashback\b/i,
];

const OTP_PATTERNS: RegExp[] = [
  /\b\d{4,8}\b.*\b(OTP|One Time Password|verification|Password)\b/i,
  /\b(OTP|One Time Password|verification)\b.*\b\d{4,8}\b/i,
  /\bDON'T SHARE:\s*\d{4,8}\b/i,
];

const NOT_DEBITED_PATTERNS: RegExp[] = [
  /\bnot debited\b/i,
  /\bis not debited\b/i,
  /\bwill be debited\b/i,
  /\bpayment.*was not completed\b/i,
  /\bcould not be completed\b/i,
  /\bcongratulations on protecting\b/i,
  /\bsuccessfully updated on your\b/i,
  /\bdeclined as\b/i,
  /\bregistration on.*has started\b/i,
  /\bRevised.*Fee.*is updated\b/i,
  /\bplease enable.*Auto-Debit\b/i,
  /\bhas been delivered\b/i,
  /\bmandate.*is successf/i,
  /\bpremium of Rs.*is due\b/i,
  /\bWe hope you love your purchase\b/i,
];

const PROMO_PATTERNS: RegExp[] = [
  /\b\d+%\s*OFF\b/i,
  /\bRs\.?\s*\d+\s*OFF\b/i,
  /\bshopping till\b/i,
];

const UPI_LITE_SUMMARY = /carried out \d+ transactions worth Rs \d+/i;

const MANDATE_PATTERNS: RegExp[] = [
  /\bMandate\b.*\bcreated\b/i,
  /\bmandate.*revoked\b/i,
  /\bAutoPayMandate\b/i,
  /\bUPI AutoPay Mandate\n/i,
];

const INTERNAL_TRANSFER_PATTERNS: RegExp[] = [
  /transferred Rs.*from Emergency fund to slice/i,
];

function identifyBank(sender: string): string | undefined {
  for (const [code, name] of Object.entries(BANK_SENDER_PATTERNS)) {
    if (sender.includes(code)) {
      return name;
    }
  }
  return undefined;
}

/**
 * Classify an SMS message into one of: debit, credit, otp, promo, unrelated.
 * This function is total — it never throws and always returns a valid category.
 */
export function classifySms(body: string, sender: string): ClassificationResult {
  const bankName = identifyBank(sender);

  // OTP first (highest priority)
  for (const p of OTP_PATTERNS) {
    if (p.test(body)) {
      return { category: 'otp', bankName };
    }
  }

  // Promo
  for (const p of PROMO_PATTERNS) {
    if (p.test(body)) {
      return { category: 'promo', bankName };
    }
  }

  // "not debited" / failed / future transactions
  for (const p of NOT_DEBITED_PATTERNS) {
    if (p.test(body)) {
      return { category: 'unrelated', bankName };
    }
  }

  // UPI Lite summaries
  if (UPI_LITE_SUMMARY.test(body)) {
    return { category: 'unrelated', bankName };
  }

  // Mandate patterns
  for (const p of MANDATE_PATTERNS) {
    if (p.test(body)) {
      return { category: 'unrelated', bankName };
    }
  }

  // Internal transfers (not expenses)
  for (const p of INTERNAL_TRANSFER_PATTERNS) {
    if (p.test(body)) {
      return { category: 'unrelated', bankName };
    }
  }

  // Check both debit and credit keywords — whichever appears first wins
  let debitMatch: number | null = null;
  let creditMatch: number | null = null;

  for (const p of DEBIT_KEYWORDS) {
    const m = p.exec(body);
    if (m && (debitMatch === null || m.index < debitMatch)) {
      debitMatch = m.index;
    }
  }

  for (const p of CREDIT_KEYWORDS) {
    const m = p.exec(body);
    if (m && (creditMatch === null || m.index < creditMatch)) {
      creditMatch = m.index;
    }
  }

  if (debitMatch !== null && creditMatch !== null) {
    return {
      category: debitMatch < creditMatch ? 'debit' : 'credit',
      bankName,
    };
  }
  if (debitMatch !== null) {
    return { category: 'debit', bankName };
  }
  if (creditMatch !== null) {
    return { category: 'credit', bankName };
  }

  return { category: 'unrelated', bankName };
}
