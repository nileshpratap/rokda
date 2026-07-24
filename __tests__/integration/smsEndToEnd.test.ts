/**
 * End-to-End SMS Processing Integration Test.
 * Simulates SMS messages arriving and flowing through the full pipeline.
 * No native modules or actual phone needed — all dependencies are mocked.
 */

import { processMessage, PipelineDeps } from '../../src/sms/ProcessingPipeline';
import { SmsQueue } from '../../src/sms/SmsQueue';
import { RawSms, SmsSettings } from '../../src/sms/types';

// --- Simulated SMS messages from real corpus ---
const SIMULATED_SMS: RawSms[] = [
  // ICICI UPI debit
  {
    body: 'ICICI Bank Acct XX540 debited for Rs 5000.00 on 21-Jul-26; AISHWARYA VINOD credited. UPI:969531698388. Call 18002662 for dispute.',
    sender: 'AD-ICICIT-S',
    timestamp: 1784644981422,
  },
  // Slice UPI sent
  {
    body: 'Rs. 450 sent from a/c xx6678 on 23-Jul-26 to HUSAN ALAM (UPI Ref: 620473803525). Not you? Call 08048329999 - slice',
    sender: 'BT-SLCBNK-S',
    timestamp: 1784821530184,
  },
  // ICICI credit (should be discarded)
  {
    body: 'Dear Customer, Acct XX540 is credited with Rs 1000.00 on 23-Jul-26 from Nilesh Vinod Pr. UPI:275855459031-ICICI Bank.',
    sender: 'AX-ICICIT-S',
    timestamp: 1784795285320,
  },
  // OTP (should be discarded)
  {
    body: '186538 is your One Time Password for login of Axis Max Life policy. OTP is valid for 5 minutes only.',
    sender: 'VA-AXMAXT-S',
    timestamp: 1784617656335,
  },
  // Weather alert (should be discarded)
  {
    body: 'पुढील ३ तासात पुणे, रायगड, ठाणे या जिल्ह्यात मेघगर्जना',
    sender: 'JE-NDMAEW-G',
    timestamp: 1784828657962,
  },
  // Kotak debit
  {
    body: 'Sent Rs.2500.00 from Kotak Bank AC X4955 to 7240838042@ybl on 22-07-26.UPI Ref 620365114006. Not you, https://kotak.com/KBANKT/Fraud',
    sender: 'JM-KOTAKB-S',
    timestamp: 1784731834147,
  },
  // "not debited" (should be discarded)
  {
    body: 'Your account is not debited with Rs 1081.24 towards MAX LIFE INSURA due to cbs rejection.',
    sender: 'AD-ICICIT-S',
    timestamp: 1784794735788,
  },
  // Airtel debit
  {
    body: 'Rs. 299.00 debited from Airtel Payments Bank a/c Txn ID 607043921986 Bal:1203.69 Call 180023400 for help',
    sender: 'AX-AIRBNK-S',
    timestamp: 1784304063869,
  },
  // Axio Pay Later
  {
    body: 'Thank you for availing Pay Later credit of Rs117.33. For more info click https://u.axio.ac/axo/4vQqzPcpjbBR To report misuse call 180012001637 -axio',
    sender: 'JM-AxioPe-S',
    timestamp: 1784908322005,
  },
  // Duplicate of first message (should be deduped)
  {
    body: 'ICICI Bank Acct XX540 debited for Rs 5000.00 on 21-Jul-26; AISHWARYA VINOD credited. UPI:969531698388. Call 18002662 for dispute.',
    sender: 'AD-ICICIT-S',
    timestamp: 1784644981422,
  },
];

function createMockDeps(mode: SmsSettings['processingMode'] = 'auto'): {
  deps: PipelineDeps;
  transactions: { amount: number; description?: string }[];
  logs: any[];
  pendingQueue: any[];
  hashStore: Set<string>;
} {
  const transactions: { amount: number; description?: string }[] = [];
  const logs: any[] = [];
  const pendingQueue: any[] = [];
  const hashStore = new Set<string>();

  const deps: PipelineDeps = {
    findByHash: async (hash: string) => hashStore.has(hash),
    insertLog: async (entry) => {
      hashStore.add(entry.messageHash);
      const id = `log-${logs.length}`;
      logs.push({ id, ...entry });
      return id;
    },
    addTransaction: async (amount, description) => {
      transactions.push({ amount, description });
    },
    getSettings: () => ({
      trackingEnabled: true,
      processingMode: mode,
      permissionStatus: 'granted' as const,
    }),
    queueForConfirmation: (data) => {
      pendingQueue.push(data);
    },
  };

  return { deps, transactions, logs, pendingQueue, hashStore };
}

describe('SMS End-to-End Processing', () => {
  describe('single message processing', () => {
    it('creates transaction for high-confidence debit in auto mode', async () => {
      const { deps, transactions } = createMockDeps('auto');
      const result = await processMessage(SIMULATED_SMS[0], deps);

      expect(result.status).toBe('transaction_created');
      expect(result.amount).toBe(5000);
      expect(result.confidence).toBeGreaterThanOrEqual(0.90);
      expect(transactions.length).toBe(1);
      expect(transactions[0].amount).toBe(5000);
    });

    it('queues for confirmation in confirm mode', async () => {
      const { deps, transactions, pendingQueue } = createMockDeps('confirm');
      const result = await processMessage(SIMULATED_SMS[0], deps);

      expect(result.status).toBe('needs_confirmation');
      expect(transactions.length).toBe(0);
      expect(pendingQueue.length).toBe(1);
      expect(pendingQueue[0].amount).toBe(5000);
    });

    it('discards credit SMS', async () => {
      const { deps, transactions } = createMockDeps('auto');
      const result = await processMessage(SIMULATED_SMS[2], deps);

      expect(result.status).toBe('discarded');
      expect(result.classification).toBe('credit');
      expect(transactions.length).toBe(0);
    });

    it('discards OTP SMS', async () => {
      const { deps, transactions } = createMockDeps('auto');
      const result = await processMessage(SIMULATED_SMS[3], deps);

      expect(result.status).toBe('discarded');
      expect(result.classification).toBe('otp');
      expect(transactions.length).toBe(0);
    });

    it('discards unrelated SMS', async () => {
      const { deps, transactions } = createMockDeps('auto');
      const result = await processMessage(SIMULATED_SMS[4], deps);

      expect(result.status).toBe('discarded');
      expect(result.classification).toBe('unrelated');
      expect(transactions.length).toBe(0);
    });

    it('discards "not debited" SMS', async () => {
      const { deps, transactions } = createMockDeps('auto');
      const result = await processMessage(SIMULATED_SMS[6], deps);

      expect(result.status).toBe('discarded');
      expect(result.classification).toBe('unrelated');
      expect(transactions.length).toBe(0);
    });

    it('deduplicates identical messages', async () => {
      const { deps, transactions } = createMockDeps('auto');

      const result1 = await processMessage(SIMULATED_SMS[0], deps);
      const result2 = await processMessage(SIMULATED_SMS[9], deps); // same body

      expect(result1.status).toBe('transaction_created');
      expect(result2.status).toBe('discarded');
      expect(result2.reason).toContain('Duplicate');
      expect(transactions.length).toBe(1); // Only one transaction created
    });
  });

  describe('full batch simulation (10 messages)', () => {
    it('processes mixed batch correctly in auto mode', async () => {
      const { deps, transactions, logs } = createMockDeps('auto');

      const results = [];
      for (const sms of SIMULATED_SMS) {
        results.push(await processMessage(sms, deps));
      }

      // Expected: 5 debit transactions created (ICICI, Slice, Kotak, Airtel, Axio)
      // 1 duplicate discarded, 4 non-debit discarded
      const created = results.filter(r => r.status === 'transaction_created');
      const discarded = results.filter(r => r.status === 'discarded');

      expect(created.length).toBe(5);
      expect(discarded.length).toBe(5); // 1 credit + 1 OTP + 1 weather + 1 not-debited + 1 duplicate

      // Verify amounts
      expect(transactions.map(t => t.amount).sort((a, b) => a - b)).toEqual(
        [117.33, 299, 450, 2500, 5000].sort((a, b) => a - b),
      );

      // Verify all processed messages have log entries (except duplicate)
      expect(logs.length).toBe(9); // 10 - 1 duplicate = 9 log entries
    });

    it('processes batch in confirm mode — all go to pending', async () => {
      const { deps, transactions, pendingQueue } = createMockDeps('confirm');

      for (const sms of SIMULATED_SMS) {
        await processMessage(sms, deps);
      }

      expect(transactions.length).toBe(0); // Nothing auto-created
      expect(pendingQueue.length).toBe(5); // 5 debits waiting for confirmation
    });
  });

  describe('queue integration', () => {
    it('processes messages through SmsQueue with delays', async () => {
      const { deps, transactions } = createMockDeps('auto');

      const queue = new SmsQueue(
        async (sms) => processMessage(sms, deps),
        (_sms, err) => console.error('Queue error:', err),
      );

      // Enqueue all simulated messages
      for (const sms of SIMULATED_SMS) {
        queue.enqueue(sms);
      }

      // Wait for processing (10 msgs × ~50ms + overhead)
      await new Promise(r => setTimeout(r, 2000));

      expect(queue.isProcessing()).toBe(false);
      expect(queue.getQueueLength()).toBe(0);
      expect(transactions.length).toBe(5);
    });
  });

  describe('extraction accuracy', () => {
    it('extracts correct amounts from all debit types', async () => {
      const { deps, transactions } = createMockDeps('auto');

      const debitMessages = [
        SIMULATED_SMS[0], // ICICI: 5000
        SIMULATED_SMS[1], // Slice: 450
        SIMULATED_SMS[5], // Kotak: 2500
        SIMULATED_SMS[7], // Airtel: 299
        SIMULATED_SMS[8], // Axio: 117.33
      ];

      for (const sms of debitMessages) {
        await processMessage(sms, deps);
      }

      const amounts = transactions.map(t => t.amount).sort((a, b) => a - b);
      expect(amounts).toEqual([117.33, 299, 450, 2500, 5000]);
    });

    it('extracts merchant names where available', async () => {
      const { deps, pendingQueue } = createMockDeps('confirm');

      await processMessage(SIMULATED_SMS[0], deps); // ICICI → AISHWARYA VINOD
      await processMessage(SIMULATED_SMS[1], deps); // Slice → HUSAN ALAM

      expect(pendingQueue[0].merchant).toBe('AISHWARYA VINOD');
      expect(pendingQueue[1].merchant).toBe('HUSAN ALAM');
    });
  });
});
