/** Display units for the suspension tools. Values are stored in SI; display = SI / factor. */
export type UnitSystem = "metric" | "imperial";
export type SpringUnit = "N/mm" | "kgf/mm" | "lb/in";
export type Quantity =
  | "mass"
  | "length" // stored in m, shown in mm / in
  | "barLength" // stored in m, shown in mm / in
  | "spring"
  | "roll" // stored N·m/rad
  | "damping" // stored N·s/m
  | "force" // stored N (shown as kg / lb weight)
  | "modulus" // stored Pa
  | "ratio"
  | "percent"
  | "angle"; // stored deg

const SPRING: Record<SpringUnit, number> = { "N/mm": 1000, "kgf/mm": 9806.65, "lb/in": 175.126835 };

export interface UnitDef {
  label: string;
  factor: number;
  digits: number;
}

export function unitFor(q: Quantity, sys: UnitSystem, spring: SpringUnit): UnitDef {
  const m = sys === "metric";
  switch (q) {
    case "mass":
      return m ? { label: "kg", factor: 1, digits: 0 } : { label: "lb", factor: 0.45359237, digits: 0 };
    case "length":
    case "barLength":
      return m ? { label: "mm", factor: 0.001, digits: q === "barLength" ? 1 : 0 } : { label: "in", factor: 0.0254, digits: 2 };
    case "spring":
      return { label: spring, factor: SPRING[spring], digits: spring === "lb/in" ? 0 : spring === "kgf/mm" ? 2 : 1 };
    case "roll":
      return m
        ? { label: "N·m/deg", factor: 180 / Math.PI, digits: 0 }
        : { label: "lb·ft/deg", factor: (1.3558179483 * 180) / Math.PI, digits: 0 };
    case "damping":
      return m ? { label: "N·s/m", factor: 1, digits: 0 } : { label: "lbf·s/in", factor: 175.126835, digits: 1 };
    case "force":
      return m ? { label: "kg", factor: 9.80665, digits: 0 } : { label: "lb", factor: 4.4482216, digits: 0 };
    case "modulus":
      return { label: "GPa", factor: 1e9, digits: 1 };
    case "ratio":
      return { label: "", factor: 1, digits: 3 };
    case "percent":
      return { label: "%", factor: 0.01, digits: 1 };
    case "angle":
      return { label: "°", factor: 1, digits: 2 };
  }
}

export const toDisplay = (si: number, u: UnitDef) => si / u.factor;
export const fromDisplay = (v: number, u: UnitDef) => v * u.factor;
export const fmt = (si: number, u: UnitDef, digits = u.digits) =>
  Number.isFinite(si) ? toDisplay(si, u).toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits }) : "—";

/** mm ↔ display length for the hardpoint editor (stored in mm there). */
export const mmUnit = (sys: UnitSystem): UnitDef =>
  sys === "metric" ? { label: "mm", factor: 1, digits: 1 } : { label: "in", factor: 25.4, digits: 2 };
