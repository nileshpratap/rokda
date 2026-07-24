import { extractAmount, extractAmountGeneric } from '../../src/sms/PatternEngine';

describe('PatternEngine', () => {
  describe('ICICI Bank patterns', () => {
    it('extracts from "debited for Rs X; MERCHANT credited"', () => {
      const result = extractAmount(
        'ICICI Bank Acct XX540 debited for Rs 5000.00 on 21-Jul-26; AISHWARYA VINOD credited. UPI:969531698388.',
        'AD-ICICIT-S',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBe(5000);
      expect(result!.merchant).toBe('AISHWARYA VINOD');
      expect(result!.bankName).toBe('ICICI Bank');
      expect(result!.confidence).toBeGreaterThanOrEqual(0.90);
    });

    it('extracts from "Rs X debited from ICICI Bank"', () => {
      const result = extractAmount(
        'Rs 1000.00 debited from ICICI Bank Savings Account XX540 on 24-Jul-26 towards NILESH VINOD PR for Autopay',
        'AD-ICICIT-S',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBe(1000);
      expect(result!.bankName).toBe('ICICI Bank');
    });

    it('extracts from ATM format "debited Rs. X,XXX.XX"', () => {
      const result = extractAmount(
        'ICICI Bank Acc XX540 debited Rs. 5,000.00 on 06-Jul-26 NFS*CASH WDL*. Avb Bal Rs. 3,276.86.',
        'JX-ICICIT-S',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBe(5000);
      // Should NOT extract balance amount
      expect(result!.amount).not.toBe(3276.86);
    });

    it('extracts from "debited with INR X"', () => {
      const result = extractAmount(
        'ICICI Bank Acct XXX540 debited with INR 28000.00 on 03-Jul-26. Acct XXX572 credited.',
        'AD-ICICIT-S',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBe(28000);
    });

    it('extracts from Rs X autopay debit towards merchant', () => {
      const result = extractAmount(
        'Rs 1999.00 debited from ICICI Bank Savings Account XX540 on 03-Jul-26 towards Google for GOOGLE AutoPay',
        'AX-ICICIT-S',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBe(1999);
    });
  });

  describe('Slice patterns', () => {
    it('extracts from "Rs. X sent from a/c"', () => {
      const result = extractAmount(
        'Rs. 450 sent from a/c xx6678 on 23-Jul-26 to HUSAN ALAM (UPI Ref: 620473803525). Not you?',
        'BT-SLCBNK-S',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBe(450);
      expect(result!.merchant).toBe('HUSAN ALAM');
      expect(result!.bankName).toBe('Slice');
    });

    it('extracts comma-separated amount', () => {
      const result = extractAmount(
        'Rs. 12,000 sent from a/c xx6678 on 22-Jul-26 to Rohit Gupta (UPI Ref: 620386075255).',
        'JD-SLCBNK-S',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBe(12000);
      expect(result!.merchant).toBe('Rohit Gupta');
    });

    it('extracts amount with zero-width chars', () => {
      const result = extractAmount(
        'Rs. 50,000 sent from a/c xx6678 on 03-Jul-26 to Rohit Gupta (UPI Ref: 618453609191).',
        'VA-SLCBNK-S',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBe(50000);
    });

    it('extracts decimal amount', () => {
      const result = extractAmount(
        'Rs. 147.58 sent from a/c xx6678 on 10-Jul-26 to ZOMATO LIMITED (UPI Ref: 619169864462).',
        'JD-SLCBNK-S',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBeCloseTo(147.58);
    });
  });

  describe('Kotak Bank patterns', () => {
    it('extracts from "Sent Rs.X from Kotak Bank"', () => {
      const result = extractAmount(
        'Sent Rs.2500.00 from Kotak Bank AC X4955 to 7240838042@ybl on 22-07-26.UPI Ref 620365114006.',
        'JM-KOTAKB-S',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBe(2500);
      expect(result!.bankName).toBe('Kotak Bank');
    });

    it('extracts large transfer', () => {
      const result = extractAmount(
        'Sent Rs.45000.00 from Kotak Bank AC X4955 to sliceaddmoney@slc on 01-07-26.UPI Ref 618267215827.',
        'JD-KOTAKB-S',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBe(45000);
    });
  });

  describe('Airtel Payments Bank patterns', () => {
    it('extracts from "Rs. X debited from Airtel"', () => {
      const result = extractAmount(
        'Rs. 1000.00 debited from Airtel Payments Bank a/c Txn ID 275855459031 Bal:144.69',
        'AD-AIRBNK-S',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBe(1000);
      expect(result!.bankName).toBe('Airtel Payments Bank');
    });

    it('extracts smaller amount', () => {
      const result = extractAmount(
        'Rs. 299.00 debited from Airtel Payments Bank a/c Txn ID 607043921986 Bal:1203.69',
        'AX-AIRBNK-S',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBe(299);
    });
  });

  describe('Axio Pay Later patterns', () => {
    it('extracts from "Pay Later credit of RsX" (AxioPe sender)', () => {
      const result = extractAmount(
        'Thank you for availing Pay Later credit of Rs117.33. For more info click https://u.axio.ac/axo/4vQqzPcpjbBR',
        'JM-AxioPe-S',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBeCloseTo(117.33);
      expect(result!.bankName).toBe('Axio Pay Later');
    });

    it('extracts from axioFS sender', () => {
      const result = extractAmount(
        'Thank you for availing Pay Later credit of Rs244.0. For more info click https://u.axio.ac/axo/',
        'VD-axioFS-S',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBe(244);
    });
  });

  describe('generic fallback', () => {
    it('extracts from unknown bank with "debited" keyword', () => {
      const result = extractAmountGeneric(
        'Your account debited for Rs. 500.00 on 01-Aug-26. Ref 12345.',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBe(500);
      expect(result!.confidence).toBe(0.70);
    });

    it('extracts from "amount of Rs X has been debited"', () => {
      const result = extractAmountGeneric(
        'amount of Rs. 1195.31 has been debited from your UPI linked bank account',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBeCloseTo(1195.31);
    });

    it('extracts from "Payment of Rs X has been"', () => {
      const result = extractAmountGeneric(
        'Dear MR. Nilesh, Your Payment of Rs. 1200.00 for policy 182129999 has been received.',
      );
      expect(result).not.toBeNull();
      expect(result!.amount).toBe(1200);
    });

    it('returns null for non-debit text', () => {
      const result = extractAmountGeneric('Hello, how are you?');
      expect(result).toBeNull();
    });
  });

  describe('sender mismatch', () => {
    it('returns null when ICICI pattern tried against Slice sender', () => {
      const result = extractAmount(
        'ICICI Bank Acct XX540 debited for Rs 5000.00',
        'BT-SLCBNK-S',
      );
      // ICICI patterns require ICICIT in sender
      expect(result).toBeNull();
    });
  });

  describe('confidence scores', () => {
    it('bank-specific match returns confidence >= 0.90', () => {
      const result = extractAmount(
        'ICICI Bank Acct XX540 debited for Rs 95.00; PADMA ENTERPRIS credited.',
        'AX-ICICIT-S',
      );
      expect(result!.confidence).toBeGreaterThanOrEqual(0.90);
    });

    it('generic fallback returns confidence 0.70', () => {
      const result = extractAmountGeneric('debited Rs 100 from your account');
      expect(result!.confidence).toBe(0.70);
    });
  });
});
