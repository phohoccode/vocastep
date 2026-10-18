'use client';

import { useEffect, useState } from 'react';

/** A small client query boundary: stale responses cannot replace a newer route/query. */
export function useResource<T>(load: () => Promise<T>, key: string) {
  const [revision, setRevision] = useState(0);
  const currentKey = `${key}:${revision}`;
  const [result, setResult] = useState<
    | { key: string; data: T; error: null }
    | { key: string; data: null; error: unknown }
    | null
  >(null);

  useEffect(() => {
    let active = true;
    load().then(
      (data) => {
        if (active) setResult({ key: currentKey, data, error: null });
      },
      (error: unknown) => {
        if (active) setResult({ key: currentKey, data: null, error });
      },
    );
    return () => {
      active = false;
    };
  }, [load, currentKey]);

  const current = result?.key === currentKey ? result : null;
  return {
    data: current?.data ?? null,
    error: current?.error ?? null,
    loading: current === null,
    retry: () => setRevision((value) => value + 1),
  };
}
