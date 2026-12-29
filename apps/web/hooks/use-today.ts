'use client';

import { useEffect, useState } from 'react';
import { diaryToday } from '@repo/time';

/** The browser's time zone, which every diary request sends */
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * Today's diary day. It updates when the patient comes back to the page,
 * so a page left open past 4 am moves on.
 */
export function useToday(): string {
  const timeZone = browserTimeZone();
  const [today, setToday] = useState(() => diaryToday(timeZone));

  useEffect(() => {
    const update = () => setToday(diaryToday(timeZone));
    const onVisible = () => {
      if (document.visibilityState === 'visible') update();
    };
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [timeZone]);

  return today;
}
