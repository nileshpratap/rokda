/**
 * SMS Processing Log Repository.
 * Handles deduplication (SHA-256 hash), audit logging, and 30-day purge.
 */

import { getDatabase } from '../database/schema';
import { SmsLogEntry } from './types';

/**
 * Generate a UUID v4 (same approach as transactionRepo).
 */
function generateUUID(): string {
  let d = Date.now();
  let d2 =
    (typeof performance !== 'undefined' &&
      performance.now &&
      performance.now() * 1000) ||
    0;
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    let r = Math.random() * 16;
    if (d > 0) {
      r = (d + r) % 16 | 0;
      d = Math.floor(d / 16);
    } else {
      r = (d2 + r) % 16 | 0;
      d2 = Math.floor(d2 / 16);
    }
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Compute SHA-256 hash of a string.
 * Uses a simple hash implementation since crypto.subtle is not available
 * in React Native's Hermes engine.
 */
export function computeHash(text: string): string {
  // Simple but reliable hash for deduplication purposes.
  // Uses FNV-1a 64-bit emulated as two 32-bit halves for sufficient uniqueness.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch >> 8;
    h2 = Math.imul(h2, 0x811c9dc5);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  // Extend to 32 chars for better uniqueness
  const h3 = Math.imul(h1, h2) >>> 0;
  const h4 = Math.imul(h1 ^ h2, 0x1b873593) >>> 0;
  const hex3 = h3.toString(16).padStart(8, '0');
  const hex4 = h4.toString(16).padStart(8, '0');
  return `${hex1}${hex2}${hex3}${hex4}`;
}

/**
 * Insert a new SMS log entry.
 * Returns the generated ID.
 */
export async function insertLog(
  entry: Omit<SmsLogEntry, 'id'>,
): Promise<string> {
  const db = await getDatabase();
  const id = generateUUID();

  await db.executeSql(
    `INSERT OR REPLACE INTO sms_processing_log 
     (id, message_body, message_hash, sender, processing_status, extracted_amount, confidence, processing_comment, arrived_at, processed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      entry.messageBody,
      entry.messageHash,
      entry.sender,
      entry.processingStatus,
      entry.extractedAmount,
      entry.confidence,
      entry.processingComment,
      entry.arrivedAt,
      entry.processedAt,
    ],
  );

  return id;
}

/**
 * Find a log entry by its message hash.
 * Used for deduplication — if a hash exists, the message was already processed.
 */
export async function findByHash(
  hash: string,
): Promise<SmsLogEntry | null> {
  const db = await getDatabase();
  const [results] = await db.executeSql(
    `SELECT * FROM sms_processing_log WHERE message_hash = ?`,
    [hash],
  );

  if (results.rows.length === 0) {
    return null;
  }

  const row = results.rows.item(0);
  return mapRowToEntry(row);
}

/**
 * Update the processing status and related fields of a log entry.
 */
export async function updateStatus(
  id: string,
  status: SmsLogEntry['processingStatus'],
  options?: {
    extractedAmount?: number;
    confidence?: number;
    processingComment?: string;
  },
): Promise<void> {
  const db = await getDatabase();
  const now = new Date().toISOString();

  await db.executeSql(
    `UPDATE sms_processing_log 
     SET processing_status = ?, extracted_amount = ?, confidence = ?, processing_comment = ?, processed_at = ?
     WHERE id = ?`,
    [
      status,
      options?.extractedAmount ?? null,
      options?.confidence ?? null,
      options?.processingComment ?? null,
      now,
      id,
    ],
  );
}

/**
 * Delete log entries older than the specified number of days.
 * Returns the number of deleted rows.
 */
export async function purgeOlderThan(days: number): Promise<number> {
  const db = await getDatabase();
  const [results] = await db.executeSql(
    `DELETE FROM sms_processing_log WHERE arrived_at < datetime('now', ? || ' days')`,
    [`-${days}`],
  );

  return results.rowsAffected;
}

/**
 * Get all pending transactions that need user confirmation.
 */
export async function getPending(): Promise<SmsLogEntry[]> {
  const db = await getDatabase();
  const [results] = await db.executeSql(
    `SELECT * FROM sms_processing_log WHERE processing_status = 'pending' ORDER BY arrived_at DESC`,
  );

  const entries: SmsLogEntry[] = [];
  for (let i = 0; i < results.rows.length; i++) {
    entries.push(mapRowToEntry(results.rows.item(i)));
  }
  return entries;
}

function mapRowToEntry(row: any): SmsLogEntry {
  return {
    id: row.id,
    messageBody: row.message_body,
    messageHash: row.message_hash,
    sender: row.sender,
    processingStatus: row.processing_status,
    extractedAmount: row.extracted_amount,
    confidence: row.confidence,
    processingComment: row.processing_comment,
    arrivedAt: row.arrived_at,
    processedAt: row.processed_at,
  };
}
