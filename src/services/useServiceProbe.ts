// Thin presenter for one adapter probe plus its manual re-check.
// The adapter owns normalization (status, timestamps, late-response discard);
// this hook only tracks loading and keeps the last accepted result.

import { useCallback, useEffect, useRef, useState } from 'react';

export function useServiceProbe<T>(adapter: { probe: () => Promise<T | null> }): {
  loading: boolean;
  result: T | null;
  refresh: () => Promise<void>;
} {
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<T | null>(null);
  const adapterRef = useRef(adapter);
  adapterRef.current = adapter;

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const next = await adapterRef.current.probe();
      if (next) setResult(next);
    } catch {
      // The adapter normalizes its own outcomes; keep the last accepted result.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [adapter, refresh]);

  return { loading, result, refresh };
}