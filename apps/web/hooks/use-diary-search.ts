'use client';

import { useEffect, useRef, useState } from 'react';
import {
  diarySearchRequestSchema,
  type DiarySearchResponse,
  type EntryResponse,
} from '@repo/contracts';
import { apiPost } from '@/lib/api';
import { toastError } from '@/lib/toast-error';

/**
 * Matching entries for the current words. A late answer to earlier words is
 * ignored. Pass empty words to skip the request.
 */
export function useDiarySearch(clinicId: string, words: string) {
  const [entries, setEntries] = useState<EntryResponse[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  // The search on screen, so a late page of an earlier one is ignored
  const current = useRef<object | null>(null);
  const loadingMore = useRef(false);

  useEffect(() => {
    const search = {};
    current.current = search;
    loadingMore.current = false;
    setIsLoadingMore(false);
    const checked = words
      ? diarySearchRequestSchema.safeParse({ words })
      : null;
    if (!checked?.success) {
      setEntries([]);
      setNextCursor(null);
      setError(checked ? new Error(checked.error.issues[0]?.message) : null);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    apiPost<DiarySearchResponse>('/diary/search', { words }, clinicId)
      .then((page) => {
        if (current.current !== search) return;
        setEntries(page.entries);
        setNextCursor(page.nextCursor);
      })
      .catch((caught: unknown) => {
        if (current.current !== search) return;
        setError(caught instanceof Error ? caught : new Error('Search failed'));
      })
      .finally(() => {
        if (current.current === search) setIsLoading(false);
      });
    return () => {
      current.current = null;
    };
  }, [clinicId, words]);

  const loadMore = async () => {
    // A ref, because a second click can come before the button is disabled
    if (!nextCursor || loadingMore.current) return;
    const search = current.current;
    loadingMore.current = true;
    setIsLoadingMore(true);
    try {
      const page = await apiPost<DiarySearchResponse>(
        '/diary/search',
        { words, cursor: nextCursor },
        clinicId,
      );
      if (current.current !== search) return;
      setEntries((shown) => [...shown, ...page.entries]);
      setNextCursor(page.nextCursor);
    } catch (caught) {
      if (current.current === search) toastError(caught);
    } finally {
      if (current.current === search) {
        loadingMore.current = false;
        setIsLoadingMore(false);
      }
    }
  };

  return { entries, nextCursor, isLoading, isLoadingMore, error, loadMore };
}
