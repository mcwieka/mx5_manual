/**
 * Rigid-body kinematics for a five-link independent suspension corner.
 *
 * The upright has 6 DOF. Five fixed-length links remove five, and the sixth is driven by wheel travel
 * (vertical displacement of the wheel centre relative to the body). The pose is solved by Newton–Raphson
 * on the translation and rotation vector of the upright.
 */
import type { AxleGeometry, SuspensionGeometry } from "./geometry";
import {
  type V3,
  add,
  cross,
  deg,
  dist,
  dot,
  matVec,
  mirrorY,
  reject,
  rotateAbout,
  rotation,
  scale,
  solveLinear,
  sub,
  unit,
} from "./vec";

export interface Pose {
  t: V3; // wheel-centre translation from static, mm
  w: V3; // upright rotation vector from static, rad
}
export const STATIC_POSE: Pose = { t: [0, 0, 0], w: [0, 0, 0] };

export interface CornerInput {
  /** Wheel-centre vertical travel relative to the body, mm (+ = bump). */
  travel: number;
  /** Rack displacement toward this corner's side, mm (front only). */
  rack: number;
}

export interface CornerState {
  pose: Pose;
  /** Every hardpoint at this state, in the LEFT-corner frame. */
  points: Record<string, V3>;
  wheelAxis: V3; // unit, outboard
  cp: V3; // tyre contact point
  camber: number; // deg, negative = top in
  toe: number; // deg, positive = toe-in
  springLength: number; // mm
  arbAngle: number; // rad, bar arm rotation from static
  arbEnd: V3;
  caster?: number;
  kpi?: number;
  scrub?: number; // mm, positive = steering axis meets ground inboard of the contact point
  trail?: number; // mm, positive = steering axis meets ground ahead of the contact point
}

/** Static link lengths, computed once per geometry. */
function linkLengths(ax: AxleGeometry) {
  const L: Record<string, number> = {};
  for (const l of ax.links) L[l.id] = dist(ax.points[l.inner], ax.points[l.outer]);
  return L;
}

function staticWheelAxis(ax: AxleGeometry): V3 {
  const toe = (ax.wheel.toe * Math.PI) / 180;
  const cam = (ax.wheel.camber * Math.PI) / 180;
  return [Math.sin(toe) * Math.cos(cam), Math.cos(toe) * Math.cos(cam), -Math.sin(cam)];
}

function bodyPoint(ax: AxleGeometry, id: string, rack: number): V3 {
  const p = ax.points[id];
  return ax.rack === id ? [p[0], p[1] + rack, p[2]] : p;
}

function uprightPoint(ax: AxleGeometry, id: string, pose: Pose, R = rotation(pose.w)): V3 {
  const c0 = ax.points[ax.wheel.center];
  return add(add(c0, pose.t), matVec(R, sub(ax.points[id], c0)));
}

function residuals(ax: AxleGeometry, L: Record<string, number>, pose: Pose, input: CornerInput): number[] {
  const R = rotation(pose.w);
  const r = ax.links.map(
    (l) => dist(bodyPoint(ax, l.inner, input.rack), uprightPoint(ax, l.outer, pose, R)) - L[l.id],
  );
  r.push(pose.t[2] - input.travel);
  return r;
}

const toVec = (p: Pose) => [...p.t, ...p.w];
const toPose = (x: number[]): Pose => ({ t: [x[0], x[1], x[2]], w: [x[3], x[4], x[5]] });

function newton(ax: AxleGeometry, L: Record<string, number>, input: CornerInput, guess: Pose): Pose | null {
  let x = toVec(guess);
  for (let it = 0; it < 40; it++) {
    const r = residuals(ax, L, toPose(x), input);
    const err = Math.max(...r.map(Math.abs));
    if (err < 1e-7) return toPose(x);
    const J: number[][] = r.map(() => new Array(6).fill(0));
    for (let j = 0; j < 6; j++) {
      const h = j < 3 ? 1e-5 : 1e-8;
      const xp = [...x];
      xp[j] += h;
      const rp = residuals(ax, L, toPose(xp), input);
      for (let i = 0; i < 6; i++) J[i][j] = (rp[i] - r[i]) / h;
    }
    const dx = solveLinear(
      J,
      r.map((v) => -v),
    );
    if (!dx || dx.some((v) => !Number.isFinite(v))) return null;
    // Damp large steps so Newton stays on the assembly branch it started on.
    const step = Math.max(Math.abs(dx[0]), Math.abs(dx[1]), Math.abs(dx[2]), 1e3 * Math.max(...dx.slice(3).map(Math.abs)));
    const k = step > 20 ? 20 / step : 1;
    x = x.map((v, i) => v + k * dx[i]);
  }
  return null;
}

const lengthCache = new WeakMap<AxleGeometry, Record<string, number>>();
function lengths(ax: AxleGeometry) {
  let L = lengthCache.get(ax);
  if (!L) lengthCache.set(ax, (L = linkLengths(ax)));
  return L;
}

/** Solve the upright pose. Walks from the static pose in steps when no good guess is available. */
export function solvePose(ax: AxleGeometry, input: CornerInput, guess?: Pose): Pose | null {
  const L = lengths(ax);
  if (guess) {
    const p = newton(ax, L, input, guess);
    if (p) return p;
  }
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(input.travel) / 10, Math.abs(input.rack) / 10)));
  let pose: Pose | null = STATIC_POSE;
  for (let i = 1; i <= n && pose; i++)
    pose = newton(ax, L, { travel: (input.travel * i) / n, rack: (input.rack * i) / n }, pose);
  return pose;
}

function armFrame(a: V3, b: V3, o: V3): [V3, V3, V3] {
  const e1 = unit(sub(b, a));
  const e2 = unit(reject(sub(o, a), e1));
  return [e1, e2, cross(e1, e2)];
}

function solveArb(ax: AxleGeometry, linkLower: V3, guess = 0) {
  const P = ax.points[ax.arb.pivot];
  const E0 = ax.points[ax.arb.armEnd];
  const Llink = dist(E0, ax.points[ax.arb.linkLower]);
  const axis: V3 = [0, 1, 0];
  const f = (th: number) => dist(rotateAbout(E0, P, axis, th), linkLower) - Llink;
  let th = guess;
  for (let i = 0; i < 30; i++) {
    const v = f(th);
    if (Math.abs(v) < 1e-8) break;
    const d = (f(th + 1e-7) - v) / 1e-7;
    if (Math.abs(d) < 1e-12) break;
    th -= Math.max(-0.2, Math.min(0.2, v / d));
  }
  return { angle: th, end: rotateAbout(E0, P, axis, th), radius: Math.hypot(E0[0] - P[0], E0[2] - P[2]) };
}

/** Full corner state at a solved pose. */
export function cornerState(ax: AxleGeometry, pose: Pose, rack: number, arbGuess = 0): CornerState {
  const R = rotation(pose.w);
  const points: Record<string, V3> = {};
  const P0 = ax.points;
  for (const [id, info] of Object.entries(ax.info)) {
    if (info.on === "body") points[id] = bodyPoint(ax, id, rack);
    else if (info.on === "upright") points[id] = uprightPoint(ax, id, pose, R);
  }
  for (const [id, info] of Object.entries(ax.info)) {
    if (!info.on.startsWith("arm:")) continue;
    const arm = ax.arms[info.on.slice(4)];
    const [a, b] = [P0[arm.a], P0[arm.b]];
    const F0 = armFrame(a, b, P0[arm.outer]);
    const F = armFrame(a, b, points[arm.outer]);
    const rel = sub(P0[id], a);
    const local = F0.map((e) => dot(rel, e));
    points[id] = add(a, add(add(scale(F[0], local[0]), scale(F[1], local[1])), scale(F[2], local[2])));
  }

  const wheelAxis = matVec(R, staticWheelAxis(ax));
  const wc = points[ax.wheel.center];
  const down = unit(reject([0, 0, -1], wheelAxis));
  const cp = add(wc, scale(down, ax.wheel.radius));
  const arb = solveArb(ax, points[ax.arb.linkLower], arbGuess);
  points[ax.arb.armEnd] = arb.end;

  const s: CornerState = {
    pose,
    points,
    wheelAxis,
    cp,
    camber: -deg(Math.asin(wheelAxis[2])),
    toe: deg(Math.atan2(wheelAxis[0], wheelAxis[1])),
    springLength: dist(points[ax.spring.lower], points[ax.spring.upper]),
    arbAngle: arb.angle,
    arbEnd: arb.end,
  };
  if (ax.kingpin) {
    const lo = points[ax.kingpin[0]];
    const k = unit(sub(points[ax.kingpin[1]], lo));
    s.caster = deg(Math.atan2(-k[0], k[2]));
    s.kpi = deg(Math.atan2(-k[1], k[2]));
    const g = add(lo, scale(k, (cp[2] - lo[2]) / k[2])); // axis meets the contact-patch plane
    s.scrub = cp[1] - g[1];
    s.trail = g[0] - cp[0];
  }
  return s;
}

export interface CornerResult extends CornerState {
  input: CornerInput;
  /** +1 = left corner, −1 = right corner (whose values are in the mirrored frame). */
  side: 1 | -1;
  /** Spring compression per unit wheel travel. */
  springMR: number;
  /** Stabilizer arm-end motion per unit wheel travel. */
  arbMR: number;
  /** Contact-point velocity per mm of wheel travel. */
  dcp: V3;
  /** Wheel-centre velocity per mm of wheel travel. */
  dwc: V3;
  /** deg per mm of wheel travel. */
  dCamber: number;
  dToe: number;
}

const H = 0.5; // mm, finite-difference half-step

/** Solve a corner and its local derivatives (motion ratios, instant-centre data). */
export function solveCorner(ax: AxleGeometry, input: CornerInput, guess?: Pose): CornerResult | null {
  const pose = solvePose(ax, input, guess);
  if (!pose) return null;
  const s = cornerState(ax, pose, input.rack);
  const pp = solvePose(ax, { ...input, travel: input.travel + H }, pose);
  const pm = solvePose(ax, { ...input, travel: input.travel - H }, pose);
  if (!pp || !pm) return null;
  const sp = cornerState(ax, pp, input.rack, s.arbAngle);
  const sm = cornerState(ax, pm, input.rack, s.arbAngle);
  const radius = Math.hypot(
    ax.points[ax.arb.armEnd][0] - ax.points[ax.arb.pivot][0],
    ax.points[ax.arb.armEnd][2] - ax.points[ax.arb.pivot][2],
  );
  const wcId = ax.wheel.center;
  return {
    ...s,
    input,
    side: 1,
    springMR: -(sp.springLength - sm.springLength) / (2 * H),
    arbMR: (Math.abs(sp.arbAngle - sm.arbAngle) * radius) / (2 * H),
    dcp: scale(sub(sp.cp, sm.cp), 1 / (2 * H)),
    dwc: scale(sub(sp.points[wcId], sm.points[wcId]), 1 / (2 * H)),
    dCamber: (sp.camber - sm.camber) / (2 * H),
    dToe: (sp.toe - sm.toe) / (2 * H),
  };
}

export interface AxleInput {
  travelL: number;
  travelR: number;
  /** Rack displacement, mm, + = rack moves toward the car's left. */
  rack: number;
}

export interface AxleResult {
  left: CornerResult;
  /** Right corner, still expressed in the mirrored (left) frame. Use `mirrorPoint` for display. */
  right: CornerResult;
  /** Kinematic roll centre in the body frame (y, z), mm; null if the lines are parallel. */
  rc: { y: number; z: number; height: number } | null;
  /** Side-view anti-geometry, % (front: anti-dive; rear: anti-squat and anti-lift). */
  antiDive?: number;
  antiSquat?: number;
  antiLift?: number;
}

export const mirrorPoint = mirrorY;

/** Front-view roll centre from the two contact-point velocities (lines ⟂ velocity through each contact point). */
function rollCentre(l: CornerResult, r: CornerResult) {
  const PL = [l.cp[1], l.cp[2]];
  const PR = [-r.cp[1], r.cp[2]];
  const dL = [-l.dcp[2], l.dcp[1]];
  const dR = [-r.dcp[2], -r.dcp[1]];
  // PL + s·dL = PR + u·dR
  const det = dL[0] * -dR[1] - dL[1] * -dR[0];
  if (Math.abs(det) < 1e-9) return null;
  const bx = PR[0] - PL[0],
    by = PR[1] - PL[1];
  const s = (bx * -dR[1] - by * -dR[0]) / det;
  const y = PL[0] + s * dL[0];
  const z = PL[1] + s * dL[1];
  // height above the line joining the contact points
  const g = [PR[0] - PL[0], PR[1] - PL[1]];
  const gl = Math.hypot(g[0], g[1]);
  const n = [-g[1] / gl, g[0] / gl];
  const nz = n[1] < 0 ? [-n[0], -n[1]] : n;
  const height = (y - PL[0]) * nz[0] + (z - PL[1]) * nz[1];
  if (!Number.isFinite(y) || Math.abs(height) > 1e5) return null;
  return { y, z, height };
}

export function solveAxle(
  g: SuspensionGeometry,
  axleId: "front" | "rear",
  input: AxleInput,
  guess?: { left?: Pose; right?: Pose },
): AxleResult | null {
  const ax = g[axleId];
  const rack = ax.rack ? input.rack : 0;
  const left = solveCorner(ax, { travel: input.travelL, rack }, guess?.left);
  const right = solveCorner(ax, { travel: input.travelR, rack: -rack }, guess?.right);
  if (!left || !right) return null;
  right.side = -1;
  const res: AxleResult = { left, right, rc: rollCentre(left, right) };
  const lh = g.vehicle.wheelbase / g.vehicle.cgHeight;
  const avg = (f: (c: CornerResult) => number) => (f(left) + f(right)) / 2;
  if (axleId === "front") {
    res.antiDive = avg((c) => c.dcp[0] / c.dcp[2]) * lh * g.vehicle.frontBrake * 100;
  } else {
    res.antiLift = avg((c) => -c.dcp[0] / c.dcp[2]) * lh * (1 - g.vehicle.frontBrake) * 100;
    res.antiSquat = avg((c) => -c.dwc[0] / c.dwc[2]) * lh * 100;
  }
  return res;
}

export interface SweepPoint {
  travel: number;
  camber: number;
  toe: number;
  springMR: number;
  rcHeight: number | null;
}

/** Symmetric heave sweep (no steer), for the characteristic curves. */
export function sweepAxle(g: SuspensionGeometry, axleId: "front" | "rear", from = -75, to = 75, step = 5) {
  const out: SweepPoint[] = [];
  // Walk outward from static in both directions so each solve starts from its neighbour.
  for (const dir of [-1, 1]) {
    let guess: Pose | undefined;
    for (let t = dir < 0 ? 0 : step; dir < 0 ? t >= from : t <= to; t += dir * step) {
      const r = solveAxle(g, axleId, { travelL: t, travelR: t, rack: 0 }, { left: guess, right: guess });
      if (!r) break;
      guess = r.left.pose;
      out.push({ travel: t, camber: r.left.camber, toe: r.left.toe, springMR: r.left.springMR, rcHeight: r.rc?.height ?? null });
    }
  }
  return out.sort((a, b) => a.travel - b.travel);
}

/** Static-ride-height numbers the rate calculator can borrow. */
export function staticSummary(g: SuspensionGeometry) {
  const f = solveAxle(g, "front", { travelL: 0, travelR: 0, rack: 0 });
  const r = solveAxle(g, "rear", { travelL: 0, travelR: 0, rack: 0 });
  if (!f || !r) return null;
  return {
    front: { springMR: f.left.springMR, arbMR: f.left.arbMR, rcHeight: f.rc?.height ?? 0, track: 2 * f.left.cp[1] },
    rear: { springMR: r.left.springMR, arbMR: r.left.arbMR, rcHeight: r.rc?.height ?? 0, track: 2 * r.left.cp[1] },
    wheelbase: g.vehicle.wheelbase,
    cgHeight: g.vehicle.cgHeight,
    tyreRadius: (g.front.wheel.radius + g.rear.wheel.radius) / 2,
  };
}

