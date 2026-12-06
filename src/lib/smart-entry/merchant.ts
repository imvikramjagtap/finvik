/** Extract merchant / payee / VPA from Indian bank & UPI SMS. */

function cleanMerchant(raw: string): string | null {
  let s = raw
    .replace(/\s+/g, ' ')
    .replace(/[.,;]+$/g, '')
    .trim();
  // Drop trailing "on DATE" / "via ..." fragments
  s = s.replace(/\s+on\s+\d{1,2}[\s/.-].*$/i, '').trim();
  s = s.replace(/\s+via\s+.+$/i, '').trim();
  s = s.replace(/\s+for\s+.+$/i, '').trim();
  if (!s || s.length < 2) return null;
  // Avoid capturing balance / info phrases
  if (/^(avl|available|bal|a\/c|info|alert)/i.test(s)) return null;
  return s.slice(0, 80);
}

const STOP =
  '(?:on|via|ref|upi|for|avl|info|txn|from|using|order|not|call|if|,|\\.|$)';

export function extractMerchant(text: string): string | null {
  const patterns: RegExp[] = [
    // UPI to VPA (explicit)
    /\b(?:to|paid to|sent to)\s+VPA\s+([^\s,]+@[^\s,]+)/i,
    /\bVPA\s+([^\s,]+@[^\s,]+)/i,
    // paid/sent to handle@psp
    /\b(?:paid|sent)\s+to\s+([^\s,]+@[^\s,]+)/i,
    /\bto\s+([^\s,]+@[^\s,]+)/i,
    // trf to / transfer to NAME
    new RegExp(
      String.raw`\b(?:trf|trs?f|transfer(?:red)?)\s+to\s+([A-Za-z0-9 &.'/-]{2,60}?)(?=\s+${STOP})`,
      'i'
    ),
    // paid to / sent to NAME
    new RegExp(
      String.raw`\b(?:paid|sent)\s+to\s+([A-Za-z0-9 &.'@/-]{2,60}?)(?=\s+${STOP})`,
      'i'
    ),
    // towards NAME
    new RegExp(
      String.raw`\btowards\s+([A-Za-z0-9 &.'/-]{2,60}?)(?=\s+${STOP})`,
      'i'
    ),
    // "auto-debited ... for NETFLIX" — skip currency / POS / txn noise
    /\bfor\s+(?!(?:rs\.?|inr|₹|pos|txn|purchase|payment)\b)([A-Za-z][A-Za-z0-9 &.'/-]{2,60}?)(?=\s+(?:on|via|ref|avl|info|,|\.|$))/i,
    // at MERCHANT (card) — allow dots/slashes for APPLE.COM/BILL
    new RegExp(
      String.raw`\bat\s+([A-Za-z0-9 &.'/-]{2,60}?)(?=\s+${STOP})`,
      'i'
    ),
    // spent/purchase for|at MERCHANT
    new RegExp(
      String.raw`\b(?:spent|purchase(?:d)?)\s+(?:for\s+|at\s+)?([A-Za-z][A-Za-z0-9 &.'/-]{1,60}?)(?=\s+${STOP})`,
      'i'
    ),
    // generic "to NAME"
    new RegExp(
      String.raw`\bto\s+([A-Za-z][A-Za-z0-9 &.'/-]{1,50}?)(?=\s+${STOP})`,
      'i'
    ),
  ];

  for (const re of patterns) {
    const m = re.exec(text);
    if (m?.[1]) {
      const cleaned = cleanMerchant(m[1]);
      if (cleaned) return cleaned;
    }
  }

  return null;
}

export function extractAccountLast4(text: string): string | null {
  const patterns = [
    /\b(?:a\/c|acct|account|card|xx|x{2,})\s*[xX*]*(\d{4})\b/,
    /\b(?:ending|ends?\s+with)\s+(\d{4})\b/i,
    /\b(?:XX|xx|\*{2,}|x{2,})(\d{4})\b/,
    /\bcard\s+(\d{4})\b/i,
  ];
  for (const re of patterns) {
    const m = re.exec(text);
    if (m?.[1]) return m[1];
  }
  return null;
}
