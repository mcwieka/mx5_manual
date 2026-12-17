"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Link2, RotateCcw } from "lucide-react";
import { cx } from "@/lib/format";
import { staticSummary } from "@/lib/suspension/kinematics";
import { NC2_RATE_DEFAULTS, computeRates, type AxleRateInput, type AxleRates, type VehicleRateInput } from "@/lib/suspension/rates";
import { fmt, unitFor, type Quantity, type UnitDef } from "@/lib/suspension/units";
import { Segmented } from "../Segmented";
import { NumField } from "./NumField";
import { useGeometry, useUnitPrefs } from "./store";
import { usePersistent } from "./usePersistent";

interface CalcState {
  input: VehicleRateInput;
  /** Take motion ratios, roll-centre heights, tracks, wheelbase, CG height and tyre radius from the 3D model. */
  link: boolean;
}
const DEFAULT_STATE: CalcState = { input: NC2_RATE_DEFAULTS, link: true };
const validState = (v: unknown) => {
  const s = v as CalcState;
  return !!s?.input?.front?.arb && !!s.input.rear?.arb && typeof s.input.wheelbase === "number";
};

type AxleKey = "front" | "rear";

export function RateCalculator() {
  const [state, setState, resetState] = usePersistent<CalcState>("mx5.suspension.rates.v1", DEFAULT_STATE, validState);
  const [units, setUnits] = useUnitPrefs();
  const [geometry] = useGeometry();
  const model = useMemo(() => staticSummary(geometry), [geometry]);

  // Effective input: linked values come from the kinematic model.
  const input: VehicleRateInput = useMemo(() => {
    const i = structuredClone(state.input);
    if (state.link && model) {
      for (const a of ["front", "rear"] as const) {
        i[a].springMR = model[a].springMR;
        i[a].arb.mr = model[a].arbMR;
        i[a].rcHeight = model[a].rcHeight / 1000;
        i[a].track = model[a].track / 1000;
      }
      i.wheelbase = model.wheelbase / 1000;
      i.cgHeight = model.cgHeight / 1000;
      i.tyreRadius = model.tyreRadius / 1000;
    }
    return i;
  }, [state, model]);
  const r = useMemo(() => computeRates(input), [input]);
  const valid = Object.values(r.front).every((v) => !Number.isNaN(v)) && Number.isFinite(r.rollGradient);

  const u = (q: Quantity) => unitFor(q, units.system, units.spring);
  const setAxle = (a: AxleKey, fn: (x: AxleRateInput) => void) =>
    setState((s) => {
      const n = structuredClone(s);
      fn(n.input[a]);
      return n;
    });
  const setVehicle = (fn: (x: VehicleRateInput) => void) =>
    setState((s) => {
      const n = structuredClone(s);
      fn(n.input);
      return n;
    });
  const linked = state.link && !!model;

  // ---- input rows: [label, quantity, getter, setter, linked?]
  type InRow = { label: string; q: Quantity; get: (a: AxleRateInput) => number; set: (a: AxleRateInput, v: number) => void; link?: boolean; hint?: string; unit?: UnitDef };
  const pct: UnitDef = { label: "%", factor: 0.01, digits: 0 };
  const massRows: InRow[] = [
    { label: "Corner weight, left", q: "mass", get: (a) => a.massL, set: (a, v) => (a.massL = v), hint: "Scale reading, with driver and fuel as you want to analyse" },
    { label: "Corner weight, right", q: "mass", get: (a) => a.massR, set: (a, v) => (a.massR = v) },
    { label: "Unsprung mass per corner", q: "mass", get: (a) => a.unsprung, set: (a, v) => (a.unsprung = v), hint: "Wheel, tyre, brakes, knuckle, plus about half of the links, coilover and drop link" },
  ];
  const springRows: InRow[] = [
    { label: "Spring rate", q: "spring", get: (a) => a.spring, set: (a, v) => (a.spring = v) },
    { label: "Spring motion ratio", q: "ratio", get: (a) => a.springMR, set: (a, v) => (a.springMR = v), link: true, hint: "Spring travel ÷ wheel travel, including the coilover's angle" },
    { label: "Tyre vertical rate", q: "spring", get: (a) => a.tyre, set: (a, v) => (a.tyre = v), hint: "About 180–250 N/mm for a 205/45R17 at street pressures" },
    { label: "Track width", q: "length", get: (a) => a.track, set: (a, v) => (a.track = v), link: true },
    { label: "Roll-centre height", q: "length", get: (a) => a.rcHeight, set: (a, v) => (a.rcHeight = v), link: true },
  ];
  const barGeoRows: InRow[] = [
    { label: "Bar outer diameter", q: "barLength", get: (a) => a.arb.od, set: (a, v) => (a.arb.od = v) },
    { label: "Wall thickness (0 = solid)", q: "barLength", get: (a) => a.arb.wall, set: (a, v) => (a.arb.wall = v) },
    { label: "Effective torsion length", q: "length", get: (a) => a.arb.length, set: (a, v) => (a.arb.length = v), hint: "Distance between the bends where the arms start" },
    { label: "Lever arm length", q: "length", get: (a) => a.arb.arm, set: (a, v) => (a.arb.arm = v), hint: "Bar axis to drop-link hole, perpendicular" },
    { label: "Bar motion ratio", q: "ratio", get: (a) => a.arb.mr, set: (a, v) => (a.arb.mr = v), link: true, hint: "Arm-end travel ÷ wheel travel" },
    { label: "Efficiency", q: "percent", get: (a) => a.arb.efficiency, set: (a, v) => (a.arb.efficiency = v), unit: pct, hint: "Share of the ideal torsional rate that reaches the wheel (arm bending, bushings). 85–95% is typical" },
    { label: "Shear modulus", q: "modulus", get: (a) => a.arb.shearModulus, set: (a, v) => (a.arb.shearModulus = v), hint: "Spring steel ≈ 79.3 GPa" },
  ];
  const barRateRow: InRow = { label: "Bar wheel rate", q: "spring", get: (a) => a.arb.rate, set: (a, v) => (a.arb.rate = v), hint: "Force at one wheel per unit travel with the other wheel held" };

  const inputRow = (row: InRow) => {
    const isLinked = row.link && linked;
    return (
      <tr key={row.label}>
        <td className="py-1.5 pr-3 text-muted" title={row.hint}>
          <span className="flex items-center gap-1.5">
            {row.label}
            {isLinked && <Link2 className="size-3.5 text-accent" aria-label="from 3D model" />}
          </span>
        </td>
        {(["front", "rear"] as const).map((a) => (
          <td key={a} className="py-1 pr-2">
            <NumField
              label={`${a} ${row.label}`}
              si={row.get(input[a])}
              unit={row.unit ?? u(row.q)}
              disabled={isLinked}
              onChange={(v) => setAxle(a, (x) => row.set(x, v))}
            />
          </td>
        ))}
      </tr>
    );
  };

  // ---- result rows
  type OutRow = [string, (a: AxleRates) => string, string?];
  const hzFmt = (hz: number) => `${hz.toFixed(2)} Hz · ${Math.round(hz * 60)} cpm`;
  const outRows: { title: string; rows: OutRow[] }[] = [
    {
      title: "Ride",
      rows: [
        ["Sprung mass per corner", (a) => `${fmt(a.sprungCorner, u("mass"))} ${u("mass").label}`],
        ["Wheel rate (spring × MR²)", (a) => `${fmt(a.wheelRate, u("spring"))} ${u("spring").label}`],
        ["Ride rate (with tyre)", (a) => `${fmt(a.rideRate, u("spring"))} ${u("spring").label}`],
        ["Ride frequency", (a) => hzFmt(a.rideFreq), "Natural frequency of the sprung mass on the ride rate"],
        ["Suspension-only frequency", (a) => hzFmt(a.rideFreqNoTyre), "Ignores tyre compliance, as many spring calculators do"],
        ["Wheel-hop frequency", (a) => hzFmt(a.wheelHopFreq), "Unsprung mass between the wheel rate and the tyre"],
      ],
    },
    {
      title: "Roll",
      rows: [
        ["Bar torsional rate", (a) => (Number.isFinite(a.barTorsional) ? `${fmt(a.barTorsional, u("roll"))} ${u("roll").label}` : "—"), "Centre section only, before arm length and motion ratio"],
        ["Bar wheel rate", (a) => `${fmt(a.barWheelRate, u("spring"))} ${u("spring").label}`],
        ["Roll stiffness: springs", (a) => `${fmt(a.rollSprings, u("roll"))} ${u("roll").label}`],
        ["Roll stiffness: bar", (a) => `${fmt(a.rollBar, u("roll"))} ${u("roll").label}`],
        ["Roll stiffness: tyres", (a) => `${fmt(a.rollTyres, u("roll"))} ${u("roll").label}`],
        ["Axle roll stiffness", (a) => `${fmt(a.rollAxle, u("roll"))} ${u("roll").label}`, "Springs + bar, in series with the tyres"],
        ["Bar share of axle roll stiffness", (a) => `${(a.barShare * 100).toFixed(0)} %`],
        ["Lateral load transfer per g", (a) => `${fmt(a.lateralTransfer, u("force"))} ${u("force").label}`],
      ],
    },
    {
      title: `Damping at ζ = ${input.dampingRatio.toFixed(2)}`,
      rows: [
        ["Critical damping (at wheel)", (a) => `${fmt(a.critDamping, u("damping"))} ${u("damping").label}`],
        ["Target damping at wheel", (a) => `${fmt(a.dampingWheel, u("damping"))} ${u("damping").label}`],
        ["Target damping at damper", (a) => `${fmt(a.dampingDamper, u("damping"))} ${u("damping").label}`, "Wheel damping ÷ MR², using the spring motion ratio"],
      ],
    },
  ];

  const modeName = { bounce: "Bounce", pitch: "Pitch", front: "Front end", rear: "Rear end" } as const;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Unit system"
          value={units.system}
          onChange={(system) => setUnits((p) => ({ ...p, system }))}
          options={[
            { value: "metric", label: "Metric" },
            { value: "imperial", label: "Imperial" },
          ]}
        />
        <Segmented
          label="Spring rate unit"
          value={units.spring}
          onChange={(spring) => setUnits((p) => ({ ...p, spring }))}
          options={[
            { value: "N/mm", label: "N/mm" },
            { value: "kgf/mm", label: "kgf/mm" },
            { value: "lb/in", label: "lb/in" },
          ]}
        />
        <label className="flex items-center gap-2 rounded-lg border border-line bg-panel-2 px-3 py-1.5 text-sm" title="Motion ratios, roll centres, tracks, wheelbase, CG height and tyre radius come from the 3D kinematics page">
          <input
            type="checkbox"
            checked={state.link}
            onChange={(e) => setState((s) => ({ ...s, link: e.target.checked }))}
            className="accent-[var(--accent)]"
          />
          <Link2 className="size-3.5 text-accent" /> Use 3D model geometry
        </label>
        <button
          onClick={() => {
            if (confirm("Reset all calculator inputs to the estimated NC2 baseline?")) resetState();
          }}
          className="ml-auto flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-panel-2"
        >
          <RotateCcw className="size-4" /> Reset inputs
        </button>
      </div>

      {/* headline numbers */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tile label="Front ride freq." value={valid ? `${r.front.rideFreq.toFixed(2)} Hz` : "—"} sub={valid ? `${Math.round(r.front.rideFreq * 60)} cpm` : ""} />
        <Tile label="Rear ride freq." value={valid ? `${r.rear.rideFreq.toFixed(2)} Hz` : "—"} sub={valid ? `rear/front ${r.freqRatio.toFixed(2)}` : ""} />
        <Tile label="Front roll couple" value={valid ? `${(r.frontRollStiffness * 100).toFixed(1)} %` : "—"} sub="share of roll stiffness" accent />
        <Tile label="Front LLTD" value={valid ? `${(r.lltdFront * 100).toFixed(1)} %` : "—"} sub="share of lateral load transfer" accent />
        <Tile label="Roll gradient" value={valid ? `${((r.rollGradient * 180) / Math.PI).toFixed(2)} °/g` : "—"} sub="sprung mass" />
        <Tile label="Total roll stiffness" value={valid ? fmt(r.rollStiffness, u("roll")) : "—"} sub={u("roll").label} />
      </section>
      {!valid && (
        <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
          Some inputs are out of range: unsprung mass must be below the corner weight, and rates must be positive.
        </p>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-xl border border-line bg-panel p-4">
          <h2 className="mb-1 font-semibold">Inputs</h2>
          <p className="mb-3 text-xs text-muted">
            Defaults are an <b>estimated</b> 2009 NC2 soft top at curb weight. Spring and bar sizes are approximate, so
            weigh and measure your car to replace them.{" "}
            {linked && (
              <>
                <Link2 className="inline size-3 text-accent" /> fields come from the{" "}
                <Link href="/suspension" className="text-accent hover:underline">
                  3D model
                </Link>
                .
              </>
            )}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="py-1 pr-3 font-semibold" />
                  <th className="w-[38%] py-1 pr-2 font-semibold">Front</th>
                  <th className="w-[38%] py-1 pr-2 font-semibold">Rear</th>
                </tr>
              </thead>
              <tbody>
                <Group title="Weights" />
                {massRows.map(inputRow)}
                <Group title="Springs & geometry" />
                {springRows.map(inputRow)}
                <Group title="Anti-roll bar" />
                <tr>
                  <td className="py-1.5 pr-3 text-muted">Specify by</td>
                  {(["front", "rear"] as const).map((a) => (
                    <td key={a} className="py-1 pr-2">
                      <Segmented
                        size="sm"
                        label={`${a} bar input`}
                        value={input[a].arb.mode}
                        onChange={(mode) => setAxle(a, (x) => void (x.arb.mode = mode))}
                        options={[
                          { value: "geometry", label: "Bar size" },
                          { value: "rate", label: "Wheel rate" },
                        ]}
                      />
                    </td>
                  ))}
                </tr>
                {barGeoRows.map((row) => {
                  const any = input.front.arb.mode === "geometry" || input.rear.arb.mode === "geometry";
                  if (!any) return null;
                  return (
                    <tr key={row.label}>
                      <td className="py-1.5 pr-3 text-muted" title={row.hint}>
                        <span className="flex items-center gap-1.5">
                          {row.label}
                          {row.link && linked && <Link2 className="size-3.5 text-accent" />}
                        </span>
                      </td>
                      {(["front", "rear"] as const).map((a) => (
                        <td key={a} className="py-1 pr-2">
                          {input[a].arb.mode === "geometry" ? (
                            <NumField
                              label={`${a} ${row.label}`}
                              si={row.get(input[a])}
                              unit={row.unit ?? u(row.q)}
                              disabled={row.link && linked}
                              onChange={(v) => setAxle(a, (x) => row.set(x, v))}
                            />
                          ) : null}
                        </td>
                      ))}
                    </tr>
                  );
                })}
                {(input.front.arb.mode === "rate" || input.rear.arb.mode === "rate") && (
                  <tr>
                    <td className="py-1.5 pr-3 text-muted" title={barRateRow.hint}>
                      {barRateRow.label}
                    </td>
                    {(["front", "rear"] as const).map((a) => (
                      <td key={a} className="py-1 pr-2">
                        {input[a].arb.mode === "rate" ? (
                          <NumField label={`${a} bar wheel rate`} si={input[a].arb.rate} unit={u("spring")} onChange={(v) => setAxle(a, (x) => void (x.arb.rate = v))} />
                        ) : null}
                      </td>
                    ))}
                  </tr>
                )}
                <Group title="Vehicle" />
                <VehicleRow label="Wheelbase" linked={linked}>
                  <NumField label="Wheelbase" si={input.wheelbase} unit={u("length")} disabled={linked} onChange={(v) => setVehicle((x) => void (x.wheelbase = v))} />
                </VehicleRow>
                <VehicleRow label="CG height (whole car)" linked={linked}>
                  <NumField label="CG height" si={input.cgHeight} unit={u("length")} disabled={linked} onChange={(v) => setVehicle((x) => void (x.cgHeight = v))} />
                </VehicleRow>
                <VehicleRow label="Tyre loaded radius" linked={linked} hint="Used as the unsprung masses' CG height">
                  <NumField label="Tyre radius" si={input.tyreRadius} unit={u("length")} disabled={linked} onChange={(v) => setVehicle((x) => void (x.tyreRadius = v))} />
                </VehicleRow>
                <VehicleRow label="Pitch dynamic index" hint="k² ÷ (a·b). Near 1 decouples front and rear ride; road cars are often 0.8–1.2">
                  <NumField label="Dynamic index" si={input.dynamicIndex} unit={{ label: "", factor: 1, digits: 2 }} step={0.05} onChange={(v) => setVehicle((x) => void (x.dynamicIndex = v))} />
                </VehicleRow>
                <VehicleRow label="Target damping ratio ζ" hint="Comfort-oriented street cars are about 0.2–0.3; performance setups about 0.5–0.7">
                  <NumField label="Damping ratio" si={input.dampingRatio} unit={{ label: "", factor: 1, digits: 2 }} step={0.05} onChange={(v) => setVehicle((x) => void (x.dampingRatio = v))} />
                </VehicleRow>
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-5">
          <div className="rounded-xl border border-line bg-panel p-4">
            <h2 className="mb-3 font-semibold">Results</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] text-sm">
                <thead className="text-left text-xs uppercase tracking-wider text-muted">
                  <tr>
                    <th className="py-1 pr-3 font-semibold" />
                    <th className="py-1 pr-2 text-right font-semibold">Front</th>
                    <th className="py-1 text-right font-semibold">Rear</th>
                  </tr>
                </thead>
                <tbody>
                  {outRows.map((g) => (
                    <FragmentRows key={g.title} title={g.title}>
                      {g.rows.map(([label, f, hint]) => (
                        <tr key={label}>
                          <td className="py-1.5 pr-3 text-muted" title={hint}>
                            {label}
                          </td>
                          <td className="py-1.5 pr-2 text-right font-mono tabular-nums">{valid ? f(r.front) : "—"}</td>
                          <td className="py-1.5 text-right font-mono tabular-nums">{valid ? f(r.rear) : "—"}</td>
                        </tr>
                      ))}
                    </FragmentRows>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-panel p-4 text-sm">
            <h2 className="mb-2 font-semibold">Whole car</h2>
            <dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
              <KV k="Total mass" v={`${fmt(r.totalMass, u("mass"))} ${u("mass").label}`} />
              <KV k="Front weight" v={`${(r.frontWeight * 100).toFixed(1)} %`} />
              <KV k="Sprung mass" v={`${fmt(r.sprungMass, u("mass"))} ${u("mass").label}`} />
              <KV k="Sprung CG height" v={`${fmt(r.sprungCgHeight, u("length"))} ${u("length").label}`} />
              <KV k="Roll axis height at CG" v={`${fmt(r.rollAxisAtCg, u("length"))} ${u("length").label}`} />
              <KV k="Roll moment arm" v={`${fmt(r.rollArm, u("length"))} ${u("length").label}`} />
              {r.modes.map((m, i) => (
                <div key={i} className="sm:col-span-2">
                  <KV k={`${modeName[m.kind]} mode`} v={`${m.freq.toFixed(2)} Hz · ${nodeText(m.nodeFromFront, input.wheelbase, (x) => `${fmt(x, u("length"))} ${u("length").label}`)}`} />
                </div>
              ))}
            </dl>
          </div>

          <div className="rounded-xl border border-line bg-panel p-4 text-sm text-muted">
            <h2 className="mb-2 font-semibold text-fg">How these are calculated</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>Wheel rate = spring rate × MR². Ride rate = wheel rate in series with the tyre. f = √(k/m) ÷ 2π, using the sprung mass per corner.</li>
              <li>
                Bar rate from size: G·J ÷ L for the centre section, ÷ arm² for the force at the arm ends, then × MR² ×
                efficiency at the wheel. J = π(D⁴ − d⁴) ÷ 32.
              </li>
              <li>Roll stiffness: springs k<sub>w</sub>·t² ÷ 2, bar k<sub>bar</sub>·t², combined in series with the tyres k<sub>t</sub>·t² ÷ 2.</li>
              <li>
                <b className="text-fg">Front roll couple</b> = front share of total roll stiffness. <b className="text-fg">LLTD</b>{" "}
                also counts the load transferred through the roll centres and the unsprung masses (Milliken, RCVD eq.
                18.4). It&apos;s the better predictor of steady-state balance.
              </li>
              <li>Ride modes: a two-degree-of-freedom bounce/pitch model on the axle ride rates, with pitch inertia = m·DI·a·b.</li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}

function nodeText(node: number | null, l: number, len: (m: number) => string) {
  if (node === null) return "no node";
  if (Math.abs(node) < 0.005 * l) return "node at the front axle";
  if (Math.abs(node - l) < 0.005 * l) return "node at the rear axle";
  return node < 0 ? `node ${len(-node)} ahead of the front axle` : `node ${len(node)} behind the front axle`;
}

function Group({ title }: { title: string }) {
  return (
    <tr>
      <td colSpan={3} className="pt-4 pb-1 text-xs font-semibold uppercase tracking-wider text-fg">
        {title}
      </td>
    </tr>
  );
}

function FragmentRows({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <Group title={title} />
      {children}
    </>
  );
}

function VehicleRow({ label, children, linked, hint }: { label: string; children: React.ReactNode; linked?: boolean; hint?: string }) {
  return (
    <tr>
      <td className="py-1.5 pr-3 text-muted" title={hint}>
        <span className="flex items-center gap-1.5">
          {label}
          {linked && <Link2 className="size-3.5 text-accent" />}
        </span>
      </td>
      <td className="py-1 pr-2">{children}</td>
      <td />
    </tr>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line/60 py-1">
      <dt className="text-muted">{k}</dt>
      <dd className="text-right font-mono tabular-nums">{v}</dd>
    </div>
  );
}

function Tile({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className={cx("rounded-xl border bg-panel p-4", accent ? "border-accent/40" : "border-line")}>
      <div className="text-xs font-medium uppercase tracking-wider text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}
