import { useEffect, useState } from 'react';

/**
 * A value from the part of the address after the #. Browsers never send that
 * part to a server, so a secret there stays out of its logs. It is undefined
 * until the page can read the address, and null when the value is missing.
 */
export function useHashParam(name: string): string | null | undefined {
  const [value, setValue] = useState<string | null>();

  useEffect(() => {
    const read = () =>
      setValue(new URLSearchParams(window.location.hash.slice(1)).get(name));
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [name]);

  return value;
}
