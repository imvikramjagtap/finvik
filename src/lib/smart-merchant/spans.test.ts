import { describe, expect, it } from 'vitest';
import { extractMerchantCandidateSpans, extractReceiptMerchantCandidates } from './spans';

describe('merchant candidate spans', () => {
  it('pulls VPA, to/at segments, and uppercase brand tokens from SMS', () => {
    const sms =
      'HDFC Bank: Rs.350.00 debited from a/c XX7788 on 05-12-26 to VPA mysterypay@oksbi at ZOMATO via UPI. Avl bal Rs.1,200.00';
    const spans = extractMerchantCandidateSpans(sms);
    expect(spans.some(s => /mysterypay@oksbi/i.test(s))).toBe(true);
    expect(spans.some(s => /zomato/i.test(s))).toBe(true);
  });

  it('extracts header lines from receipt OCR text', () => {
    const ocr = `Z0MAT0 Foods Pvt Ltd
Koramangala
GSTIN 29AAAAA0000A1Z5
Grand Total Rs.420.00`;
    const lines = extractReceiptMerchantCandidates(ocr);
    expect(lines[0]?.toLowerCase()).toContain('z0mat0');
    expect(lines.every(l => !/gstin/i.test(l))).toBe(true);
  });
});
