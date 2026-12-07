export {
  normalizeMerchantKey,
  normalizeMerchantKeyVariants,
  displayMerchantName,
} from './normalize';
export { stringSimilarity, fuzzyMatchMerchant, DEFAULT_FUZZY_THRESHOLD } from './fuzzy';
export { buildKnownMerchants, MAX_KNOWN_MERCHANTS } from './knownMerchants';
export { extractMerchantCandidateSpans, extractReceiptMerchantCandidates } from './spans';
export { isLowConfidenceMerchant } from './lowConfidence';
export {
  resolveMerchant,
  resolveBestMerchant,
  ensureMerchantEmbeddings,
  DEFAULT_EMBEDDING_THRESHOLD,
  SHORT_BRAND_EMBEDDING_THRESHOLD,
  SHORT_BRAND_MAX_LEN,
} from './resolve';
export type { EmbedFn, ResolveMerchantOptions } from './resolve';
export {
  enrichSmsMerchant,
  parseTransactionSmsWithAi,
  AiFallbackSmsParser,
} from './enrichSms';
export type { EnrichSmsMerchantOptions, EnrichedSmsParse } from './enrichSms';
export { enrichReceiptMerchant } from './enrichReceipt';
export type { EnrichReceiptMerchantOptions, EnrichedReceiptParse } from './enrichReceipt';
export type { KnownMerchant, MerchantMatch, ResolveMerchantResult } from './types';
