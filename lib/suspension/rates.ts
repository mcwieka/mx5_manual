/**
 * Ride and roll calculations. All inputs and outputs use SI units (kg, m, N, rad) unless the name says
 * otherwise.
 *
 * Definitions:
 * - Motion ratio (MR) = spring (or bar-end) travel / wheel travel. Wheel rate = k · MR².
 * - Anti-roll bar "wheel rate" = force at one wheel per unit of *relative* wheel displacement (the other wheel
 *   held). An axle in roll angle φ has relative displacement t·φ, so the bar's roll stiffness is k_bar · t².
 * - Springs: each wheel moves ±(t/2)·φ, so their roll stiffness is k_wheel · t² / 2.
 */
export const G = 9.80665;

export interface ArbInput {
  mode: "geometry" | "rate";
  /** Outer diameter, m. */
  od: number;
  /** Wall thickness, m (0 = solid). */
  wall: number;
  /** Effective torsion length between the arm roots, m. */
  length: number;
  /** Lever-arm length (bar axis to link), m. */
  arm: number;
  /** Bar-end travel / wheel travel. */
  mr: number;
  /** Shear modulus, Pa. */
  shearModulus: number;
  /** Fraction of the ideal torsional rate actually delivered (arm bending, bushings), 0–1. */
  efficiency: number;
  /** Direct wheel rate when mode = "rate", N/m. */
  rate: number;
}

export interface AxleRateInput {
  /** Corner masses (total, incl. unsprung), kg. */
  massL: number;
  massR: number;
  /** Unsprung mass per corner, kg. */
  unsprung: number;
  /** Spring rate, N/m. */
  spring: number;
  springMR: number;
  /** Tyre vertical rate, N/m. */
  tyre: number;
  /** Track width, m. */
  track: number;
  /** Roll-centre height, m. */
  rcHeight: number;
  arb: ArbInput;
}

export interface VehicleRateInput {
  front: AxleRateInput;
  rear: AxleRateInput;
  wheelbase: number; // m
  cgHeight: number; // m (whole vehicle)
  tyreRadius: number; // m, used as the unsprung CG height
  /** Pitch dynamic index k²/(a·b); about 1 for most cars. */
  dynamicIndex: number;
  /** Target damping ratio for the damping guidance. */
  dampingRatio: number;
}

/** Torsional rate of the bar's centre section, N·m/rad. */
export function barTorsionalRate(b: ArbInput) {
  const id = b.wall > 0 && 2 * b.wall < b.od ? b.od - 2 * b.wall : 0;
  const J = (Math.PI * (b.od ** 4 - id ** 4)) / 32;
  return (b.shearModulus * J) / b.length;
}

/** Bar rate at the wheel, N/m (relative-displacement definition). */
export function barWheelRate(b: ArbInput) {
  if (b.mode === "rate") return b.rate;
  const kEnd = barTorsionalRate(b) / b.arm ** 2; // force at the arm ends per unit relative end travel
  return kEnd * b.mr ** 2 * b.efficiency;
}

const hz = (k: number, m: number) => Math.sqrt(k / m) / (2 * Math.PI);
const series = (a: number, b: number) => (a * b) / (a + b);

export interface AxleRates {
  cornerMass: number;
  sprungCorner: number;
  wheelRate: number; // N/m
  rideRate: number; // N/m (wheel rate in series with tyre)
  rideFreq: number; // Hz, including tyre
  rideFreqNoTyre: number; // Hz, suspension only
  wheelHopFreq: number; // Hz
  barTorsional: number; // N·m/rad (geometry mode only)
  barWheelRate: number; // N/m
  rollSprings: number; // N·m/rad
  rollBar: number; // N·m/rad
  rollSuspension: number; // N·m/rad
  rollTyres: number; // N·m/rad
  rollAxle: number; // N·m/rad, suspension in series with tyres
  barShare: number; // fraction of the axle's suspension roll stiffness from the bar
  critDamping: number; // N·s/m at the wheel (whole sprung corner)
  dampingWheel: number; // N·s/m at the wheel for the target ratio
  dampingDamper: number; // N·s/m at the damper for the target ratio
  lateralTransfer: number; // N per g
}

export interface VehicleRates {
  front: AxleRates;
  rear: AxleRates;
  totalMass: number;
  sprungMass: number;
  sprungCgHeight: number;
  frontWeight: number; // fraction
  rollAxisAtCg: number; // m
  rollArm: number; // m, sprung CG above roll axis
  rollStiffness: number; // N·m/rad
  frontRollStiffness: number; // fraction ("front roll couple")
  rollGradient: number; // rad per g
  lltdFront: number; // fraction of total lateral load transfer on the front axle
  freqRatio: number; // rear/front ride frequency
  modes: { freq: number; nodeFromFront: number | null; kind: ModeKind }[];
}

/**
 * Name a ride mode by where its node sits. A node inside the wheelbase is pitch, outside is bounce. A node at
 * an axle (dynamic index ≈ 1) means the other end moves alone.
 */
export type ModeKind = "bounce" | "pitch" | "front" | "rear";
function modeKind(node: number | null, l: number): ModeKind {
  if (node === null) return "bounce";
  const tol = 0.02 * l;
  if (Math.abs(node - l) < tol) return "front"; // node at rear axle → front end moves
  if (Math.abs(node) < tol) return "rear";
  return node > 0 && node < l ? "pitch" : "bounce";
}

function axle(a: AxleRateInput, zeta: number): Omit<AxleRates, "lateralTransfer"> {
  const cornerMass = (a.massL + a.massR) / 2;
  const sprungCorner = cornerMass - a.unsprung;
  const wheelRate = a.spring * a.springMR ** 2;
  const rideRate = series(wheelRate, a.tyre);
  const bw = barWheelRate(a.arb);
  const t2 = a.track ** 2;
  const rollSprings = (wheelRate * t2) / 2;
  const rollBar = bw * t2;
  const rollSuspension = rollSprings + rollBar;
  const rollTyres = (a.tyre * t2) / 2;
  const critDamping = 2 * Math.sqrt(rideRate * sprungCorner);
  return {
    cornerMass,
    sprungCorner,
    wheelRate,
    rideRate,
    rideFreq: hz(rideRate, sprungCorner),
    rideFreqNoTyre: hz(wheelRate, sprungCorner),
    wheelHopFreq: hz(wheelRate + a.tyre, a.unsprung),
    barTorsional: a.arb.mode === "geometry" ? barTorsionalRate(a.arb) : NaN,
    barWheelRate: bw,
    rollSprings,
    rollBar,
    rollSuspension,
    rollTyres,
    rollAxle: series(rollSuspension, rollTyres),
    barShare: rollSuspension > 0 ? rollBar / rollSuspension : 0,
    critDamping,
    dampingWheel: zeta * critDamping,
    dampingDamper: (zeta * critDamping) / a.springMR ** 2,
  };
}

export function computeRates(v: VehicleRateInput): VehicleRates {
  const f = axle(v.front, v.dampingRatio);
  const r = axle(v.rear, v.dampingRatio);
  const l = v.wheelbase;
  const msF = 2 * f.sprungCorner,
    msR = 2 * r.sprungCorner;
  const muF = 2 * v.front.unsprung,
    muR = 2 * v.rear.unsprung;
  const ms = msF + msR;
  const M = ms + muF + muR;
  const frontWeight = (2 * f.cornerMass) / M;
  // Sprung CG height from the whole-car CG, taking the unsprung masses out at tyre-radius height.
  const hs = (M * v.cgHeight - (muF + muR) * v.tyreRadius) / ms;
  const aS = (l * msR) / ms; // front axle → sprung CG
  const bS = l - aS;
  const rollAxisAtCg = v.front.rcHeight + ((v.rear.rcHeight - v.front.rcHeight) * aS) / l;
  const H = hs - rollAxisAtCg;
  const Ws = ms * G;
  const Kf = f.rollAxle,
    Kr = r.rollAxle;
  const K = Kf + Kr;
  const denom = K - Ws * H;
  const rollGradient = (Ws * H) / denom;
  // Lateral load transfer per g (Milliken & Milliken, RCVD eq. 18.4): elastic + geometric + unsprung.
  const dWf = ((Ws * H * Kf) / denom + msF * G * v.front.rcHeight + muF * G * v.tyreRadius) / v.front.track;
  const dWr = ((Ws * H * Kr) / denom + msR * G * v.rear.rcHeight + muR * G * v.tyreRadius) / v.rear.track;

  // Bounce/pitch: two-DOF sprung mass on the two axle ride rates (θ nose-up, x forward from sprung CG).
  const kf = 2 * f.rideRate,
    kr = 2 * r.rideRate;
  const I = ms * v.dynamicIndex * aS * bS;
  const k11 = kf + kr,
    k12 = kf * aS - kr * bS,
    k22 = kf * aS ** 2 + kr * bS ** 2;
  const A = ms * I,
    B = -(k11 * I + k22 * ms),
    C = k11 * k22 - k12 ** 2;
  const disc = Math.sqrt(Math.max(0, B * B - 4 * A * C));
  const modes = [(-B - disc) / (2 * A), (-B + disc) / (2 * A)].map((lambda) => {
    // (k11 − λm)·Z + k12·Θ = 0 → node where Z + x·Θ = 0
    const ratio = Math.abs(k12) < 1e-9 ? null : -(k11 - lambda * ms) / k12; // Θ/Z
    const xNode = ratio === null || Math.abs(ratio) < 1e-12 ? null : -1 / ratio;
    const nodeFromFront = xNode === null ? null : aS - xNode;
    return { freq: Math.sqrt(Math.max(lambda, 0)) / (2 * Math.PI), nodeFromFront, kind: modeKind(nodeFromFront, l) };
  });
  return {
    front: { ...f, lateralTransfer: dWf },
    rear: { ...r, lateralTransfer: dWr },
    totalMass: M,
    sprungMass: ms,
    sprungCgHeight: hs,
    frontWeight,
    rollAxisAtCg,
    rollArm: H,
    rollStiffness: K,
    frontRollStiffness: Kf / K,
    rollGradient,
    lltdFront: dWf / (dWf + dWr),
    freqRatio: r.rideFreq / f.rideFreq,
    modes,
  };
}

/**
 * Estimated 2009 MX-5 (NC2, soft top, 6MT-class) baseline in SI. Masses and spring and bar sizes are
 * approximate, not factory data. Weigh and measure your car to replace them.
 */
export const NC2_RATE_DEFAULTS: VehicleRateInput = {
  front: {
    massL: 293,
    massR: 293,
    unsprung: 38,
    spring: 27_500, // ≈ 2.8 kgf/mm, 157 lb/in
    springMR: 0.69,
    tyre: 220_000,
    track: 1.49,
    rcHeight: 0.068,
    arb: {
      mode: "geometry",
      od: 0.0226,
      wall: 0.0036,
      length: 0.8,
      arm: 0.2,
      mr: 0.58,
      shearModulus: 79.3e9,
      efficiency: 0.9,
      rate: 15_000,
    },
  },
  rear: {
    massL: 270,
    massR: 270,
    unsprung: 40,
    spring: 19_600, // ≈ 2.0 kgf/mm, 112 lb/in
    springMR: 0.95,
    tyre: 220_000,
    track: 1.495,
    rcHeight: 0.088,
    arb: {
      mode: "geometry",
      od: 0.012,
      wall: 0,
      length: 0.75,
      arm: 0.17,
      mr: 0.94,
      shearModulus: 79.3e9,
      efficiency: 0.9,
      rate: 4_000,
    },
  },
  wheelbase: 2.33,
  cgHeight: 0.47,
  tyreRadius: 0.3,
  dynamicIndex: 1,
  dampingRatio: 0.3,
};
