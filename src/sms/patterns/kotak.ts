import { PatternDefinition } from '../types';

export const KOTAK_PATTERNS: PatternDefinition[] = [
  {
    id: 'kotak-upi-sent',
    bankName: 'Kotak Bank',
    senderPattern: /KOTAKB/i,
    amountPattern: /Sent Rs\.?\s*([\d,]+(?:\.\d{1,2})?)/i,
    merchantPattern: /to\s+(.+?)\s+on\s+/i,
    transactionType: 'upi',
    priority: 10,
  },
];
