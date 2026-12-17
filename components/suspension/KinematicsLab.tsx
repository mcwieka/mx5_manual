"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Pause, Play, RotateCcw } from "lucide-react";
import { cx } from "@/lib/format";
import type { AxleId, SuspensionGeometry } from "@/lib/suspension/geometry";
import { solveAxle, sweepAxle, type AxleResult } from "@/lib/suspension/kinematics";
import { mmUnit } from "@/lib/suspension/units";
import { Segmented } from "../Segmented";
import { HardpointEditor } from "./HardpointEditor";
import { LineChart } from "./LineChart";
import { Scene, type CameraPreset, type HoverInfo, type ViewMode } from "./Scene";
import { useGeometry, useUnitPrefs } from "./store";

type Anim = "off" | "heave" | "roll" | "pitch" | "steer";

interface Artic {
  heave: number;
  roll: number;
  pitch: number;
  rack: number;
}
const ZERO: Artic = { heave: 0, roll: 0, pitch: 0, rack: 0 };

function travels(g: SuspensionGeometry, a: Artic, axle: AxleId, view: ViewMode) {
  const ax = g[axle];
  const half = ax.points[ax.wheel.center][1];
  const r = Math.tan((a.roll * Math.PI) / 180) * half;
  const p = view === "car" ? Math.tan((a.pitch * Math.PI) / 180) * (g.vehicle.wheelbase / 2) * (axle === "front" ? 1 : -1) : 0;
  return { travelL: a.heave + r + p, travelR: a.heave - r + p, rack: a.rack };
}

export function KinematicsLab() {
  const [geometry, setGeometry, resetGeometry, loaded] = useGeometry();
  const [units] = useUnitPrefs();
  const [view, setView] = useState<ViewMode>("front");
  const [frame, setFrame] = useState<"body" | "ground">("body");
  const [xray, setXray] = useState(true);
  const [cam, setCam] = useState<{ preset: CameraPreset; key: number }>({ preset: "iso", key: 0 });
  const [art, setArt] = useState<Artic>(ZERO);
  const [anim, setAnim] = useState<Anim>("off");
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [chartAxle, setChartAxle] = useState<AxleId>("front");

  const effPitch = view === "car" ? art.pitch : 0;
  const effRoll = art.roll;
  const showFront = view !== "rear";
  const showRear = view !== "front";

  // Each solve walks out from ride height, so a position always lands on the same assembly branch.
  const results = useMemo(() => {
    const out: { front: AxleResult | null; rear: AxleResult | null; failed: AxleId[] } = { front: null, rear: null, failed: [] };
    for (const axle of ["front", "rear"] as const) {
      if ((axle === "front" && !showFront) || (axle === "rear" && !showRear)) continue;
      const r = solveAxle(geometry, axle, travels(geometry, { ...art, pitch: effPitch }, axle, view));
      if (r) out[axle] = r;
      else out.failed.push(axle);
    }
    return out;
  }, [geometry, art, effPitch, view, showFront, showRear]);

  const activeChartAxle: AxleId = view === "front" ? "front" : view === "rear" ? "rear" : chartAxle;
  const sweep = useMemo(() => sweepAxle(geometry, activeChartAxle, -75, 75, 5), [geometry, activeChartAxle]);

  // ---- animation
  useEffect(() => {
    if (anim === "off") return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const s = Math.sin(((t - t0) / 1000) * Math.PI * 0.5);
      setArt(() => ({
        ...ZERO,
        heave: anim === "heave" ? 60 * s : 0,
        roll: anim === "roll" ? 3.5 * s : 0,
        pitch: anim === "pitch" ? 2 * s : 0,
        rack: anim === "steer" ? 55 * s : 0,
      }));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [anim]);

  const setA = (k: keyof Artic, v: number) => {
    setAnim("off");
    setArt((a) => ({ ...a, [k]: v }));
  };

  const len = mmUnit(units.system);
  const L = (mm: number | undefined, d = len.digits) => (mm === undefined || !Number.isFinite(mm) ? "—" : (mm / len.factor).toFixed(d));
  const D = (deg: number | undefined, d = 2) => (deg === undefined || !Number.isFinite(deg) ? "—" : deg.toFixed(d));

  const chartResult = activeChartAxle === "front" ? results.front : results.rear;
  const chartTravel = chartResult ? chartResult.left.input.travel : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Axle"
          value={view}
          onChange={(v) => {
            setView(v);
            setCam((c) => ({ ...c, key: c.key + 1 }));
          }}
          options={[
            { value: "front", label: "Front axle" },
            { value: "rear", label: "Rear axle" },
            { value: "car", label: "Full car" },
          ]}
        />
        <Segmented
          label="Reference frame"
          value={frame}
          onChange={setFrame}
          options={[
            { value: "body", label: "Body fixed", title: "Chassis stays still, wheels move" },
            { value: "ground", label: "Ground fixed", title: "Tyres stay on the ground, chassis heaves/rolls/pitches" },
          ]}
        />
        <Segmented
          label="Camera"
          value={cam.preset}
          onChange={(p) => setCam((c) => ({ preset: p, key: c.key + 1 }))}
          options={[
            { value: "iso", label: "3/4" },
            { value: "axle", label: view === "rear" ? "Rear" : "Front" },
            { value: "side", label: "Side" },
            { value: "top", label: "Top" },
          ]}
        />
        <label className="flex items-center gap-2 rounded-lg border border-line bg-panel-2 px-3 py-1.5 text-sm">
          <input type="checkbox" checked={xray} onChange={(e) => setXray(e.target.checked)} className="accent-[var(--accent)]" />
          See-through tyres
        </label>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="relative h-[52vh] min-h-[380px] overflow-hidden rounded-xl border border-line bg-panel lg:h-[60vh]">
          {loaded && (
            <Scene
              geometry={geometry}
              front={results.front}
              rear={results.rear}
              view={view}
              groundFixed={frame === "ground"}
              xray={xray}
              body={{ heave: art.heave, roll: art.roll, pitch: effPitch }}
              camera={cam.preset}
              cameraKey={cam.key}
              selected={selected}
              onHover={setHover}
              onSelect={(h) => setSelected(h ? `${h.axle}.${h.id}` : null)}
            />
          )}
          {hover && (
            <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-line bg-panel/95 px-3 py-2 text-sm shadow-sm">
              <div className="font-medium">
                {hover.label} <span className="text-muted">({hover.side === "L" ? "left" : "right"})</span>
              </div>
              <div className="font-mono text-xs text-muted">
                {hover.axle} · static x {L(geometry[hover.axle].points[hover.id][0])} y{" "}
                {L(geometry[hover.axle].points[hover.id][1] * (hover.side === "L" ? 1 : -1))} z{" "}
                {L(geometry[hover.axle].points[hover.id][2])} {len.label}
              </div>
              <div className="mt-0.5 text-xs text-muted">Click to edit</div>
            </div>
          )}
          {results.failed.length > 0 && (
            <div className="absolute inset-x-3 top-3 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
              <AlertTriangle className="size-4 shrink-0" />
              The {results.failed.join(" and ")} linkage can&apos;t reach this position (it binds). The view keeps the
              last position it could reach.
            </div>
          )}
          <Legend />
        </div>

        <div className="space-y-4">
          <section className="rounded-xl border border-line bg-panel p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Articulate</h2>
              <button
                onClick={() => {
                  setAnim("off");
                  setArt(ZERO);
                }}
                className="flex items-center gap-1 rounded-md px-2 py-1 text-sm text-muted hover:bg-panel-2 hover:text-fg"
              >
                <RotateCcw className="size-3.5" /> Ride height
              </button>
            </div>
            <Slider label="Heave" hint="+ = bump (compression)" unit={len.label} value={art.heave / len.factor} min={-80 / len.factor} max={80 / len.factor} step={units.system === "metric" ? 1 : 0.05} onChange={(v) => setA("heave", v * len.factor)} />
            <Slider label="Roll" hint="+ = left side compresses (right-hand turn)" unit="°" value={art.roll} min={-5} max={5} step={0.1} onChange={(v) => setA("roll", v)} />
            {view === "car" && (
              <Slider label="Pitch" hint="+ = nose down (braking)" unit="°" value={art.pitch} min={-3} max={3} step={0.1} onChange={(v) => setA("pitch", v)} />
            )}
            {showFront && (
              <Slider label="Steering rack" hint="+ = rack moves left (left turn)" unit={len.label} value={art.rack / len.factor} min={-60 / len.factor} max={60 / len.factor} step={units.system === "metric" ? 1 : 0.05} onChange={(v) => setA("rack", v * len.factor)} />
            )}
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-sm">
              <span className="mr-1 text-muted">Animate</span>
              {(["heave", "roll", ...(view === "car" ? ["pitch"] : []), ...(showFront ? ["steer"] : [])] as Anim[]).map((a) => (
                <button
                  key={a}
                  onClick={() => setAnim((cur) => (cur === a ? "off" : a))}
                  className={cx(
                    "flex items-center gap-1 rounded-md border px-2 py-1 capitalize",
                    anim === a ? "border-accent bg-accent/10 text-accent" : "border-line hover:bg-panel-2",
                  )}
                >
                  {anim === a ? <Pause className="size-3" /> : <Play className="size-3" />} {a}
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-line bg-panel p-4 text-sm">
            <h2 className="mb-2 font-semibold">Axle</h2>
            <dl className="space-y-1.5">
              {(["front", "rear"] as const).map((axle) => {
                const r = results[axle];
                if (!r) return null;
                return (
                  <div key={axle} className="rounded-lg bg-panel-2 px-3 py-2">
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">{axle}</div>
                    <Row k="Roll centre height" v={r.rc ? `${L(r.rc.height)} ${len.label}` : "∞ (parallel)"} />
                    <Row k="Roll centre lateral" v={r.rc ? `${L(r.rc.y)} ${len.label}` : "—"} hint="+ = toward left" />
                    <Row k="Bar twist" v={`${D(((r.left.arbAngle - r.right.arbAngle) * 180) / Math.PI)}°`} />
                    {axle === "front" ? (
                      <Row k="Anti-dive" v={`${D(r.antiDive, 0)} %`} />
                    ) : (
                      <>
                        <Row k="Anti-squat" v={`${D(r.antiSquat, 0)} %`} />
                        <Row k="Anti-lift (braking)" v={`${D(r.antiLift, 0)} %`} />
                      </>
                    )}
                  </div>
                );
              })}
            </dl>
            <p className="mt-2 text-xs text-muted">
              Anti-% uses wheelbase {L(geometry.vehicle.wheelbase, 0)} {len.label}, CG height{" "}
              {L(geometry.vehicle.cgHeight, 0)} {len.label} and {Math.round(geometry.vehicle.frontBrake * 100)}% front
              brake. Change these under Hardpoints → Vehicle.
            </p>
          </section>
        </div>
      </div>

      <section className="overflow-x-auto rounded-xl border border-line bg-panel">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-2 font-semibold">Corner</th>
              {showFront && (
                <>
                  <th className="px-3 py-2 text-right font-semibold">Left front</th>
                  <th className="px-3 py-2 text-right font-semibold">Right front</th>
                </>
              )}
              {showRear && (
                <>
                  <th className="px-3 py-2 text-right font-semibold">Left rear</th>
                  <th className="px-3 py-2 text-right font-semibold">Right rear</th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-line font-mono tabular-nums">
            {(
              [
                ["Wheel travel", (c) => L(c.input.travel), len.label],
                ["Camber to body", (c) => D(c.camber), "°"],
                ["Camber to ground", (c) => D(groundCamber(c, effRoll)), "°"],
                ["Toe (+ in)", (c) => D(c.toe, 3), "°"],
                ["Caster", (c) => D(c.caster), "°"],
                ["Kingpin inclination", (c) => D(c.kpi), "°"],
                ["Scrub radius", (c) => L(c.scrub), len.label],
                ["Mechanical trail", (c) => L(c.trail), len.label],
                ["Camber gain", (c) => D(c.dCamber * 25.4, 3), "°/in"],
                ["Bump steer", (c) => D(c.dToe * 25.4, 3), "°/in"],
                ["Spring motion ratio", (c) => c.springMR.toFixed(3), ""],
                ["Stabilizer motion ratio", (c) => c.arbMR.toFixed(3), ""],
                ["Half-track", (c) => L(c.cp[1]), len.label],
              ] as [string, (c: AxleResult["left"]) => string, string][]
            ).map(([label, f, unit]) => (
              <tr key={label}>
                <td className="px-4 py-1.5 font-sans text-muted">
                  {label} {unit && <span className="text-xs">({unit})</span>}
                </td>
                {(["front", "rear"] as const)
                  .filter((a) => (a === "front" ? showFront : showRear))
                  .flatMap((a) =>
                    (["left", "right"] as const).map((side) => (
                      <td key={a + side} className="px-3 py-1.5 text-right">
                        {results[a] ? f(results[a]![side]) : "—"}
                      </td>
                    )),
                  )}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="border-t border-line px-4 py-2 text-xs text-muted">
          Toe and camber are per wheel: + toe means toe-in, − camber means the top leans in. Camber gain and bump steer
          are local slopes at the current position. Motion ratio is spring (or stabilizer-arm) travel divided by wheel
          travel.
        </p>
      </section>

      <section className="rounded-xl border border-line bg-panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">
            {activeChartAxle === "front" ? "Front" : "Rear"} curves in heave (left corner)
          </h2>
          {view === "car" && (
            <Segmented
              size="sm"
              label="Curves for"
              value={chartAxle}
              onChange={setChartAxle}
              options={[
                { value: "front", label: "Front" },
                { value: "rear", label: "Rear" },
              ]}
            />
          )}
        </div>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <LineChart
            title="Camber"
            yUnit="°"
            xLabel="Wheel travel, mm (+ bump)"
            data={sweep.map((p) => ({ x: p.travel, y: p.camber }))}
            marker={chartResult && chartTravel !== null ? { x: chartTravel, y: chartResult.left.camber } : null}
          />
          <LineChart
            title="Toe (bump steer)"
            yUnit="°"
            digits={3}
            xLabel="Wheel travel, mm (+ bump)"
            data={sweep.map((p) => ({ x: p.travel, y: p.toe }))}
            marker={chartResult && chartTravel !== null && art.rack === 0 ? { x: chartTravel, y: chartResult.left.toe } : null}
          />
          <LineChart
            title="Spring motion ratio"
            yUnit=""
            digits={3}
            zeroLine={false}
            xLabel="Wheel travel, mm (+ bump)"
            data={sweep.map((p) => ({ x: p.travel, y: p.springMR }))}
            marker={chartResult && chartTravel !== null ? { x: chartTravel, y: chartResult.left.springMR } : null}
          />
          <LineChart
            title="Roll centre height"
            yUnit="mm"
            digits={0}
            xLabel="Heave, mm (+ bump)"
            data={sweep.filter((p) => p.rcHeight !== null).map((p) => ({ x: p.travel, y: p.rcHeight! }))}
            marker={
              chartResult?.rc && chartTravel !== null && Math.abs(chartResult.left.input.travel - chartResult.right.input.travel) < 0.01
                ? { x: chartTravel, y: chartResult.rc.height }
                : null
            }
          />
        </div>
      </section>

      <HardpointEditor
        geometry={geometry}
        setGeometry={setGeometry}
        reset={resetGeometry}
        selected={selected}
        onSelect={setSelected}
        system={units.system}
      />
    </div>
  );
}

/**
 * Camber relative to the road when the body is rolled. The axis is taken from the body frame to the ground frame
 * (roll + = left side down). The right corner's axis is in the mirrored frame, so its sign flips.
 */
function groundCamber(c: AxleResult["left"], rollDeg: number) {
  const phi = (rollDeg * Math.PI) / 180;
  const az = -c.side * c.wheelAxis[1] * Math.sin(phi) + c.wheelAxis[2] * Math.cos(phi);
  return -(Math.asin(az) * 180) / Math.PI;
}

function Row({ k, v, hint }: { k: string; v: string; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3" title={hint}>
      <dt className="text-muted">{k}</dt>
      <dd className="font-mono tabular-nums">{v}</dd>
    </div>
  );
}

function Slider({
  label,
  hint,
  unit,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  hint: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="mb-3 block">
      <span className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="font-mono tabular-nums">
          {value.toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0)} {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        onDoubleClick={() => onChange(0)}
        className="mt-1 w-full accent-[var(--accent)]"
      />
      <span className="text-xs text-muted">{hint} · double-click to zero</span>
    </label>
  );
}

const LEGEND: [string, string][] = [
  ["#4f8cff", "Upper arm / link"],
  ["#ff4d5e", "Lower arm / link"],
  ["#f5b53d", "Tie rod / toe link"],
  ["#2fbf8f", "Trailing links · roll centre"],
  ["#e8c547", "Coilover"],
  ["#a970ff", "Stabilizer"],
];

function Legend() {
  return (
    <ul className="pointer-events-none absolute bottom-2 left-2 hidden flex-wrap gap-x-3 gap-y-1 rounded-lg bg-panel/85 px-2.5 py-1.5 text-xs text-muted sm:flex">
      {LEGEND.map(([c, l]) => (
        <li key={l} className="flex items-center gap-1.5">
          <span className="inline-block h-1.5 w-4 rounded-full" style={{ background: c }} />
          {l}
        </li>
      ))}
    </ul>
  );
}
