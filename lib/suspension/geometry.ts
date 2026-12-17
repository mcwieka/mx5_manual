import type { V3 } from "./vec";

/**
 * Suspension hardpoint model.
 *
 * Coordinates are millimetres in a vehicle frame per axle: x forward, y left, z up. The origin is on the
 * ground, on the car's centreline, directly under that axle's wheel centres. Only the LEFT corner is stored;
 * the right corner is its mirror image.
 *
 * Every point lives on one of three bodies: the chassis ("body"), the wheel carrier ("upright"), or a
 * wishbone ("arm:<id>"), which rotates about the axis through its two inner pivots.
 */
export type AxleId = "front" | "rear";
export type PointOn = "body" | "upright" | `arm:${string}`;

export interface PointInfo {
  label: string;
  on: PointOn;
}

export interface LinkDef {
  id: string;
  label: string;
  inner: string; // body point
  outer: string; // upright point
  kind: "upper" | "lower" | "steer" | "trailing";
}

export interface ArmDef {
  /** The two body pivots that define the arm's rotation axis and the upright point it carries. */
  a: string;
  b: string;
  outer: string;
}

export interface AxleGeometry {
  id: AxleId;
  name: string;
  points: Record<string, V3>;
  info: Record<string, PointInfo>;
  /** Exactly five two-force links between body and upright (an A-arm counts as two). */
  links: LinkDef[];
  arms: Record<string, ArmDef>;
  /** Body point moved laterally by the steering rack (front only). */
  rack?: string;
  /** Lower and upper steering-axis ball joints (front only). */
  kingpin?: [string, string];
  spring: { lower: string; upper: string };
  /** Anti-roll bar: the bar axis runs laterally through `pivot`; `armEnd` is the drop-link top. */
  arb: { pivot: string; armEnd: string; linkLower: string };
  wheel: {
    center: string;
    /** Loaded tyre radius, mm. */
    radius: number;
    /** Tyre section width, mm. */
    width: number;
    /** Static camber (deg, negative = top in) and toe (deg per side, positive = toe-in). */
    camber: number;
    toe: number;
  };
}

export interface VehicleParams {
  wheelbase: number; // mm
  cgHeight: number; // mm
  /** Share of braking torque on the front axle, 0–1. */
  frontBrake: number;
}

export interface SuspensionGeometry {
  version: 1;
  vehicle: VehicleParams;
  front: AxleGeometry;
  rear: AxleGeometry;
}

/**
 * ESTIMATED geometry for a 2009 MX-5 (NC2). Mazda never published a hardpoint sheet. These points are a
 * plausible layout built around published dimensions:
 *  - wheelbase 2,330 mm, track 1,490 mm front and 1,495 mm rear
 *  - 205/45R17 tyres
 *  - the link layout shown in the factory manual: front double wishbone; rear multi-link with upper and lower
 *    lateral links, a toe-control link and upper and lower trailing links
 * Replace them with measured points for real analysis.
 */
export const NC2_ESTIMATED: SuspensionGeometry = {
  version: 1,
  vehicle: { wheelbase: 2330, cgHeight: 470, frontBrake: 0.68 },
  front: {
    id: "front",
    name: "Front: double wishbone",
    points: {
      lcaF: [170, 330, 127],
      lcaR: [-190, 345, 141],
      lbj: [5, 695, 125],
      ucaF: [90, 455, 462],
      ucaR: [-160, 470, 478],
      ubj: [-38, 615, 500],
      tieIn: [140, 360, 199],
      tieOut: [140, 668, 205],
      wc: [0, 742, 300],
      sprLo: [-15, 590, 175],
      sprUp: [-35, 545, 640],
      arbLo: [-95, 555, 168],
      arbEnd: [-100, 548, 312],
      arbPivot: [-300, 500, 300],
    },
    info: {
      lcaF: { label: "Lower arm, front pivot", on: "body" },
      lcaR: { label: "Lower arm, rear pivot", on: "body" },
      lbj: { label: "Lower ball joint", on: "upright" },
      ucaF: { label: "Upper arm, front pivot", on: "body" },
      ucaR: { label: "Upper arm, rear pivot", on: "body" },
      ubj: { label: "Upper ball joint", on: "upright" },
      tieIn: { label: "Tie rod, inner (rack)", on: "body" },
      tieOut: { label: "Tie rod, outer", on: "upright" },
      wc: { label: "Wheel centre", on: "upright" },
      sprLo: { label: "Coilover, lower (on lower arm)", on: "arm:lower" },
      sprUp: { label: "Coilover, upper (tower)", on: "body" },
      arbLo: { label: "Stabilizer link, lower (on lower arm)", on: "arm:lower" },
      arbEnd: { label: "Stabilizer link, upper (bar arm end)", on: "body" },
      arbPivot: { label: "Stabilizer bar axis (arm root)", on: "body" },
    },
    links: [
      { id: "lcaF", label: "Lower arm (front leg)", inner: "lcaF", outer: "lbj", kind: "lower" },
      { id: "lcaR", label: "Lower arm (rear leg)", inner: "lcaR", outer: "lbj", kind: "lower" },
      { id: "ucaF", label: "Upper arm (front leg)", inner: "ucaF", outer: "ubj", kind: "upper" },
      { id: "ucaR", label: "Upper arm (rear leg)", inner: "ucaR", outer: "ubj", kind: "upper" },
      { id: "tie", label: "Tie rod", inner: "tieIn", outer: "tieOut", kind: "steer" },
    ],
    arms: { lower: { a: "lcaF", b: "lcaR", outer: "lbj" }, upper: { a: "ucaF", b: "ucaR", outer: "ubj" } },
    rack: "tieIn",
    kingpin: ["lbj", "ubj"],
    spring: { lower: "sprLo", upper: "sprUp" },
    arb: { pivot: "arbPivot", armEnd: "arbEnd", linkLower: "arbLo" },
    wheel: { center: "wc", radius: 300, width: 205, camber: -0.6, toe: 0.05 },
  },
  rear: {
    id: "rear",
    name: "Rear: multi-link",
    points: {
      ulIn: [-15, 420, 445],
      ulOut: [-15, 640, 458],
      llIn: [20, 300, 150],
      llOut: [15, 690, 122],
      toeIn: [-170, 320, 188],
      toeOut: [-160, 680, 165],
      utIn: [360, 600, 410],
      utOut: [60, 655, 395],
      ltIn: [390, 640, 200],
      ltOut: [70, 695, 185],
      wc: [0, 742.3, 300],
      sprLo: [-35, 615, 235],
      sprUp: [-45, 585, 690],
      arbLo: [-115, 625, 205],
      arbEnd: [-120, 600, 330],
      arbPivot: [-310, 560, 330],
    },
    info: {
      ulIn: { label: "Upper lateral link, inner", on: "body" },
      ulOut: { label: "Upper lateral link, outer", on: "upright" },
      llIn: { label: "Lower lateral link, inner", on: "body" },
      llOut: { label: "Lower lateral link, ball joint", on: "upright" },
      toeIn: { label: "Toe-control link, inner", on: "body" },
      toeOut: { label: "Toe-control link, outer", on: "upright" },
      utIn: { label: "Upper trailing link, front", on: "body" },
      utOut: { label: "Upper trailing link, knuckle", on: "upright" },
      ltIn: { label: "Lower trailing link, front", on: "body" },
      ltOut: { label: "Lower trailing link, knuckle", on: "upright" },
      wc: { label: "Wheel centre", on: "upright" },
      sprLo: { label: "Coilover, lower (knuckle)", on: "upright" },
      sprUp: { label: "Coilover, upper (body)", on: "body" },
      arbLo: { label: "Stabilizer link, lower (knuckle)", on: "upright" },
      arbEnd: { label: "Stabilizer link, upper (bar arm end)", on: "body" },
      arbPivot: { label: "Stabilizer bar axis (arm root)", on: "body" },
    },
    links: [
      { id: "ul", label: "Upper lateral link", inner: "ulIn", outer: "ulOut", kind: "upper" },
      { id: "ll", label: "Lower lateral link", inner: "llIn", outer: "llOut", kind: "lower" },
      { id: "toe", label: "Toe-control link", inner: "toeIn", outer: "toeOut", kind: "steer" },
      { id: "ut", label: "Upper trailing link", inner: "utIn", outer: "utOut", kind: "trailing" },
      { id: "lt", label: "Lower trailing link", inner: "ltIn", outer: "ltOut", kind: "trailing" },
    ],
    arms: {},
    spring: { lower: "sprLo", upper: "sprUp" },
    arb: { pivot: "arbPivot", armEnd: "arbEnd", linkLower: "arbLo" },
    wheel: { center: "wc", radius: 300, width: 205, camber: -1.0, toe: 0.1 },
  },
};

export const cloneGeometry = (g: SuspensionGeometry): SuspensionGeometry => structuredClone(g);

/** Basic shape check for imported JSON. Returns an error message or null. */
export function validateGeometry(g: unknown): string | null {
  const s = g as SuspensionGeometry;
  if (!s || s.version !== 1 || !s.front || !s.rear || !s.vehicle) return "Not a suspension geometry file (version 1).";
  for (const ax of [s.front, s.rear]) {
    for (const id of Object.keys(NC2_ESTIMATED[ax.id].points)) {
      const p = ax.points?.[id];
      if (!Array.isArray(p) || p.length !== 3 || p.some((n) => typeof n !== "number" || !Number.isFinite(n)))
        return `${ax.id}.${id} must be [x, y, z] in mm.`;
    }
  }
  return null;
}
