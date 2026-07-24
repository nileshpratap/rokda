import { classifySms } from '../../src/sms/SmsClassifier';

describe('SmsClassifier', () => {
  describe('debit classification', () => {
    it('classifies ICICI UPI debit', () => {
      const result = classifySms(
        'ICICI Bank Acct XX540 debited for Rs 5000.00 on 21-Jul-26; AISHWARYA VINOD credited. UPI:969531698388.',
        'AD-ICICIT-S',
      );
      expect(result.category).toBe('debit');
      expect(result.bankName).toBe('ICICI Bank');
    });

    it('classifies ICICI autopay debit', () => {
      const result = classifySms(
        'Rs 1000.00 debited from ICICI Bank Savings Account XX540 on 24-Jul-26 towards NILESH VINOD PR for Autopay',
        'AD-ICICIT-S',
      );
      expect(result.category).toBe('debit');
    });

    it('classifies ICICI ATM withdrawal', () => {
      const result = classifySms(
        'ICICI Bank Acc XX540 debited Rs. 5,000.00 on 06-Jul-26 NFS*CASH WDL*. Avb Bal Rs. 3,276.86.',
        'JX-ICICIT-S',
      );
      expect(result.category).toBe('debit');
    });

    it('classifies ICICI INR debit', () => {
      const result = classifySms(
        'ICICI Bank Acct XXX540 debited with INR 28000.00 on 03-Jul-26. Acct XXX572 credited.',
        'AD-ICICIT-S',
      );
      expect(result.category).toBe('debit');
    });

    it('classifies Slice UPI sent', () => {
      const result = classifySms(
        'Rs. 450 sent from a/c xx6678 on 23-Jul-26 to HUSAN ALAM (UPI Ref: 620473803525). Not you? Call 08048329999 - slice',
        'BT-SLCBNK-S',
      );
      expect(result.category).toBe('debit');
      expect(result.bankName).toBe('Slice');
    });

    it('classifies Kotak UPI sent', () => {
      const result = classifySms(
        'Sent Rs.2500.00 from Kotak Bank AC X4955 to 7240838042@ybl on 22-07-26.UPI Ref 620365114006.',
        'JM-KOTAKB-S',
      );
      expect(result.category).toBe('debit');
      expect(result.bankName).toBe('Kotak Bank');
    });

    it('classifies Airtel debit', () => {
      const result = classifySms(
        'Rs. 1000.00 debited from Airtel Payments Bank a/c Txn ID 275855459031 Bal:144.69',
        'AD-AIRBNK-S',
      );
      expect(result.category).toBe('debit');
      expect(result.bankName).toBe('Airtel Payments Bank');
    });

    it('classifies Axio Pay Later credit (user expense)', () => {
      const result = classifySms(
        'Thank you for availing Pay Later credit of Rs117.33. For more info click https://u.axio.ac/axo/4vQqzPcpjbBR',
        'JM-AxioPe-S',
      );
      expect(result.category).toBe('debit');
      expect(result.bankName).toBe('Axio Pay Later');
    });

    it('classifies Axio Pay Later with axioFS sender', () => {
      const result = classifySms(
        'Thank you for availing Pay Later credit of Rs297.62. For more info click https://u.axio.ac/axo/1LuNO',
        'VD-axioFS-S',
      );
      expect(result.category).toBe('debit');
      expect(result.bankName).toBe('Axio Pay Later');
    });
  });

  describe('credit classification', () => {
    it('classifies ICICI credit', () => {
      const result = classifySms(
        'Dear Customer, Acct XX540 is credited with Rs 1000.00 on 23-Jul-26 from Nilesh Vinod Pr. UPI:275855459031-ICICI Bank.',
        'AX-ICICIT-S',
      );
      expect(result.category).toBe('credit');
    });

    it('classifies Slice received', () => {
      const result = classifySms(
        'Rs. 7,000 received in slice A/c xx6678 on 22-Jul-26 from ABBIREDDY JANAKI RAM via UPI (Ref ID: 197073106588).',
        'JK-SLCBNK-T',
      );
      expect(result.category).toBe('credit');
    });

    it('classifies Kotak received', () => {
      const result = classifySms(
        'Received Rs.5000.00 in your Kotak Bank AC X4955 from nilesh.pratapwar@ibl on 01-07-26.',
        'JX-KOTAKB-S',
      );
      expect(result.category).toBe('credit');
    });

    it('classifies Airtel credit', () => {
      const result = classifySms(
        'Airtel Payments Bank a/c is credited with Rs.1500.00. Txn ID: 262215903230.',
        'AD-AIRBNK-S',
      );
      expect(result.category).toBe('credit');
    });
  });

  describe('OTP classification', () => {
    it('classifies OTP with "One Time Password"', () => {
      const result = classifySms(
        '186538 is your One Time Password for login of Axis Max Life policy.',
        'VA-AXMAXT-S',
      );
      expect(result.category).toBe('otp');
    });

    it('classifies OTP with "DON\'T SHARE"', () => {
      const result = classifySms(
        "<#> DON'T SHARE: 1738 is the Password for your Ola Cabs Account.",
        'AX-OLACAB-S',
      );
      expect(result.category).toBe('otp');
    });
  });

  describe('promo classification', () => {
    it('classifies percentage-off promo', () => {
      const result = classifySms(
        'FOOTWEAR FEVER! Adidas @ 60% OFF Puma @ 50% OFF',
        'JD-SSLSTP-P',
      );
      expect(result.category).toBe('promo');
    });

    it('classifies Rs OFF promo', () => {
      const result = classifySms(
        'Dear Bata Member, Thank you for Shopping with us! Get Rs. 300 OFF on Rs. 1000 shopping till 24 Jul.',
        'JD-BATAIn-S',
      );
      expect(result.category).toBe('promo');
    });
  });

  describe('unrelated classification', () => {
    it('classifies "not debited" as unrelated', () => {
      const result = classifySms(
        'Your account is not debited with Rs 1081.24 towards MAX LIFE INSURA due to cbs rejection 0116.',
        'AD-ICICIT-S',
      );
      expect(result.category).toBe('unrelated');
    });

    it('classifies "will be debited" as unrelated', () => {
      const result = classifySms(
        'ICICI Bank SAVINGS Account XX540 will be debited for Rs 923.00 on 25-Jul-26 towards Autopay.',
        'AX-ICICIT-T',
      );
      expect(result.category).toBe('unrelated');
    });

    it('classifies weather alert as unrelated', () => {
      const result = classifySms(
        'पुढील ३ तासात पुणे, रायगड, ठाणे या जिल्ह्यात मेघगर्जना',
        'JE-NDMAEW-G',
      );
      expect(result.category).toBe('unrelated');
    });

    it('classifies personal message as unrelated', () => {
      const result = classifySms('Can you please open the darwaaz', '+917815866929');
      expect(result.category).toBe('unrelated');
    });

    it('classifies UPI Lite summary as unrelated', () => {
      const result = classifySms(
        'You have carried out 1 transactions worth Rs 60 using your UPI Lite Wallet/s on 23-JUN-26-ICICI Bank.',
        'JD-ICICIT-S',
      );
      expect(result.category).toBe('unrelated');
    });

    it('classifies mandate creation as unrelated', () => {
      const result = classifySms(
        'Airtel UPI AutoPay Mandate\nRs 690.00 (ASPRESENTED) To Google\nFrom 05/07/2026 to 31/12/2036 created',
        'AD-AIRBNK-S',
      );
      expect(result.category).toBe('unrelated');
    });

    it('classifies Slice internal transfer as unrelated', () => {
      const result = classifySms(
        'You transferred Rs. 5,\u200C000 from Emergency fund to slice xx6678 savings successfully.',
        'BT-SLCBNK-S',
      );
      expect(result.category).toBe('unrelated');
    });

    it('classifies delivery notification as unrelated', () => {
      const result = classifySms(
        'Ekart Update: Allen Solly - For Women will be delivered by 11pm today.',
        'JD-EKARTL-S',
      );
      expect(result.category).toBe('unrelated');
    });

    it('classifies empty body as unrelated', () => {
      const result = classifySms('', 'AD-ICICIT-S');
      expect(result.category).toBe('unrelated');
    });
  });

  describe('keyword precedence', () => {
    it('debit before credit → debit', () => {
      const result = classifySms(
        'ICICI Bank Acct XX540 debited for Rs 1428.00; Flipkart credited.',
        'AX-ICICIT-S',
      );
      expect(result.category).toBe('debit');
    });

    it('credit before debit → credit', () => {
      const result = classifySms(
        'Acct XX540 is credited with Rs 1000.00. Previously debited.',
        'AX-ICICIT-S',
      );
      expect(result.category).toBe('credit');
    });
  });

  describe('bank identification', () => {
    it('identifies ICICI Bank', () => {
      const result = classifySms('debited Rs 100', 'AD-ICICIT-S');
      expect(result.bankName).toBe('ICICI Bank');
    });

    it('identifies Slice', () => {
      const result = classifySms('sent from a/c', 'VM-SLCBNK-S');
      expect(result.bankName).toBe('Slice');
    });

    it('returns undefined for unknown sender', () => {
      const result = classifySms('hello', '+919876543210');
      expect(result.bankName).toBeUndefined();
    });
  });
});
