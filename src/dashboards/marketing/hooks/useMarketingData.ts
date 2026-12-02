import { useCallback, useEffect, useRef, useState } from 'react';

import { extractSheetRows, parseMarketingRows } from '@/dashboards/marketing/data/parseMarketing';
import {
  clearSheetsCache,
  fetchMarketingSheet,
  isStale,
  readCachedPayload,
  TTL_MS,
  writeCachedPayload,
} from '@/dashboards/marketing/data/sheetsClient';
import type { MarketingData } from '@/dashboards/marketing/data/types';

const MAX_FAILURES = 12;

export interface UseMarketingData {
  data: MarketingData | null;
  fetchedAt: number | null;
  syncing: boolean;
  error: string | null;
  refresh: () => void;
}

function hydrate(): { data: MarketingData; fetchedAt: number } | null {
  const cached = readCachedPayload();
  if (!cached) return null;
  try {
    const { sheetName, rows } = extractSheetRows(cached.ranges);
    if (!rows.length) return null;
    return { data: parseMarketingRows(rows, sheetName), fetchedAt: cached.fetchedAt };
  } catch {
    return null;
  }
}

export function useMarketingData(): UseMarketingData {
  const [initial] = useState(hydrate);

  const [data, setData] = useState<MarketingData | null>(initial?.data ?? null);
  const [fetchedAt, setFetchedAt] = useState<number | null>(initial?.fetchedAt ?? null);
  const [syncing, setSyncing] = useState(!initial);
  const [error, setError] = useState<string | null>(null);

  const failureCount = useRef(0);
  const lastGood = useRef<MarketingData | null>(initial?.data ?? null);

  const load = useCallback(async () => {
    setSyncing(true);
    try {
      const { sheetName, ranges } = await fetchMarketingSheet();
      const { rows } = extractSheetRows(ranges);
      const parsed = parseMarketingRows(rows, sheetName);
      const payload = writeCachedPayload(ranges);

      lastGood.current = parsed;
      setData(parsed);
      setFetchedAt(payload.fetchedAt);
      setError(null);
      failureCount.current = 0;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[Marketing]', message);
      setError(message);
      failureCount.current += 1;
      if (failureCount.current >= MAX_FAILURES) window.location.reload();
      if (lastGood.current) setData(lastGood.current);
    } finally {
      setSyncing(false);
    }
  }, []);

  const refresh = useCallback(() => {
    clearSheetsCache();
    void load();
  }, [load]);

  useEffect(() => {
    const interval = setInterval(() => void load(), TTL_MS);
    if (initial && !isStale(initial.fetchedAt)) return () => clearInterval(interval);
    const boot = setTimeout(() => void load(), 0);
    return () => {
      clearTimeout(boot);
      clearInterval(interval);
    };
  }, [load, initial]);

  return { data, fetchedAt, syncing, error, refresh };
}
