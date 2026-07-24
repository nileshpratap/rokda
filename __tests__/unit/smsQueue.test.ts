import { SmsQueue } from '../../src/sms/SmsQueue';
import { RawSms, ProcessingResult } from '../../src/sms/types';

function makeSms(body: string): RawSms {
  return { body, sender: 'AD-ICICIT-S', timestamp: Date.now() };
}

function successResult(): ProcessingResult {
  return { status: 'transaction_created', amount: 100, confidence: 0.95 };
}

describe('SmsQueue', () => {
  it('processes a single message', async () => {
    const processed: string[] = [];
    const handler = async (sms: RawSms) => {
      processed.push(sms.body);
      return successResult();
    };

    const queue = new SmsQueue(handler);
    queue.enqueue(makeSms('msg1'));

    // Wait for processing
    await new Promise(r => setTimeout(r, 100));
    expect(processed).toEqual(['msg1']);
    expect(queue.isProcessing()).toBe(false);
  });

  it('processes multiple messages sequentially', async () => {
    const order: number[] = [];
    const handler = async (sms: RawSms) => {
      order.push(parseInt(sms.body));
      await new Promise(r => setTimeout(r, 10));
      return successResult();
    };

    const queue = new SmsQueue(handler);
    queue.enqueue(makeSms('1'));
    queue.enqueue(makeSms('2'));
    queue.enqueue(makeSms('3'));

    await new Promise(r => setTimeout(r, 500));
    expect(order).toEqual([1, 2, 3]);
  });

  it('maintains 50ms minimum delay between messages', async () => {
    const timestamps: number[] = [];
    const handler = async (_sms: RawSms) => {
      timestamps.push(Date.now());
      return successResult();
    };

    const queue = new SmsQueue(handler);
    queue.enqueue(makeSms('1'));
    queue.enqueue(makeSms('2'));
    queue.enqueue(makeSms('3'));

    await new Promise(r => setTimeout(r, 500));

    // Check delays between consecutive messages
    for (let i = 1; i < timestamps.length; i++) {
      const gap = timestamps[i] - timestamps[i - 1];
      expect(gap).toBeGreaterThanOrEqual(45); // Allow 5ms tolerance
    }
  });

  it('isolates errors — one failure does not block others', async () => {
    const processed: string[] = [];
    const errors: string[] = [];

    const handler = async (sms: RawSms): Promise<ProcessingResult> => {
      if (sms.body === 'fail') {
        throw new Error('intentional failure');
      }
      processed.push(sms.body);
      return successResult();
    };

    const queue = new SmsQueue(handler, (sms, _err) => {
      errors.push(sms.body);
    });

    queue.enqueue(makeSms('before'));
    queue.enqueue(makeSms('fail'));
    queue.enqueue(makeSms('after'));

    await new Promise(r => setTimeout(r, 500));

    expect(processed).toEqual(['before', 'after']);
    expect(errors).toEqual(['fail']);
  });

  it('reports correct queue length', () => {
    const handler = async (_sms: RawSms) => {
      await new Promise(r => setTimeout(r, 200));
      return successResult();
    };

    const queue = new SmsQueue(handler);
    queue.enqueue(makeSms('1'));
    queue.enqueue(makeSms('2'));
    queue.enqueue(makeSms('3'));

    // First message is being processed, 2 remain in queue
    expect(queue.getQueueLength()).toBe(2);
  });

  it('clear() removes pending messages', async () => {
    const processed: string[] = [];
    const handler = async (sms: RawSms) => {
      await new Promise(r => setTimeout(r, 50));
      processed.push(sms.body);
      return successResult();
    };

    const queue = new SmsQueue(handler);
    queue.enqueue(makeSms('1'));
    queue.enqueue(makeSms('2'));
    queue.enqueue(makeSms('3'));

    // Clear after first message starts processing
    await new Promise(r => setTimeout(r, 10));
    queue.clear();

    await new Promise(r => setTimeout(r, 300));
    // Only first message was processed (was already dequeued when clear called)
    expect(processed).toEqual(['1']);
  });

  it('handles empty queue gracefully', () => {
    const handler = async (_sms: RawSms) => successResult();
    const queue = new SmsQueue(handler);

    expect(queue.isProcessing()).toBe(false);
    expect(queue.getQueueLength()).toBe(0);
  });

  it('handles burst of 20 messages without drops', async () => {
    const processed: string[] = [];
    const handler = async (sms: RawSms) => {
      processed.push(sms.body);
      return successResult();
    };

    const queue = new SmsQueue(handler);

    for (let i = 0; i < 20; i++) {
      queue.enqueue(makeSms(`msg${i}`));
    }

    // 20 msgs × ~50ms delay = ~1000ms + processing time
    await new Promise(r => setTimeout(r, 2000));
    expect(processed.length).toBe(20);
  });
});
