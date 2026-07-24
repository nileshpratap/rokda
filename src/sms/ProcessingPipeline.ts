/**
 * SMS Processing Pipeline — The core orchestrator.
 * Wires classification → extraction → validation → transaction creation.
 *
 * This module is designed to be testable without native dependencies.
 * The actual native calls (addTransaction, SmsLogRepo) are injected.
 */

import { RawSms, ProcessingResult, ExtractionResult, SmsSettings } from './types';
import { classifySms } from './SmsClassifier';
import { extractAmount, extractAmountGeneric } from './PatternEngine';
import { validateExtraction } from './ValidationLayer';
import { computeHash } from './SmsLogRepo';

export interface PipelineDeps {
  /** Check if hash already exists in log */
  findByHash: (hash: string) => Promise<boolean>;
  /** Insert a log entry */
  insertLog: (entry: {
    messageBody: string;
    messageHash: string;
    sender: string;
    processingStatus: 'pending' | 'parsed' | 'failed' | 'ignored';
    extractedAmount: number | null;
    confidence: number | null;
    processingComment: string | null;
    arrivedAt: string;
    processedAt: string | null;
  }) => Promise<string>;
  /** Create a transaction in the budget store */
  addTransaction: (amount: number, description?: string) => Promise<void>;
  /** Get current SMS settings */
  getSettings: () => SmsSettings;
  /** Queue a pending transaction for user confirmation */
  queueForConfirmation: (data: {
    smsLogId: string;
    amount: number;
    merchant: string;
    bankName: string;
    transactionType: string;
    confidence: number;
    smsBody: string;
    arrivedAt: string;
  }) => void;
}

/**
 * Process a single SMS message through the full pipeline.
 * Returns a ProcessingResult indicating what happened.
 */
export async function processMessage(
  sms: RawSms,
  deps: PipelineDeps,
): Promise<ProcessingResult> {
  const now = new Date().toISOString();
  const hash = computeHash(sms.body);

  // 1. Dedup check
  const isDuplicate = await deps.findByHash(hash);
  if (isDuplicate) {
    return { status: 'discarded', reason: 'Duplicate SMS (hash already exists)' };
  }

  // 2. Classify
  const classification = classifySms(sms.body, sms.sender);

  // 3. If not debit → log and discard
  if (classification.category !== 'debit') {
    await deps.insertLog({
      messageBody: sms.body,
      messageHash: hash,
      sender: sms.sender,
      processingStatus: 'ignored',
      extractedAmount: null,
      confidence: null,
      processingComment: `Classified as: ${classification.category}`,
      arrivedAt: now,
      processedAt: now,
    });

    return {
      status: 'discarded',
      classification: classification.category,
      reason: `Not a debit: ${classification.category}`,
    };
  }

  // 4. Extract amount — try PatternEngine first, then generic fallback
  let extraction: ExtractionResult | null = extractAmount(sms.body, sms.sender);
  if (!extraction) {
    extraction = extractAmountGeneric(sms.body);
  }

  // 5. No extraction → log failure
  if (!extraction) {
    await deps.insertLog({
      messageBody: sms.body,
      messageHash: hash,
      sender: sms.sender,
      processingStatus: 'failed',
      extractedAmount: null,
      confidence: null,
      processingComment: 'No amount extracted from debit SMS',
      arrivedAt: now,
      processedAt: now,
    });

    return {
      status: 'failed',
      classification: 'debit',
      reason: 'Amount extraction failed',
    };
  }

  // 6. Validate extraction
  const validation = validateExtraction(extraction);
  if (!validation.valid) {
    await deps.insertLog({
      messageBody: sms.body,
      messageHash: hash,
      sender: sms.sender,
      processingStatus: 'failed',
      extractedAmount: extraction.amount,
      confidence: extraction.confidence,
      processingComment: `Validation failed: ${validation.reason}`,
      arrivedAt: now,
      processedAt: now,
    });

    return {
      status: 'failed',
      amount: extraction.amount,
      confidence: extraction.confidence,
      classification: 'debit',
      reason: validation.reason,
    };
  }

  // 7. Route based on confidence + processing mode
  const settings = deps.getSettings();
  const shouldAutoCreate =
    settings.processingMode === 'auto' && extraction.confidence >= 0.70;
  const forceConfirmation = extraction.confidence < 0.70;

  if (shouldAutoCreate && !forceConfirmation) {
    // Auto-create transaction
    const description = extraction.merchant || classification.bankName || 'SMS Transaction';
    await deps.addTransaction(extraction.amount, description);

    await deps.insertLog({
      messageBody: sms.body,
      messageHash: hash,
      sender: sms.sender,
      processingStatus: 'parsed',
      extractedAmount: extraction.amount,
      confidence: extraction.confidence,
      processingComment: `Auto-created: ${description}`,
      arrivedAt: now,
      processedAt: now,
    });

    return {
      status: 'transaction_created',
      amount: extraction.amount,
      confidence: extraction.confidence,
      classification: 'debit',
    };
  }

  // Queue for user confirmation
  const logId = await deps.insertLog({
    messageBody: sms.body,
    messageHash: hash,
    sender: sms.sender,
    processingStatus: 'pending',
    extractedAmount: extraction.amount,
    confidence: extraction.confidence,
    processingComment: forceConfirmation
      ? 'Low confidence — requires confirmation'
      : 'Confirm mode — awaiting user approval',
    arrivedAt: now,
    processedAt: null,
  });

  deps.queueForConfirmation({
    smsLogId: logId,
    amount: extraction.amount,
    merchant: extraction.merchant,
    bankName: extraction.bankName,
    transactionType: extraction.transactionType,
    confidence: extraction.confidence,
    smsBody: sms.body,
    arrivedAt: now,
  });

  return {
    status: 'needs_confirmation',
    amount: extraction.amount,
    confidence: extraction.confidence,
    classification: 'debit',
  };
}
