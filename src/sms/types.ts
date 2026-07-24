/**
 * Type definitions for the SMS Expense Tracking feature.
 */

export interface RawSms {
  body: string;
  sender: string;
  timestamp: number;
}

export type SmsCategory = 'debit' | 'credit' | 'otp' | 'promo' | 'unrelated';

export interface ClassificationResult {
  category: SmsCategory;
  bankName?: string;
}

export interface ExtractionResult {
  amount: number;
  confidence: number;
  currency: string;
  bankName: string;
  merchant: string;
  transactionType: string;
  rawMatch: string;
}

export interface ProcessingResult {
  status: 'transaction_created' | 'needs_confirmation' | 'discarded' | 'failed';
  amount?: number;
  confidence?: number;
  classification?: SmsCategory;
  transactionId?: string;
  reason?: string;
}

export interface PatternDefinition {
  id: string;
  bankName: string;
  senderPattern: RegExp;
  amountPattern: RegExp;
  merchantPattern?: RegExp;
  transactionType: string;
  priority: number;
}

export interface ValidationResult {
  valid: boolean;
  reason?: string;
}

export interface SmsLogEntry {
  id: string;
  messageBody: string;
  messageHash: string;
  sender: string;
  processingStatus: 'pending' | 'parsed' | 'failed' | 'ignored';
  extractedAmount: number | null;
  confidence: number | null;
  processingComment: string | null;
  arrivedAt: string;
  processedAt: string | null;
}

export interface SmsSettings {
  trackingEnabled: boolean;
  processingMode: 'auto' | 'confirm';
  permissionStatus: 'granted' | 'denied' | 'not_requested';
}

export interface PendingTransaction {
  id: string;
  smsLogId: string;
  amount: number;
  merchant: string;
  bankName: string;
  transactionType: string;
  confidence: number;
  smsBody: string;
  arrivedAt: string;
}
