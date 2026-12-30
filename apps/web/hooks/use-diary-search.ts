'use client';

import { useEffect, useState } from 'react';
import type { DiarySearchResponse, EntryResponse } from '@repo/contracts';
import { apiPost } from '@/lib/api';

/**
 * Matching entries for the current words. A late answer to earlier words is
 * ignored. Pass empty words to skip the request.
 */
export function useDiarySearch(clinicId: string, words: string) {
  const [entries, setEntries] = useState<EntryResponse[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!words) {
      setEntries([]);
      setNextCursor(null);
      setError(null);
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    apiPost<DiarySearchResponse>('/diary/search', { words }, clinicId)
      .then((page) => {
        if (cancelled) return;
        setEntries(page.entries);
        setNextCursor(page.nextCursor);
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        setError(caught instanceof Error ? caught : new Error('Search failed'));
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [clinicId, words]);

  const loadMore = async () => {
    if (!nextCursor || !words) return;
    const page = await apiPost<DiarySearchResponse>(
      '/diary/search',
      { words, cursor: nextCursor },
      clinicId,
    );
    setEntries((current) => [...current, ...page.entries]);
    setNextCursor(page.nextCursor);
  };

  return { entries, nextCursor, isLoading, error, loadMore };
}
