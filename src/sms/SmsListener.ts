/**
 * SMS Listener — Subscribes to native SMS events and enqueues into SmsQueue.
 * Bridge between the Android BroadcastReceiver and the JS processing pipeline.
 */

import { DeviceEventEmitter, EmitterSubscription } from 'react-native';
import { RawSms } from './types';
import { SmsQueue } from './SmsQueue';
import { processMessage, PipelineDeps } from './ProcessingPipeline';

const EVENT_NAME = 'onSmsReceived';

let subscription: EmitterSubscription | null = null;
let queue: SmsQueue | null = null;

/**
 * Start listening for SMS events from the native layer.
 * Messages are enqueued into the processing pipeline automatically.
 */
export function start(deps: PipelineDeps): void {
  if (subscription) {
    return; // Already listening
  }

  queue = new SmsQueue(
    async (sms: RawSms) => processMessage(sms, deps),
    (sms, error) => {
      console.warn('[SmsListener] Processing error for:', sms.sender, error);
    },
  );

  subscription = DeviceEventEmitter.addListener(EVENT_NAME, (event: any) => {
    const sms: RawSms = {
      body: event.body || '',
      sender: event.sender || '',
      timestamp: event.timestamp || Date.now(),
    };

    console.log('[SmsListener] Received event, body length:', sms.body.length, 'sender:', sms.sender);

    if (sms.body.trim().length > 0) {
      console.log('[SmsListener] Enqueuing SMS');
      queue!.enqueue(sms);
    }
  });
}

/**
 * Stop listening for SMS events.
 */
export function stop(): void {
  if (subscription) {
    subscription.remove();
    subscription = null;
  }
  if (queue) {
    queue.clear();
    queue = null;
  }
}

/**
 * Whether the listener is currently active.
 */
export function isListening(): boolean {
  return subscription !== null;
}

/**
 * Manually inject an SMS for testing/simulation purposes.
 * Bypasses the native layer entirely.
 */
export function simulateSms(sms: RawSms): void {
  if (queue) {
    queue.enqueue(sms);
  }
}
