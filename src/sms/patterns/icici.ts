import { PatternDefinition } from '../types';

export const ICICI_PATTERNS: PatternDefinition[] = [
  {
    id: 'icici-upi-debit-01',
    bankName: 'ICICI Bank',
    senderPattern: /ICICIT/i,
    amountPattern: /debited for Rs\.?\s*([\d,]+(?:\.\d{1,2})?)/i,
    merchantPattern: /;\s*(.+?)\s+credited/i,
    transactionType: 'upi',
    priority: 10,
  },
  {
    id: 'icici-debit-from-account',
    bankName: 'ICICI Bank',
    senderPattern: /ICICIT/i,
    amountPattern: /Rs\.?\s*([\d,]+(?:\.\d{1,2})?)\s*debited from ICICI/i,
    merchantPattern: /towards\s+(.+?)(?:\s+for\s+|\s*$)/i,
    transactionType: 'autopay',
    priority: 9,
  },
  {
    id: 'icici-atm-debit',
    bankName: 'ICICI Bank',
    senderPattern: /ICICIT/i,
    amountPattern: /debited Rs\.?\s*([\d,]+(?:\.\d{1,2})?)/i,
    transactionType: 'atm',
    priority: 8,
  },
  {
    id: 'icici-inr-debit',
    bankName: 'ICICI Bank',
    senderPattern: /ICICIT/i,
    amountPattern: /debited with INR\s*([\d,]+(?:\.\d{1,2})?)/i,
    transactionType: 'transfer',
    priority: 7,
  },
  {
    id: 'icici-successfully-debited',
    bankName: 'ICICI Bank',
    senderPattern: /ICICIT/i,
    amountPattern: /debited with Rs\.?\s*([\d,]+(?:\.\d{1,2})?)/i,
    merchantPattern: /towards\s+(.+?)(?:\s+for\s+|\s*$)/i,
    transactionType: 'mandate',
    priority: 6,
  },
];
