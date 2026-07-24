import { parseAmountString, extractAllAmounts } from '../../src/sms/AmountParser';

describe('AmountParser', () => {
  describe('parseAmountString', () => {
    it('parses simple integer', () => {
      expect(parseAmountString('1000')).toBe(1000);
    });

    it('parses decimal amount', () => {
      expect(parseAmountString('540.00')).toBe(540);
    });

    it('parses with commas (Indian grouping)', () => {
      expect(parseAmountString('1,23,456.78')).toBe(123456.78);
    });

    it('parses with standard comma grouping', () => {
      expect(parseAmountString('50,000')).toBe(50000);
    });

    it('parses with zero-width characters (Slice format)', () => {
      expect(parseAmountString('5,\u200C000')).toBe(5000);
    });

    it('parses with Rs. prefix', () => {
      expect(parseAmountString('Rs. 1000.00')).toBe(1000);
    });

    it('parses with Rs prefix (no dot)', () => {
      expect(parseAmountString('Rs 500')).toBe(500);
    });

    it('parses with INR prefix', () => {
      expect(parseAmountString('INR 28000.00')).toBe(28000);
    });

    it('parses with ₹ prefix', () => {
      expect(parseAmountString('₹ 540.00')).toBe(540);
    });

    it('parses single digit amount', () => {
      expect(parseAmountString('5')).toBe(5);
    });

    it('parses small decimal', () => {
      expect(parseAmountString('0.01')).toBe(0.01);
    });

    it('parses large amount (10 lakh)', () => {
      expect(parseAmountString('10,00,000')).toBe(1000000);
    });

    it('returns null for zero', () => {
      expect(parseAmountString('0')).toBeNull();
    });

    it('returns null for negative', () => {
      expect(parseAmountString('-100')).toBeNull();
    });

    it('returns null for empty string', () => {
      expect(parseAmountString('')).toBeNull();
    });

    it('returns null for non-numeric', () => {
      expect(parseAmountString('abc')).toBeNull();
    });

    it('returns null for NaN', () => {
      expect(parseAmountString('NaN')).toBeNull();
    });
  });

  describe('extractAllAmounts', () => {
    it('extracts single amount from ICICI debit', () => {
      const amounts = extractAllAmounts(
        'ICICI Bank Acct XX540 debited for Rs 5000.00 on 21-Jul-26; AISHWARYA VINOD credited.',
      );
      expect(amounts).toContain(5000);
    });

    it('extracts multiple amounts from SMS with balance', () => {
      const amounts = extractAllAmounts(
        'ICICI Bank Acc XX540 debited Rs. 5,000.00 on 06-Jul-26 NFS*CASH WDL*. Avb Bal Rs. 3,276.86.',
      );
      expect(amounts).toContain(5000);
      expect(amounts).toContain(3276.86);
    });

    it('extracts amount with zero-width characters', () => {
      const amounts = extractAllAmounts(
        'Rs. 5,\u200C000 sent from a/c xx6678',
      );
      expect(amounts).toContain(5000);
    });

    it('returns empty array when no amounts found', () => {
      const amounts = extractAllAmounts('Hello, how are you?');
      expect(amounts).toEqual([]);
    });

    it('extracts amount from Slice format', () => {
      const amounts = extractAllAmounts(
        'Rs. 12,000 sent from a/c xx6678 on 22-Jul-26 to Rohit Gupta',
      );
      expect(amounts).toContain(12000);
    });
  });
});
