/**
 * PrettyPrinter — Formats ExtractionResult back to canonical SMS-like string.
 * Used for round-trip testing.
 */

import { ExtractionResult } from './types';

/**
 * Format an ExtractionResult into a canonical SMS string that can be re-parsed
 * by the PatternEngine to recover the same amount.
 */
export function prettyPrint(result: ExtractionResult): string {
  const amount = result.amount.toFixed(2);

  switch (result.bankName) {
    case 'ICICI Bank':
      if (result.transactionType === 'upi') {
        return `ICICI Bank Acct XX000 debited for Rs ${amount} on 01-Jan-26; ${result.merchant || 'MERCHANT'} credited. UPI:000000000000.`;
      }
      if (result.transactionType === 'autopay') {
        return `Rs ${amount} debited from ICICI Bank Savings Account XX000 on 01-Jan-26 towards ${result.merchant || 'MERCHANT'} for Autopay`;
      }
      if (result.transactionType === 'atm') {
        return `ICICI Bank Acc XX000 debited Rs. ${amount} on 01-Jan-26 NFS*CASH WDL*. Avb Bal Rs. 0.00.`;
      }
      if (result.transactionType === 'transfer') {
        return `ICICI Bank Acct XXX000 debited with INR ${amount} on 01-Jan-26. Acct XXX001 credited.`;
      }
      return `ICICI Bank Acct XX000 debited for Rs ${amount} on 01-Jan-26; ${result.merchant || 'MERCHANT'} credited.`;

    case 'Slice':
      return `Rs. ${amount} sent from a/c xx0000 on 01-Jan-26 to ${result.merchant || 'MERCHANT'} (UPI Ref: 000000000000).`;

    case 'Kotak Bank':
      return `Sent Rs.${amount} from Kotak Bank AC X0000 to ${result.merchant || 'merchant@upi'} on 01-01-26.UPI Ref 000000000000.`;

    case 'Airtel Payments Bank':
      return `Rs. ${amount} debited from Airtel Payments Bank a/c Txn ID 000000000000 Bal:0.00`;

    case 'Axio Pay Later':
      return `Thank you for availing Pay Later credit of Rs${amount}. For more info click https://u.axio.ac/axo/test`;

    default:
      return `Rs. ${amount} debited from your account.`;
  }
}
