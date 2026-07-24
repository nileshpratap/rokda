import { computeHash } from '../../src/sms/SmsLogRepo';

describe('SmsLogRepo', () => {
  describe('computeHash', () => {
    it('should return a 32-char hex string', () => {
      const hash = computeHash('test message');
      expect(hash).toMatch(/^[0-9a-f]{32}$/);
    });

    it('should return the same hash for the same input', () => {
      const body = 'ICICI Bank Acct XX540 debited for Rs 5000.00';
      expect(computeHash(body)).toBe(computeHash(body));
    });

    it('should return different hashes for different inputs', () => {
      const hash1 = computeHash('Rs 500 debited from ICICI');
      const hash2 = computeHash('Rs 501 debited from ICICI');
      expect(hash1).not.toBe(hash2);
    });

    it('should handle empty string', () => {
      const hash = computeHash('');
      expect(hash).toMatch(/^[0-9a-f]{32}$/);
    });

    it('should handle unicode characters (Marathi, zero-width)', () => {
      const hash = computeHash('पुढील ३ तासात पुणे\u200C');
      expect(hash).toMatch(/^[0-9a-f]{32}$/);
    });

    it('should produce unique hashes for similar SMS messages', () => {
      const messages = [
        'Rs. 450 sent from a/c xx6678 on 23-Jul-26 to HUSAN ALAM (UPI Ref: 620473803525)',
        'Rs. 450 sent from a/c xx6678 on 23-Jul-26 to HUSAN ALAM (UPI Ref: 620473803526)',
        'Rs. 451 sent from a/c xx6678 on 23-Jul-26 to HUSAN ALAM (UPI Ref: 620473803525)',
      ];
      const hashes = messages.map(computeHash);
      const unique = new Set(hashes);
      expect(unique.size).toBe(3);
    });

    it('should handle long SMS bodies', () => {
      const longBody = 'A'.repeat(1000);
      const hash = computeHash(longBody);
      expect(hash).toMatch(/^[0-9a-f]{32}$/);
    });
  });
});
