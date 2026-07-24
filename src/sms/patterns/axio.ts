import { PatternDefinition } from '../types';

export const AXIO_PATTERNS: PatternDefinition[] = [
  {
    id: 'axio-paylater-credit',
    bankName: 'Axio Pay Later',
    senderPattern: /AxioPe|axioFS/i,
    amountPattern: /Pay Later credit of Rs\.?\s*([\d,]+(?:\.\d{1,2})?)/i,
    transactionType: 'pay_later',
    priority: 10,
  },
];
