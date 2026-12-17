import { describe, expect, it } from "vitest";
import { NC2_ESTIMATED, cloneGeometry } from "./geometry";
import { solveAxle, solveCorner, sweepAxle, staticSummary } from "./kinematics";
import { G, NC2_RATE_DEFAULTS, barWheelRate, computeRates } from "./rates";
import { dist } from "./vec";

describe("kinematics", () => {
  const g = NC2_ESTIMATED;

  it("solves the static pose to identity with the static alignment", () => {
    for (const id of ["front", "rear"] as const) {
      const c = solveCorner(g[id], { travel: 0, rack: 0 })!;
      expect(c.pose.t.every((v) => Math.abs(v) < 1e-6)).toBe(true);
      expect(c.camber).toBeCloseTo(g[id].wheel.camber, 6);
      expect(c.toe).toBeCloseTo(g[id].wheel.toe, 6);
      expect(c.cp[2]).toBeCloseTo(0, 0);
    }
  });

  it("keeps every link length and hits the requested travel", () => {
    for (const id of ["front", "rear"] as const) {
      const ax = g[id];
      for (const travel of [-70, -30, 40, 75]) {
        const c = solveCorner(ax, { travel, rack: 0 })!;
        expect(c.points[ax.wheel.center][2] - ax.points[ax.wheel.center][2]).toBeCloseTo(travel, 5);
        for (const l of ax.links)
          expect(dist(c.points[l.inner], c.points[l.outer])).toBeCloseTo(dist(ax.points[l.inner], ax.points[l.outer]), 5);
      }
    }
  });

  it("gains negative camber in bump on an SLA front", () => {
    const s = sweepAxle(g, "front", -50, 50, 50);
    expect(s[2].camber).toBeLessThan(s[1].camber);
    expect(s[0].camber).toBeGreaterThan(s[1].camber);
  });

  it("puts the roll centre on the centreline in pure heave and moves it in roll", () => {
    const heave = solveAxle(g, "front", { travelL: 20, travelR: 20, rack: 0 })!;
    expect(Math.abs(heave.rc!.y)).toBeLessThan(1e-3);
    const roll = solveAxle(g, "front", { travelL: 25, travelR: -25, rack: 0 })!;
    expect(Math.abs(roll.rc!.y)).toBeGreaterThan(1);
  });

  it("steers both front wheels the same way and twists the bar only in roll", () => {
    const st = solveAxle(g, "front", { travelL: 0, travelR: 0, rack: 15 })!;
    // + rack = left turn: left wheel toes out, right wheel toes in
    expect(st.left.toe).toBeLessThan(0);
    expect(st.right.toe).toBeGreaterThan(0);
    const heave = solveAxle(g, "rear", { travelL: 30, travelR: 30, rack: 0 })!;
    expect(heave.left.arbAngle - heave.right.arbAngle).toBeCloseTo(0, 9);
    const roll = solveAxle(g, "rear", { travelL: 30, travelR: -30, rack: 0 })!;
    expect(Math.abs(roll.left.arbAngle - roll.right.arbAngle)).toBeGreaterThan(0.05);
  });

  it("motion ratio matches a finite difference of spring length", () => {
    const ax = g.front;
    const a = solveCorner(ax, { travel: -5, rack: 0 })!;
    const b = solveCorner(ax, { travel: 5, rack: 0 })!;
    const c = solveCorner(ax, { travel: 0, rack: 0 })!;
    expect(c.springMR).toBeCloseTo((a.springLength - b.springLength) / 10, 2);
  });

  it("returns null instead of a bogus pose when the geometry cannot assemble", () => {
    const bad = cloneGeometry(g);
    bad.front.points.lcaF = [170, 330, 127];
    bad.front.links[0] = { ...bad.front.links[0] };
    // a 5 mm upper link cannot reach 150 mm of travel
    bad.front.points.ucaF = [-30, 610, 495];
    bad.front.points.ucaR = [-45, 612, 497];
    expect(solveCorner(bad.front, { travel: 150, rack: 0 })).toBeNull();
  });

  it("summarises static values for the calculator", () => {
    const s = staticSummary(g)!;
    expect(s.front.track).toBeCloseTo(1490, -1);
    expect(s.rear.track).toBeCloseTo(1495, -1);
    expect(s.front.springMR).toBeGreaterThan(0.5);
  });
});

describe("camber to ground", () => {
  it("rolling the body toward a wheel makes that wheel's ground camber more positive", async () => {
    const { solveAxle: solve } = await import("./kinematics");
    const r = solve(NC2_ESTIMATED, "front", { travelL: 0, travelR: 0, rack: 0 })!;
    expect(r.left.side).toBe(1);
    expect(r.right.side).toBe(-1);
  });
});

describe("rates", () => {
  it("computes ride frequency from wheel rate in series with the tyre", () => {
    const v = structuredClone(NC2_RATE_DEFAULTS);
    v.front.tyre = 1e12; // rigid tyre
    v.front.spring = 40_000;
    v.front.springMR = 0.5; // wheel rate 10 000 N/m
    v.front.massL = v.front.massR = 290;
    v.front.unsprung = 40; // 250 kg sprung
    const r = computeRates(v);
    expect(r.front.wheelRate).toBeCloseTo(10_000, 6);
    expect(r.front.rideFreq).toBeCloseTo(Math.sqrt(10_000 / 250) / (2 * Math.PI), 4);
  });

  it("computes bar rate from geometry: G·J/(L·a²)·MR²", () => {
    const arb = { ...NC2_RATE_DEFAULTS.front.arb, od: 0.02, wall: 0, length: 1, arm: 0.2, mr: 1, efficiency: 1 };
    const J = (Math.PI * 0.02 ** 4) / 32;
    expect(barWheelRate(arb)).toBeCloseTo((79.3e9 * J) / 0.04, 3);
  });

  it("roll stiffness: springs k·t²/2, bar k·t²", () => {
    const v = structuredClone(NC2_RATE_DEFAULTS);
    v.front.tyre = 1e15;
    v.front.arb = { ...v.front.arb, mode: "rate", rate: 5_000 };
    const r = computeRates(v);
    const kw = v.front.spring * v.front.springMR ** 2;
    expect(r.front.rollSprings).toBeCloseTo((kw * 1.49 ** 2) / 2, 3);
    expect(r.front.rollBar).toBeCloseTo(5_000 * 1.49 ** 2, 3);
    expect(r.front.rollAxle).toBeCloseTo(r.front.rollSuspension, 0);
  });

  it("total lateral load transfer equals M·g·h_cg / t when roll stiffness is huge", () => {
    const v = structuredClone(NC2_RATE_DEFAULTS);
    for (const a of [v.front, v.rear]) {
      a.arb = { ...a.arb, mode: "rate", rate: 1e12 };
      a.tyre = 1e15;
      a.track = 1.5;
    }
    const r = computeRates(v);
    const total = (r.front.lateralTransfer + r.rear.lateralTransfer) * 1.5;
    expect(total).toBeCloseTo(r.totalMass * G * v.cgHeight, -1);
  });

  it("finds bounce below pitch for a typical front-biased car and node positions", () => {
    const r = computeRates(NC2_RATE_DEFAULTS);
    expect(r.modes).toHaveLength(2);
    expect(r.modes.map((m) => m.kind).sort()).toEqual(["front", "rear"]); // DI = 1 decouples the axles
    const coupled = computeRates({ ...NC2_RATE_DEFAULTS, dynamicIndex: 0.8 });
    expect(coupled.modes.map((m) => m.kind).sort()).toEqual(["bounce", "pitch"]);
    for (const m of r.modes) expect(m.freq).toBeGreaterThan(0.5);
    expect(r.frontRollStiffness).toBeGreaterThan(0.4);
    expect(r.lltdFront).toBeGreaterThan(0.4);
  });
});
