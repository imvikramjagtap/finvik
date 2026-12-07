import { useEffect, useRef, useState } from 'react';
import type { Category, Expense } from '@/types';
import {
  suggestSmartCategory,
  type SmartCategorySuggestion,
} from '@/lib/smart-category';
import { getOnDeviceAiEnabled } from '@/lib/ai/preference';

const DEFAULT_DEBOUNCE_MS = 320;

async function isOnDeviceAiReady(): Promise<boolean> {
  if (!getOnDeviceAiEnabled()) return false;
  try {
    const { getOnDeviceAiClient } = await import('@/lib/ai/client');
    return getOnDeviceAiClient().getStatus().state === 'ready';
  } catch {
    return false;
  }
}

export function useSmartCategorySuggestion(
  text: string,
  categories: Category[],
  expenses: Expense[],
  options: {
    enabled?: boolean;
    debounceMs?: number;
  } = {}
): {
  suggestion: SmartCategorySuggestion | null;
  loading: boolean;
} {
  const enabled = options.enabled !== false;
  const debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;
  const [suggestion, setSuggestion] = useState<SmartCategorySuggestion | null>(null);
  const [loading, setLoading] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    const id = ++requestId.current;
    const handle = window.setTimeout(() => {
      void (async () => {
        if (!enabled || !text.trim() || categories.length === 0) {
          if (requestId.current === id) {
            setSuggestion(null);
            setLoading(false);
          }
          return;
        }

        setLoading(true);
        try {
          const aiReady = await isOnDeviceAiReady();
          const result = await suggestSmartCategory(text.trim(), categories, expenses, {
            aiReady,
          });
          if (requestId.current !== id) return;
          setSuggestion(result.categoryId ? result : null);
        } catch {
          if (requestId.current !== id) return;
          setSuggestion(null);
        } finally {
          if (requestId.current === id) setLoading(false);
        }
      })();
    }, debounceMs);

    return () => {
      window.clearTimeout(handle);
    };
  }, [text, categories, expenses, enabled, debounceMs]);

  return { suggestion, loading };
}
