"use client";

import { NC2_ESTIMATED, validateGeometry, type SuspensionGeometry } from "@/lib/suspension/geometry";
import type { SpringUnit, UnitSystem } from "@/lib/suspension/units";
import { usePersistent } from "./usePersistent";

export const GEOMETRY_KEY = "mx5.suspension.geometry.v1";

export function useGeometry() {
  return usePersistent<SuspensionGeometry>(GEOMETRY_KEY, NC2_ESTIMATED, (v) => validateGeometry(v) === null);
}

export interface UnitPrefs {
  system: UnitSystem;
  spring: SpringUnit;
}
const DEFAULT_UNITS: UnitPrefs = { system: "metric", spring: "N/mm" };
export function useUnitPrefs() {
  return usePersistent<UnitPrefs>(
    "mx5.suspension.units.v1",
    DEFAULT_UNITS,
    (v) => !!v && typeof v === "object" && "system" in (v as object) && "spring" in (v as object),
  );
}
