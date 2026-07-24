import { PatternDefinition } from '../types';

export const SLICE_PATTERNS: PatternDefinition[] = [
  {
    id: 'slice-upi-sent',
    bankName: 'Slice',
    senderPattern: /SLCBNK/i,
    amountPattern: /Rs\.?\s*([\d,\u200B-\u200F\u2028-\u202F\u2060\uFEFF]+(?:\.\d{1,2})?)\s*sent from/i,
    merchantPattern: /to\s+(.+?)(?:\s*\(UPI Ref|\s*$)/i,
    transactionType: 'upi',
    priority: 10,
  },
];
