import { describe, it, expect } from 'vitest';
import {
  extractReceiptAmount,
  extractReceiptMerchant,
  extractReceiptDate,
  parseReceiptOcr,
} from './parseReceipt';

const NOW = new Date(2026, 11, 6); // 6 Dec 2026 local

const RESTAURANT = `
BARBEQUE NATION
Koramangala, Bengaluru
GSTIN 29AAAAA0000A1Z5
Date: 05-12-2026
Table 12
--------------------------------
Paneer Tikka          420.00
Dal Makhani           280.00
Naan x2               120.00
Soft Drink             90.00
--------------------------------
Subtotal              910.00
CGST 2.5%              22.75
SGST 2.5%              22.75
Service Charge         45.00
--------------------------------
Grand Total           999.00
Paid via UPI
Thank you! Visit again
`;

const GROCERY = `
DMart
Hypermarket
Bill No: DM-88421
05/12/2026 18:42
--------------------------------
Amul Milk 1L            62.00
Atta 5kg               248.00
Toor Dal 1kg           165.00
Veg Basket             189.50
--------------------------------
Sub Total              664.50
GST                    33.22
You Saved              40.00
TOTAL AMOUNT           697.72
Cash Tendered          700.00
Change                   2.28
`;

const FUEL = `
Indian Oil
Petrol Pump #4421
NH-48, Pune
Date 05-Dec-2026
--------------------------------
Product: Petrol
Rate/L           105.41
Litres            20.00
--------------------------------
Taxable Amount  2,008.76
CGST               90.39
SGST               90.39
Amount Payable  2,189.54
Card: XXXX 4521
`;

const PHARMACY = `
Apollo Pharmacy
Shop 14, MG Road
Ph: 9876543210
Invoice: AP-12098
05.12.26
--------------------------------
Dolo 650               30.00
Crocin Advance         45.00
Vitamin C              120.00
--------------------------------
Subtotal               195.00
Discount               -15.00
GST                     18.00
NET AMOUNT             198.00
Payment: UPI PhonePe
`;

const ECOMMERCE = `
Amazon.in
Tax Invoice / Bill of Supply
Order Date: 2026-12-04
Invoice Date: 04-12-2026
--------------------------------
Wireless Earbuds     1,499.00
Shipping                40.00
--------------------------------
Subtotal             1,539.00
CGST 9%                138.51
SGST 9%                138.51
--------------------------------
Grand Total          1,816.02
Paid by Credit Card
`;

const TRICKY_MULTI = `
Cafe Coffee Day
05-12-26
Item A                 120.00
Item B                  80.00
Subtotal               200.00
GST 5%                  10.00
Total                  210.00
Tip                     30.00
Amount Payable         240.00
Cash Tendered          500.00
Change                 260.00
`;

describe('extractReceiptAmount', () => {
  it('prefers Grand Total over subtotal and tax on restaurant bills', () => {
    expect(extractReceiptAmount(RESTAURANT)).toBe(999);
  });

  it('uses Total Amount on grocery bills and ignores change/tendered', () => {
    expect(extractReceiptAmount(GROCERY)).toBe(697.72);
  });

  it('uses Amount Payable on fuel receipts', () => {
    expect(extractReceiptAmount(FUEL)).toBe(2189.54);
  });

  it('uses Net Amount on pharmacy receipts', () => {
    expect(extractReceiptAmount(PHARMACY)).toBe(198);
  });

  it('uses Grand Total on e-commerce invoices', () => {
    expect(extractReceiptAmount(ECOMMERCE)).toBe(1816.02);
  });

  it('prefers Amount Payable over bare Total when both exist', () => {
    expect(extractReceiptAmount(TRICKY_MULTI)).toBe(240);
  });

  it('ignores Total Items and Total Qty counts', () => {
    const text = `
Corner Store
Total Items            4
Total Qty              7
Subtotal             180.00
GST                   18.00
Grand Total          198.00
`;
    expect(extractReceiptAmount(text)).toBe(198);

    const qtyOnlyAsNoise = `
Mart
Total Qty              12
Total Items             5
Amount Payable        450.00
`;
    expect(extractReceiptAmount(qtyOnlyAsNoise)).toBe(450);
  });

  it('reads OCR typo T0TAL as Total', () => {
    const text = `
Snack Stall
05-12-2026
Samosa                 40.00
Chai                   20.00
T0TAL                  60.00
`;
    expect(extractReceiptAmount(text)).toBe(60);
  });

  it('returns null when no total label is present', () => {
    expect(extractReceiptAmount('Just some items\nMilk 50\nBread 40')).toBeNull();
  });
});

describe('extractReceiptMerchant', () => {
  it('reads store name from the top of restaurant/grocery receipts', () => {
    expect(extractReceiptMerchant(RESTAURANT)?.toLowerCase()).toContain('barbeque');
    expect(extractReceiptMerchant(GROCERY)?.toLowerCase()).toContain('dmart');
    expect(extractReceiptMerchant(FUEL)?.toLowerCase()).toMatch(/indian\s*oil/);
    expect(extractReceiptMerchant(PHARMACY)?.toLowerCase()).toContain('apollo');
    expect(extractReceiptMerchant(ECOMMERCE)?.toLowerCase()).toContain('amazon');
  });
});

describe('extractReceiptDate', () => {
  it('parses common Indian receipt date formats', () => {
    expect(extractReceiptDate(RESTAURANT, NOW)).toBe('2026-12-05');
    expect(extractReceiptDate(GROCERY, NOW)).toBe('2026-12-05');
    expect(extractReceiptDate(FUEL, NOW)).toBe('2026-12-05');
    expect(extractReceiptDate(PHARMACY, NOW)).toBe('2026-12-05');
  });

  it('falls back to today when no date is found', () => {
    expect(extractReceiptDate('TOTAL 100.00', NOW)).toBe('2026-12-06');
  });
});

describe('parseReceiptOcr', () => {
  it('returns a full draft for each sample category', () => {
    const samples = [
      { text: RESTAURANT, amount: 999, needle: 'barbeque' },
      { text: GROCERY, amount: 697.72, needle: 'dmart' },
      { text: FUEL, amount: 2189.54, needle: 'oil' },
      { text: PHARMACY, amount: 198, needle: 'apollo' },
      { text: ECOMMERCE, amount: 1816.02, needle: 'amazon' },
    ];

    for (const sample of samples) {
      const parsed = parseReceiptOcr(sample.text, NOW);
      expect(parsed.amount).toBe(sample.amount);
      expect(parsed.merchant?.toLowerCase()).toContain(sample.needle);
      expect(parsed.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(parsed.confidence).toBeGreaterThan(0.5);
    }
  });

  it('detects UPI / card payment hints when present', () => {
    expect(parseReceiptOcr(RESTAURANT, NOW).paymentMode).toBe('UPI');
    expect(parseReceiptOcr(ECOMMERCE, NOW).paymentMode).toBe('credit card');
    expect(parseReceiptOcr(PHARMACY, NOW).paymentMode).toBe('UPI');
  });

  it('surfaces a message when total cannot be found', () => {
    const parsed = parseReceiptOcr('Blurry receipt\nno totals here', NOW);
    expect(parsed.amount).toBeNull();
    expect(parsed.message).toMatch(/could not find a total/i);
  });
});
