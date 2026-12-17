"use client";

import { useCallback, useEffect, useState } from "react";

/** JSON state persisted to localStorage. Hydrates after mount so server and client markup match. */
export function usePersistent<T>(key: string, initial: T, valid: (v: unknown) => boolean) {
  const [value, setValue] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from localStorage after SSR
      if (parsed !== null && valid(parsed)) setValue(parsed as T);
    } catch {
      /* ignore corrupt storage */
    }
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- validator is static
  }, [key]);
  useEffect(() => {
    if (!loaded) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue);
        if (valid(parsed)) setValue(parsed);
      } catch {}
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- validator is static
  }, [key, loaded]);
  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const v = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        try {
          localStorage.setItem(key, JSON.stringify(v));
        } catch {}
        return v;
      });
    },
    [key],
  );
  const reset = useCallback(() => {
    localStorage.removeItem(key);
    setValue(initial);
  }, [key, initial]);
  return [value, set, reset, loaded] as const;
}
