import type { Expense } from '@/types';
import type { ParsedTransaction, SmsParser } from '@/lib/smart-entry/types';
import { RulesSmsParser } from '@/lib/smart-entry/rulesParser';
import { getOnDeviceAiEnabled } from '@/lib/ai/preference';
import { getAiUnsupportedReason } from '@/lib/ai/support';
import { isLowConfidenceMerchant } from './lowConfidence';
import { resolveBestMerchant, type EmbedFn, type ResolveMerchantOptions } from './resolve';
import { extractMerchantCandidateSpans } from './spans';

export interface EnrichSmsMerchantOptions extends ResolveMerchantOptions {
  expenses?: Expense[];
}

export interface EnrichedSmsParse extends ParsedTransaction {
  /** True when merchant came from AI fuzzy/embedding fallback. */
  merchantFromAi: boolean;
}

function passthrough(parsed: ParsedTransaction): EnrichedSmsParse {
  return { ...parsed, merchantFromAi: false };
}

function isAiGateOpen(options: EnrichSmsMerchantOptions): boolean {
  if (options.aiReady === false) return false;
  if (options.embed) return true;
  if (getAiUnsupportedReason()) return false;
  if (!getOnDeviceAiEnabled()) return false;
  return options.aiReady === true;
}

/**
 * When rules miss or look unreliable, try candidate spans → merchant resolver.
 * Amount, kind, and reject messages stay exactly as the rules parser produced them.
 */
export async function enrichSmsMerchant(
  parsed: ParsedTransaction,
  options: EnrichSmsMerchantOptions = {}
): Promise<EnrichedSmsParse> {
  if (parsed.kind !== 'expense') return passthrough(parsed);
  if (!isAiGateOpen(options)) return passthrough(parsed);

  // Confident rule merchants stay as-is — never fuzzy-upgrade them.
  if (!isLowConfidenceMerchant(parsed.merchant)) {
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

  const candidates: string[] = [];
  if (parsed.merchant?.trim()) candidates.push(parsed.merchant.trim());
  candidates.push(...extractMerchantCandidateSpans(parsed.raw));

  const best = await resolveBestMerchant(candidates, expenses, resolveOpts);
  if (!best.merchant) return passthrough(parsed);

  return {
    ...parsed,
    merchant: best.merchant,
    merchantFromAi: true,
    confidence: Math.min(0.95, parsed.merchant ? parsed.confidence : parsed.confidence + 0.08),
  };
}

/**
 * SmsParser seam: rules first (sync), optional AI merchant fallback (async).
 * Callers that need parity with main use `parse` only; AI path uses `parseWithAi`.
 */
export class AiFallbackSmsParser implements SmsParser {
  private readonly base: SmsParser;

  constructor(base: SmsParser = new RulesSmsParser()) {
    this.base = base;
  }

  parse(text: string, now: Date = new Date()): ParsedTransaction {
    return this.base.parse(text, now);
  }

  async parseWithAi(
    text: string,
    now: Date = new Date(),
    options: EnrichSmsMerchantOptions = {}
  ): Promise<EnrichedSmsParse> {
    const parsed = this.base.parse(text, now);
    return enrichSmsMerchant(parsed, options);
  }
}

const defaultAiParser = new AiFallbackSmsParser();

/** Convenience: rules parse + optional AI merchant enrichment. */
export async function parseTransactionSmsWithAi(
  text: string,
  now: Date = new Date(),
  options: EnrichSmsMerchantOptions = {}
): Promise<EnrichedSmsParse> {
  return defaultAiParser.parseWithAi(text, now, options);
}

export type { EmbedFn };
