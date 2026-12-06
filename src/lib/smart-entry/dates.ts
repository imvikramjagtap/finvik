import { toLocalDateString } from '@/lib/date';

const MONTHS: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function resolveYear(twoOrFour: number, now: Date): number {
  if (twoOrFour >= 100) return twoOrFour;
  const century = Math.floor(now.getFullYear() / 100) * 100;
  let year = century + twoOrFour;
  // Prefer the nearer year (e.g. 99 → previous century near year 2000)
  if (year - now.getFullYear() > 50) year -= 100;
  if (now.getFullYear() - year > 50) year += 100;
  return year;
}

function makeDate(year: number, month: number, day: number, now: Date): string | null {
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  const d = new Date(year, month, day);
  if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) return null;
  // Reject dates more than ~2 years in the future or 10 years in the past
  const diffDays = (d.getTime() - now.getTime()) / (24 * 60 * 60 * 1000);
  if (diffDays > 370 || diffDays < -3650) return null;
  return toLocalDateString(d);
}

/**
 * Parse common Indian SMS date shapes into local YYYY-MM-DD.
 * Supports: 05-12-26, 05/12/2026, 05Dec26, 05-Dec-2026, 5 Dec, 05 Dec 2026.
 */
export function extractTransactionDate(text: string, now: Date): string | null {
  // DD-MM-YYYY or DD/MM/YYYY or DD.MM.YYYY (2 or 4 digit year)
  const numeric = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/.exec(text);
  if (numeric) {
    const day = Number(numeric[1]);
    const month = Number(numeric[2]) - 1;
    const year = resolveYear(Number(numeric[3]), now);
    const result = makeDate(year, month, day, now);
    if (result) return result;
  }

  // DDMonYY / DD-Mon-YYYY / DD Mon YYYY / 5 Dec / 05 Dec26
  const named =
    /\b(\d{1,2})[/\s-]?([A-Za-z]{3,9})[/\s-]?(\d{2,4})?\b/.exec(text);
  if (named) {
    const day = Number(named[1]);
    const monthKey = named[2].toLowerCase();
    const month = MONTHS[monthKey];
    if (month != null) {
      const year = named[3] ? resolveYear(Number(named[3]), now) : now.getFullYear();
      // If no year and the date is far in the future this month, assume previous year
      let result = makeDate(year, month, day, now);
      if (!named[3] && result) {
        const candidate = new Date(year, month, day);
        if (candidate.getTime() - now.getTime() > 60 * 24 * 60 * 60 * 1000) {
          result = makeDate(year - 1, month, day, now);
        }
      }
      if (result) return result;
    }
  }

  // "on 05-12-26" already covered; "today" / "yesterday" rare in SMS — skip
  return null;
}
