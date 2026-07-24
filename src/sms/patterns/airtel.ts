import { PatternDefinition } from '../types';

export const AIRTEL_PATTERNS: PatternDefinition[] = [
  {
    id: 'airtel-debit',
    bankName: 'Airtel Payments Bank',
    senderPattern: /AIRBNK/i,
    amountPattern: /Rs\.?\s*([\d,]+(?:\.\d{1,2})?)\s*debited from Airtel/i,
    transactionType: 'autopay',
    priority: 10,
  },
];
