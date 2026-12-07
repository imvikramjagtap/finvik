import type { Expense } from '@/types';
import type { ParsedReceipt } from '@/lib/smart-entry/parseReceipt';
import { getOnDeviceAiEnabled } from '@/lib/ai/preference';
import { getAiUnsupportedReason } from '@/lib/ai/support';
import { isLowConfidenceMerchant } from './lowConfidence';
import { resolveBestMerchant, type ResolveMerchantOptions } from './resolve';
import { extractReceiptMerchantCandidates } from './spans';

export interface EnrichReceiptMerchantOptions extends ResolveMerchantOptions {
  expenses?: Expense[];
}

export interface EnrichedReceiptParse extends ParsedReceipt {
  merchantFromAi: boolean;
}

function passthrough(parsed: ParsedReceipt): EnrichedReceiptParse {
  return { ...parsed, merchantFromAi: false };
}

function isAiGateOpen(options: EnrichReceiptMerchantOptions): boolean {
  if (options.aiReady === false) return false;
  if (options.embed) return true;
  if (getAiUnsupportedReason()) return false;
  if (!getOnDeviceAiEnabled()) return false;
  return options.aiReady === true;
}

/**
 * Map a garbled OCR merchant line to a known merchant when confident.
 * If no confident match, leave the OCR text as-is. Amount is never changed.
 */
export async function enrichReceiptMerchant(
  parsed: ParsedReceipt,
  options: EnrichReceiptMerchantOptions = {}
): Promise<EnrichedReceiptParse> {
  if (!isAiGateOpen(options)) return passthrough(parsed);

  const ocrMerchant = parsed.merchant?.trim() || null;

  // Confident OCR merchants stay as-is — never swap them via the resolver.
  if (!isLowConfidenceMerchant(ocrMerchant)) {
    return passthrough(parsed);
  }

  const expenses = options.expenses ?? [];
  const resolveOpts: ResolveMerchantOptions = {
    embed: options.embed,
    aiReady: options.aiReady,
    known: options.known,
    fuzzyThreshold: options.fuzzyThreshold,
    embeddingThreshold: options.embeddingThreshold,
    signal: options.signal,
    maxMerchants: options.maxMerchants,
  };

  const candidates = extractReceiptMerchantCandidates(parsed.raw);
  const best = await resolveBestMerchant(
    ocrMerchant ? [ocrMerchant, ...candidates] : candidates,
    expenses,
    resolveOpts
  );

  if (best.merchant) {
    return {
      ...parsed,
      merchant: best.merchant,
      merchantFromAi: true,
      confidence: Math.min(0.9, parsed.confidence + (ocrMerchant ? 0.08 : 0.15)),
    };
  }

  return passthrough(parsed);
}
