export interface KnownMerchant {
  /** Display name as last seen on an expense */
  name: string;
  /** Normalized key used for dedupe + cache */
  key: string;
}

export interface MerchantMatch {
  merchant: string;
  score: number;
  source: 'fuzzy' | 'embedding';
}

export interface ResolveMerchantResult {
  merchant: string | null;
  score: number;
  source: 'fuzzy' | 'embedding' | 'none';
  fromAi: boolean;
}
