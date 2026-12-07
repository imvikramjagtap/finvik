const AMOUNT_PATTERN =
  /(?:₹\s*)?(?:\d{1,3}(?:,\d{2,3})+|\d+(?:\.\d+)?)/g;

const MASK = '••••';

/** Mask currency figures in chat text when private mode is on. */
export function maskChatContent(text: string, privateMode: boolean): string {
  if (!privateMode || !text) return text;
  return text.replace(AMOUNT_PATTERN, MASK);
}
