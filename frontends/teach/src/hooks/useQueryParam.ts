'use client';

import { useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

/**
 * Hook to read and write a URL query parameter.
 * Keeps state in the URL so browser back/forward works correctly.
 *
 * @example
 * const [tab, setTab] = useQueryParam('tab', 'overview');
 */
export function useQueryParam(key: string, defaultValue: string): [string, (value: string) => void] {
  const router = useRouter();
  const searchParams = useSearchParams();

  const value = searchParams.get(key) ?? defaultValue;

  const setValue = useCallback(
    (newValue: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (newValue === defaultValue) {
        params.delete(key);
      } else {
        params.set(key, newValue);
      }
      const queryString = params.toString();
      router.push(queryString ? `?${queryString}` : window.location.pathname, { scroll: false });
    },
    [key, defaultValue, router, searchParams]
  );

  return [value, setValue];
}
