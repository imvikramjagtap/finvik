import type { ParseKind, PaymentModeHint } from './types';

export interface CorpusCase {
  id: string;
  text: string;
  expect: {
    kind: ParseKind;
    amount?: number | null;
    merchantIncludes?: string;
    paymentMode?: PaymentModeHint | null;
    accountLast4?: string | null;
    /** YYYY-MM-DD when a fixed date is in the SMS */
    date?: string | null;
  };
}

/** Synthetic Indian bank / UPI / card SMS — fake names, amounts, last-4 only. */
export const SMS_CORPUS: CorpusCase[] = [
  // --- HDFC ---
  {
    id: 'hdfc-upi-1',
    text: 'HDFC Bank: Rs.450.00 debited from a/c XX4321 on 05-12-26 to VPA foodhub@okhdfcbank. Avl bal Rs.25,430.12. Not you? Call 18002586161',
    expect: { kind: 'expense', amount: 450, merchantIncludes: 'foodhub@okhdfcbank', paymentMode: 'UPI', accountLast4: '4321', date: '2026-12-05' },
  },
  {
    id: 'hdfc-card-1',
    text: 'Thank you for using HDFC Bank Card XX8899 for Rs 1,299.00 at AMAZON PAY on 05Dec26. Avl limit: Rs 48,700.00',
    expect: { kind: 'expense', amount: 1299, merchantIncludes: 'AMAZON', paymentMode: 'debit card', accountLast4: '8899', date: '2026-12-05' },
  },
  {
    id: 'hdfc-credit-reject',
    text: 'HDFC Bank: Rs.5,000.00 credited to a/c XX4321 on 05-12-26 by NEFT from ACME CORP. Avl bal Rs.30,430.12',
    expect: { kind: 'credit' },
  },

  // --- ICICI ---
  {
    id: 'icici-upi-1',
    text: 'ICICI Bank Acct XX2211 debited for Rs 820.50 on 05-Dec-2026; UPI:trf to SWIGGY INDIA. UPI Ref 312345678901. Call 18002662 if not you.',
    expect: { kind: 'expense', amount: 820.5, merchantIncludes: 'SWIGGY', paymentMode: 'UPI', accountLast4: '2211', date: '2026-12-05' },
  },
  {
    id: 'icici-cc-1',
    text: 'ICICI Bank Credit Card XX5566 spent INR 2,499.00 at FLIPKART on 05/12/2026. Avl limit INR 1,20,000.00',
    expect: { kind: 'expense', amount: 2499, merchantIncludes: 'FLIPKART', paymentMode: 'credit card', accountLast4: '5566', date: '2026-12-05' },
  },
  {
    id: 'icici-otp',
    text: 'ICICI Bank: 482913 is your OTP for payment of Rs.1,000.00. Do not share OTP with anyone. Valid for 10 mins.',
    expect: { kind: 'unknown' },
  },

  // --- SBI ---
  {
    id: 'sbi-upi-1',
    text: 'Dear SBI User, Rs.350 paid to ZOMATO from A/C XX7788 via UPI on 5 Dec. Ref 998877665544. -SBI',
    expect: { kind: 'expense', amount: 350, merchantIncludes: 'ZOMATO', paymentMode: 'UPI', accountLast4: '7788' },
  },
  {
    id: 'sbi-debit-1',
    text: 'SBI: Rs.1,500.00 debited from A/C XX7788 on 05-12-2026 towards UBER INDIA. Avl Bal Rs.12,345.00',
    expect: { kind: 'expense', amount: 1500, merchantIncludes: 'UBER', accountLast4: '7788', date: '2026-12-05' },
  },
  {
    id: 'sbi-balance-only',
    text: 'SBI: Your a/c XX7788 balance is Rs.12,345.00 as on 05-12-26. For help call 1800112211',
    expect: { kind: 'unknown' },
  },
  {
    id: 'sbi-credit-salary',
    text: 'SBI: INR 75,000.00 credited to A/C XX7788 on 01-12-26. Avl Bal INR 87,345.00 -SBI',
    expect: { kind: 'credit' },
  },

  // --- Axis ---
  {
    id: 'axis-upi-1',
    text: 'Axis Bank: INR 199.00 debited from A/c no. XX3344 on 05-12-26 to VPA netflix@axisbank. UPI Ref No 123456789012. If not you, call 18604195555',
    expect: { kind: 'expense', amount: 199, merchantIncludes: 'netflix@axisbank', paymentMode: 'UPI', accountLast4: '3344', date: '2026-12-05' },
  },
  {
    id: 'axis-card-1',
    text: 'Spent Rs.3,450 on Axis Bank Card XX6677 at D MART HYDERABAD on 05Dec2026. Avl limit Rs.96,550',
    expect: { kind: 'expense', amount: 3450, merchantIncludes: 'D MART', accountLast4: '6677' },
  },
  {
    id: 'axis-promo',
    text: 'Axis Bank: Exciting offer! Get 10% cashback on your next grocery spend. Click https://axis.example/offer to apply now. T&C apply.',
    expect: { kind: 'unknown' },
  },

  // --- Kotak ---
  {
    id: 'kotak-upi-1',
    text: 'Kotak Bank: Rs 75.00 sent to VPA rapido@oksbi from A/c XX9900 on 05-12-26. UPI Ref 555666777888.',
    expect: { kind: 'expense', amount: 75, merchantIncludes: 'rapido@oksbi', paymentMode: 'UPI', accountLast4: '9900', date: '2026-12-05' },
  },
  {
    id: 'kotak-debit-1',
    text: 'Kotak Mahindra Bank A/c XX9900 debited with Rs.2,100.00 on 05/12/2026 for purchase at BIGBASKET. Avl bal Rs.8,900.00',
    expect: { kind: 'expense', amount: 2100, merchantIncludes: 'BIGBASKET', accountLast4: '9900', date: '2026-12-05' },
  },

  // --- IDFC FIRST ---
  {
    id: 'idfc-upi-1',
    text: 'IDFC FIRST Bank: Your a/c XX1122 is debited for INR 640.00 on 05-Dec-2026 towards PHARMEASY via UPI. Avl bal INR 15,200.00',
    expect: { kind: 'expense', amount: 640, merchantIncludes: 'PHARMEASY', paymentMode: 'UPI', accountLast4: '1122', date: '2026-12-05' },
  },
  {
    id: 'idfc-cc-1',
    text: 'IDFC FIRST Credit Card XX4455: Purchase of Rs.899.00 at MYNTRA on 5 Dec. Not you? Block via app.',
    expect: { kind: 'expense', amount: 899, merchantIncludes: 'MYNTRA', paymentMode: 'credit card', accountLast4: '4455' },
  },

  // --- Federal / OneCard ---
  {
    id: 'federal-upi-1',
    text: 'Federal Bank: Rs.120.00 debited from A/c XX5566 on 05-12-26. trf to CAFE COFFEE DAY. UPI Ref 111222333444',
    expect: { kind: 'expense', amount: 120, merchantIncludes: 'CAFE COFFEE', paymentMode: 'UPI', accountLast4: '5566', date: '2026-12-05' },
  },
  {
    id: 'onecard-1',
    text: 'OneCard: You spent Rs 4,599.00 at APPLE.COM/BILL on 05Dec26 using card ending 7788. Avl limit Rs 45,401.00',
    expect: { kind: 'expense', amount: 4599, merchantIncludes: 'APPLE', paymentMode: 'credit card', accountLast4: '7788' },
  },

  // --- SBI Card ---
  {
    id: 'sbi-card-1',
    text: 'SBI Card: Soft alert - Rs.1,050.00 spent on Card XX3344 at BOOKMYSHOW on 05-12-26. Avl limit Rs.78,950.00',
    expect: { kind: 'expense', amount: 1050, merchantIncludes: 'BOOKMYSHOW', paymentMode: 'credit card', accountLast4: '3344', date: '2026-12-05' },
  },
  {
    id: 'sbi-card-refund',
    text: 'SBI Card: Refund of Rs.1,050.00 credited to Card XX3344 from BOOKMYSHOW on 06-12-26.',
    expect: { kind: 'credit' },
  },

  // --- Amex ---
  {
    id: 'amex-1',
    text: 'Amex: Transaction of INR 6,800.00 on Card XX9012 at INDIGO AIRLINES on 05 Dec 2026. For details see app.',
    expect: { kind: 'expense', amount: 6800, merchantIncludes: 'INDIGO', paymentMode: 'credit card', accountLast4: '9012' },
  },

  // --- Paytm / PhonePe / GPay style ---
  {
    id: 'paytm-1',
    text: 'Paid Rs.250 to Metro Card Topup@paytm using Paytm UPI. Order ID PTM987654321 on 05-12-26',
    expect: { kind: 'expense', amount: 250, paymentMode: 'UPI', date: '2026-12-05' },
  },
  {
    id: 'phonepe-1',
    text: 'PhonePe: You paid Rs.1,800 to LANDLORD NAME via UPI. UPI Ref 777888999000 on 05/12/2026',
    expect: { kind: 'expense', amount: 1800, merchantIncludes: 'LANDLORD', paymentMode: 'UPI', date: '2026-12-05' },
  },
  {
    id: 'gpay-1',
    text: 'Google Pay: Rs 99.00 sent to spotify.india@okaxis from your HDFC Bank a/c XX4321 on 5 Dec',
    expect: { kind: 'expense', amount: 99, merchantIncludes: 'spotify', paymentMode: 'UPI', accountLast4: '4321' },
  },
  {
    id: 'phonepe-received',
    text: 'PhonePe: You received Rs.500 from FRIEND NAME via UPI. UPI Ref 121212121212',
    expect: { kind: 'credit' },
  },

  // --- Lakh grouping & rupee symbol ---
  {
    id: 'lakh-amount',
    text: 'HDFC Bank: Rs.1,25,000.00 debited from a/c XX4321 on 05-12-26 towards HOME LOAN EMI. Avl bal Rs.3,45,210.00',
    expect: { kind: 'expense', amount: 125000, accountLast4: '4321', date: '2026-12-05' },
  },
  {
    id: 'rupee-symbol',
    text: 'Axis Bank: ₹560.00 debited from A/c XX3344 on 05-12-26 to VPA blinkit@ybl. UPI Ref 999888777666',
    expect: { kind: 'expense', amount: 560, merchantIncludes: 'blinkit@ybl', paymentMode: 'UPI', accountLast4: '3344', date: '2026-12-05' },
  },
  {
    id: 'inr-prefix',
    text: 'Kotak: INR 42.00 debited from XX9900 for txn at IRCTC on 05Dec26',
    expect: { kind: 'expense', amount: 42, merchantIncludes: 'IRCTC', accountLast4: '9900' },
  },

  // --- Net banking ---
  {
    id: 'netbanking-1',
    text: 'ICICI Bank: Your a/c XX2211 has been debited for INR 10,000.00 towards NEFT to ACME VENDOR on 05-12-2026 via Net Banking. Avl bal INR 40,000.00',
    expect: { kind: 'expense', amount: 10000, merchantIncludes: 'ACME', paymentMode: 'net banking', accountLast4: '2211', date: '2026-12-05' },
  },

  // --- Avoid balance amount ---
  {
    id: 'avoid-avl-bal',
    text: 'SBI: Rs.90.00 debited from A/C XX7788 on 05-12-26 for txn at ZEITO COFFEE. Avl Bal Rs.50,000.00 -SBI',
    expect: { kind: 'expense', amount: 90, merchantIncludes: 'ZEITO', accountLast4: '7788', date: '2026-12-05' },
  },

  // --- More rejects ---
  {
    id: 'otp-generic',
    text: 'Your one time password is 391028 for logging into NetBanking. Do not share with anyone.',
    expect: { kind: 'unknown' },
  },
  {
    id: 'promo-loan',
    text: 'Congratulations! You are pre-approved for a personal loan of Rs.5,00,000. Apply now at https://bank.example/loan',
    expect: { kind: 'unknown' },
  },
  {
    id: 'balance-kotak',
    text: 'Kotak: Available balance in your a/c XX9900 is Rs.8,900.00 as of 05-12-26.',
    expect: { kind: 'unknown' },
  },
  {
    id: 'credit-imps',
    text: 'Axis Bank: IMPS CR Rs.2,000.00 received in A/c XX3344 from JOHN DOE on 05-12-26. Avl bal Rs.10,000.00',
    expect: { kind: 'credit' },
  },
  {
    id: 'empty-ish',
    text: 'Hi',
    expect: { kind: 'unknown' },
  },
  {
    id: 'random-text',
    text: 'Meeting at 5pm tomorrow near the metro station, bring the documents.',
    expect: { kind: 'unknown' },
  },

  // --- Extra issuer variety for coverage ---
  {
    id: 'hdfc-pos',
    text: 'HDFC Bank Debit Card XX4321 used for POS txn Rs.670.00 at RELIANCE RETAIL on 05-12-26. Avl bal Rs.24,760.00',
    expect: { kind: 'expense', amount: 670, merchantIncludes: 'RELIANCE', paymentMode: 'debit card', accountLast4: '4321', date: '2026-12-05' },
  },
  {
    id: 'yesbank-upi',
    text: 'Yes Bank: A/c XX1234 debited by Rs.310.00 on 05Dec26. Paid to DOMINOS PIZZA via UPI. Ref YB998877',
    expect: { kind: 'expense', amount: 310, merchantIncludes: 'DOMINOS', paymentMode: 'UPI', accountLast4: '1234' },
  },
  {
    id: 'pnb-spent',
    text: 'PNB: Rs 1,115.00 spent from A/C XX6789 at APOLLO PHARMACY on 05-Dec-2026. Avl Bal Rs.9,200.00',
    expect: { kind: 'expense', amount: 1115, merchantIncludes: 'APOLLO', accountLast4: '6789', date: '2026-12-05' },
  },
  {
    id: 'bob-sent',
    text: 'Bank of Baroda: Rs.45 sent to chaiwala@paytm from XX2468 on 5 Dec via UPI',
    expect: { kind: 'expense', amount: 45, merchantIncludes: 'chaiwala@paytm', paymentMode: 'UPI', accountLast4: '2468' },
  },
  {
    id: 'canara-purchase',
    text: 'Canara Bank Card XX1357: Purchase of INR 2,250.00 at AJIO on 05/12/2026. Avl limit INR 47,750.00',
    expect: { kind: 'expense', amount: 2250, merchantIncludes: 'AJIO', accountLast4: '1357', date: '2026-12-05' },
  },
  {
    id: 'upi-to-vpa-no-bank',
    text: 'Rs.88.00 paid to merchant.store@okicici on 05-12-26 via UPI. Ref 444555666777',
    expect: { kind: 'expense', amount: 88, merchantIncludes: 'merchant.store@okicici', paymentMode: 'UPI', date: '2026-12-05' },
  },
  {
    id: 'decimal-paise',
    text: 'HDFC Bank: Rs.99.99 debited from a/c XX4321 on 05-12-26 to VPA youtube@okhdfcbank. Avl bal Rs.1,000.01',
    expect: { kind: 'expense', amount: 99.99, merchantIncludes: 'youtube@okhdfcbank', paymentMode: 'UPI', accountLast4: '4321', date: '2026-12-05' },
  },

  // --- Short SMS / balance-adjacent (amount window edge cases) ---
  {
    id: 'short-avl-bal-adjacent',
    text: 'Rs.500 debited. Avl Bal Rs.10,000',
    expect: { kind: 'expense', amount: 500 },
  },
  {
    id: 'balance-first-then-spend',
    text: 'Avl Bal Rs.25,000. SBI: Rs.350 spent at ZOMATO from A/C XX7788 via UPI on 5 Dec',
    expect: { kind: 'expense', amount: 350, merchantIncludes: 'ZOMATO', paymentMode: 'UPI', accountLast4: '7788' },
  },
  {
    id: 'limit-first-then-spend',
    text: 'Avl limit INR 1,20,000. ICICI Bank Credit Card XX5566 spent INR 2,499.00 at FLIPKART on 05/12/2026',
    expect: { kind: 'expense', amount: 2499, merchantIncludes: 'FLIPKART', paymentMode: 'credit card', accountLast4: '5566', date: '2026-12-05' },
  },
  {
    id: 'last4-not-amount',
    text: 'HDFC: debited Rs.90 from a/c XX4321 at CAFE LOCAL on 05-12-26. Avl bal Rs.9,000',
    expect: { kind: 'expense', amount: 90, merchantIncludes: 'CAFE', accountLast4: '4321', date: '2026-12-05' },
  },

  // --- Declined / scheduled — must not become expenses ---
  {
    id: 'declined-txn',
    text: 'HDFC Bank: Txn of Rs.2,000.00 on Card XX8899 at AMAZON PAY declined on 05-12-26. Insufficient funds.',
    expect: { kind: 'unknown' },
  },
  {
    id: 'failed-upi',
    text: 'PhonePe: Payment of Rs.500 to merchant@ybl failed. UPI Ref 121212121212',
    expect: { kind: 'unknown' },
  },
  {
    id: 'reversed-txn',
    text: 'Axis Bank: Transaction of Rs.1,200.00 at D MART on 05-12-26 has been reversed. Card XX6677',
    expect: { kind: 'unknown' },
  },
  {
    id: 'emi-auto-debit-reminder',
    text: 'SBI: EMI of Rs.8,500 will be auto-debited from A/C XX7788 on 10-12-26. Please maintain balance.',
    expect: { kind: 'unknown' },
  },
  {
    id: 'mandate-reminder',
    text: 'ICICI Bank: Your mandate for Rs.199.00 towards NETFLIX is due on 08-12-26. A/c XX2211',
    expect: { kind: 'unknown' },
  },
  {
    id: 'scheduled-to-be-debited',
    text: 'Axis Bank: Rs.1,500 is scheduled to be debited from A/c XX3344 on 12-12-26 towards RENT. Maintain balance.',
    expect: { kind: 'unknown' },
  },
  {
    id: 'to-be-debited-notice',
    text: 'Kotak: Your a/c XX9900 is to be debited for Rs.799.00 on 15-12-26 for SPOTIFY. Standing instruction.',
    expect: { kind: 'unknown' },
  },
  {
    id: 'completed-auto-debit',
    text: 'HDFC Bank: Rs.199.00 has been auto-debited from a/c XX4321 for NETFLIX on 05-12-26. Avl bal Rs.12,000.00',
    expect: { kind: 'expense', amount: 199, merchantIncludes: 'NETFLIX', accountLast4: '4321', date: '2026-12-05' },
  },
  {
    id: 'successfully-auto-debited',
    text: 'SBI: Rs.499.00 successfully auto-debited from A/C XX7788 for HOTSTAR on 05-12-26. Avl Bal Rs.8,000.00',
    expect: { kind: 'expense', amount: 499, merchantIncludes: 'HOTSTAR', accountLast4: '7788', date: '2026-12-05' },
  },
];
