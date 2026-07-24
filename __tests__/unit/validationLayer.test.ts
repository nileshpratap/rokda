import { validateExtraction } from '../../src/sms/ValidationLayer';
import { ExtractionResult } from '../../src/sms/types';

function makeResult(amount: number): ExtractionResult {
  return {
    amount,
    confidence: 0.95,
    currency: 'INR',
    bankName: 'ICICI Bank',
    merchant: 'Test',
    transactionType: 'upi',
    rawMatch: `Rs ${amount}`,
  };
}

describe('ValidationLayer', () => {
  describe('valid amounts', () => {
    it('accepts 0.01 (minimum)', () => {
      expect(validateExtraction(makeResult(0.01))).toEqual({ valid: true });
    });

    it('accepts 1', () => {
      expect(validateExtraction(makeResult(1))).toEqual({ valid: true });
    });

    it('accepts 5000', () => {
      expect(validateExtraction(makeResult(5000))).toEqual({ valid: true });
    });

    it('accepts 10,00,000 (maximum)', () => {
      expect(validateExtraction(makeResult(1000000))).toEqual({ valid: true });
    });

    it('accepts typical SMS amounts', () => {
      const amounts = [117.33, 450, 2500, 12000, 50000, 85983];
      for (const amount of amounts) {
        expect(validateExtraction(makeResult(amount)).valid).toBe(true);
      }
    });
  });

  describe('invalid amounts', () => {
    it('rejects zero', () => {
      const result = validateExtraction(makeResult(0));
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('positive');
    });

    it('rejects negative', () => {
      const result = validateExtraction(makeResult(-100));
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('positive');
    });

    it('rejects NaN', () => {
      const result = validateExtraction(makeResult(NaN));
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('NaN');
    });

    it('rejects Infinity', () => {
      const result = validateExtraction(makeResult(Infinity));
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('not finite');
    });

    it('rejects negative Infinity', () => {
      const result = validateExtraction(makeResult(-Infinity));
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('not finite');
    });

    it('rejects amount exceeding 10 lakh', () => {
      const result = validateExtraction(makeResult(1000001));
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('exceeds maximum');
    });

    it('rejects amount below 0.01', () => {
      const result = validateExtraction(makeResult(0.001));
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('below minimum');
    });
  });
});
