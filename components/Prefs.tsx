"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { SourceYears } from "@/lib/types";
import type { TorqueUnit } from "@/lib/units";

interface Prefs {
  year: SourceYears;
  setYear: (y: SourceYears) => void;
  unit: TorqueUnit;
  setUnit: (u: TorqueUnit) => void;
}

const Ctx = createContext<Prefs | null>(null);

function usePersisted<T extends string>(key: string, initial: T, valid: readonly T[]) {
  const [v, setV] = useState<T>(initial);
  useEffect(() => {
    const saved = localStorage.getItem(key) as T | null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from localStorage after SSR
    if (saved && valid.includes(saved)) setV(saved);
  }, [key, valid]);
  const set = useCallback(
    (next: T) => {
      setV(next);
      localStorage.setItem(key, next);
    },
    [key],
  );
  return [v, set] as const;
}

const YEARS = ["2006-2007", "2008-2009"] as const;
const UNITS = ["nm", "ftlbf", "inlbf"] as const;

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const [year, setYear] = usePersisted<SourceYears>("mx5.year", "2006-2007", YEARS);
  const [unit, setUnit] = usePersisted<TorqueUnit>("mx5.unit", "nm", UNITS);
  return <Ctx.Provider value={{ year, setYear, unit, setUnit }}>{children}</Ctx.Provider>;
}

export function usePrefs() {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePrefs outside PrefsProvider");
  return c;
}
