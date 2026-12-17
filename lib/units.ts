export type TorqueUnit = "nm" | "ftlbf" | "inlbf";
export const UNIT_LABEL: Record<TorqueUnit, string> = { nm: "N·m", ftlbf: "ft·lbf", inlbf: "in·lbf" };
const FACTOR: Record<TorqueUnit, number> = { nm: 1, ftlbf: 0.737562, inlbf: 8.85075 };

function fmt(v: number) {
  if (v >= 100) return v.toFixed(0);
  if (v >= 10) return (Math.round(v * 10) / 10).toString();
  return (Math.round(v * 100) / 100).toString();
}

/** Converted value for display. N·m uses the value as printed in the manual. */
export function torqueIn(unit: TorqueUnit, t: { nm: string; nmMin: number; nmMax: number }) {
  if (unit === "nm") return t.nm.replace(/-/g, "–");
  const a = t.nmMin * FACTOR[unit];
  const b = t.nmMax * FACTOR[unit];
  return t.nmMin === t.nmMax ? fmt(a) : `${fmt(a)}–${fmt(b)}`;
}
