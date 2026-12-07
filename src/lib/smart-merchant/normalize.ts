/** Primary OCR digit folds used before fuzzy compare. */
const OCR_DIGIT_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '8': 'b',
};

/** Alternate folds tried when primary is inconclusive (1≈l, 0≈o already primary). */
const OCR_DIGIT_ALTS: Record<string, string[]> = {
  '1': ['l'],
};

function foldOcrDigits(input: string, altDigit?: string, altTo?: string): string {
  return input.replace(/[0-9]/g, (digit, offset, full) => {
    const prev = full[offset - 1];
    const next = full[offset + 1];
    const nearLetter =
      (prev != null && /[a-z]/i.test(prev)) || (next != null && /[a-z]/i.test(next));
    if (!nearLetter) return digit;
    if (altDigit && altTo && digit === altDigit) return altTo;
    if (OCR_DIGIT_MAP[digit]) return OCR_DIGIT_MAP[digit]!;
    return digit;
  });
}

/**
 * Normalize a merchant / candidate string for matching.
 * Lowercases, folds common OCR digit confusions inside letter runs,
 * strips punctuation, and collapses whitespace.
 */
export function normalizeMerchantKey(raw: string): string {
  let s = raw.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  s = foldOcrDigits(s);

  s = s
    .replace(/@[\w.-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return s;
}

/** Extra normalized forms with alternate OCR folds (e.g. 1→l as well as 1→i). */
export function normalizeMerchantKeyVariants(raw: string): string[] {
  const primary = normalizeMerchantKey(raw);
  const variants = new Set<string>([primary]);

  const base = raw.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  for (const [digit, alts] of Object.entries(OCR_DIGIT_ALTS)) {
    for (const alt of alts) {
      const folded = foldOcrDigits(base, digit, alt);
      const cleaned = folded
        .replace(/@[\w.-]+/g, ' ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned) variants.add(cleaned);
    }
  }

  return [...variants].filter(Boolean);
}

export function displayMerchantName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 80);
}
