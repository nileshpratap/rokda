/**
 * SMS Queue — Sequential FIFO processing with error isolation.
 * Processes one message at a time with 50ms minimum delay between messages.
 * A single message failure never blocks subsequent messages.
 */

import { RawSms, ProcessingResult } from './types';

type MessageHandler = (sms: RawSms) => Promise<ProcessingResult>;

const INTER_MESSAGE_DELAY_MS = 50;

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export class SmsQueue {
  private queue: RawSms[] = [];
  private processing = false;
  private handler: MessageHandler;
  private onError?: (sms: RawSms, error: unknown) => void;

  constructor(
    handler: MessageHandler,
    onError?: (sms: RawSms, error: unknown) => void,
  ) {
    this.handler = handler;
    this.onError = onError;
  }

  /**
   * Add a message to the queue. Processing starts automatically if not already running.
   */
  enqueue(sms: RawSms): void {
    this.queue.push(sms);
    if (!this.processing) {
      this.processNext();
    }
  }

  /**
   * Whether the queue is currently processing messages.
   */
  isProcessing(): boolean {
    return this.processing;
  }

  /**
   * Number of messages waiting in the queue (not including current).
   */
  getQueueLength(): number {
    return this.queue.length;
  }

  /**
   * Clear all pending messages from the queue.
   * Does not cancel the currently-processing message.
   */
  clear(): void {
    this.queue = [];
  }

  private async processNext(): Promise<void> {
    this.processing = true;

    while (this.queue.length > 0) {
      const sms = this.queue.shift()!;

      try {
        await this.handler(sms);
      } catch (error) {
        // Error isolation: one message failure never blocks the queue
        if (this.onError) {
          this.onError(sms, error);
        }
      }

      // Minimum delay between messages to prevent CPU/memory spikes
      if (this.queue.length > 0) {
        await delay(INTER_MESSAGE_DELAY_MS);
      }
    }

    this.processing = false;
  }
}
