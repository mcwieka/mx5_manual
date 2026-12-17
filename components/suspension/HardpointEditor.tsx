"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Upload, RotateCcw, AlertTriangle } from "lucide-react";
import { cx } from "@/lib/format";
import { NC2_ESTIMATED, validateGeometry, type AxleId, type SuspensionGeometry } from "@/lib/suspension/geometry";
import { solveAxle } from "@/lib/suspension/kinematics";
import { mmUnit, type UnitSystem } from "@/lib/suspension/units";
import { Segmented } from "../Segmented";
import { NumField } from "./NumField";

const ON_LABEL = (on: string) => (on === "body" ? "Chassis" : on === "upright" ? "Knuckle" : `${on.slice(4)} arm`);

export function HardpointEditor({
  geometry,
  setGeometry,
  reset,
  selected,
  onSelect,
  system,
}: {
  geometry: SuspensionGeometry;
  setGeometry: (g: SuspensionGeometry | ((p: SuspensionGeometry) => SuspensionGeometry)) => void;
  reset: () => void;
  selected: string | null;
  onSelect: (id: string | null) => void;
  system: UnitSystem;
}) {
  const [axle, setAxle] = useState<AxleId>("front");
  const [open, setOpen] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const mm = mmUnit(system);
  const ax = geometry[axle];
  const custom = useMemo(() => JSON.stringify(geometry) !== JSON.stringify(NC2_ESTIMATED), [geometry]);
  const broken = useMemo(
    () => (["front", "rear"] as const).filter((a) => !solveAxle(geometry, a, { travelL: 0, travelR: 0, rack: 0 })),
    [geometry],
  );

  // Clicking a joint in the 3D view opens the editor on its row.
  useEffect(() => {
    if (!selected) return;
    const [a, id] = selected.split(".") as [AxleId, string];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follow selection made in the 3D view
    setOpen(true);
    setAxle(a);
    requestAnimationFrame(() => rowRefs.current[`${a}.${id}`]?.scrollIntoView({ block: "center", behavior: "smooth" }));
  }, [selected]);

  const update = (fn: (g: SuspensionGeometry) => void) =>
    setGeometry((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(geometry, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "mx5-nc-suspension-hardpoints.json";
    a.click();
    URL.revokeObjectURL(url);
  };
  const importJson = async (f: File) => {
    try {
      const parsed = JSON.parse(await f.text());
      const err = validateGeometry(parsed);
      if (err) return setImportError(err);
      // keep the link topology from this version; take points, wheel and vehicle values from the file
      const next = structuredClone(NC2_ESTIMATED);
      next.vehicle = { ...next.vehicle, ...parsed.vehicle };
      for (const a of ["front", "rear"] as const) {
        next[a].points = { ...next[a].points, ...parsed[a].points };
        next[a].wheel = { ...next[a].wheel, ...parsed[a].wheel };
      }
      setImportError(null);
      setGeometry(next);
    } catch {
      setImportError("Couldn't read that file as JSON.");
    }
  };

  return (
    <section className="rounded-xl border border-line bg-panel">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
        aria-expanded={open}
      >
        <span>
          <span className="font-semibold">Hardpoints</span>{" "}
          <span className="text-sm text-muted">
            {custom ? "· your edited geometry (saved in this browser)" : "· estimated NC2 geometry"}
          </span>
        </span>
        <span className="text-sm text-accent">{open ? "Hide" : "Edit"}</span>
      </button>
      {open && (
        <div className="border-t border-line p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Segmented
              label="Axle"
              value={axle}
              onChange={setAxle}
              options={[
                { value: "front", label: "Front" },
                { value: "rear", label: "Rear" },
              ]}
            />
            <div className="ml-auto flex flex-wrap gap-2 text-sm">
              <button onClick={exportJson} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 hover:bg-panel-2">
                <Download className="size-4" /> Export JSON
              </button>
              <button onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 hover:bg-panel-2">
                <Upload className="size-4" /> Import JSON
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void importJson(f);
                  e.target.value = "";
                }}
              />
              <button
                onClick={() => {
                  if (confirm("Replace your hardpoints with the estimated NC2 geometry?")) reset();
                }}
                disabled={!custom}
                className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 hover:bg-panel-2 disabled:opacity-50"
              >
                <RotateCcw className="size-4" /> Reset to estimate
              </button>
            </div>
          </div>
          {importError && <p className="mb-3 text-sm text-accent">{importError}</p>}
          {broken.length > 0 && (
            <p className="mb-3 flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
              <AlertTriangle className="size-4" /> The {broken.join(" and ")} linkage is degenerate at ride height (two
              links share a line, or a point is missing). Check the last edit.
            </p>
          )}
          <p className="mb-3 text-sm text-muted">
            Left-side corner, ride height. x forward from the axle centreline, y left from the car centreline, z up from
            the ground ({mm.label}). The right side mirrors these. Link lengths come from these points, so the static
            position always assembles.
          </p>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="py-1.5 pr-2 font-semibold">Point</th>
                  <th className="py-1.5 pr-2 font-semibold">On</th>
                  <th className="w-36 py-1.5 pr-2 font-semibold">x</th>
                  <th className="w-36 py-1.5 pr-2 font-semibold">y</th>
                  <th className="w-36 py-1.5 font-semibold">z</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {Object.entries(ax.info).map(([id, info]) => {
                  const key = `${axle}.${id}`;
                  return (
                    <tr
                      key={key}
                      ref={(el) => {
                        rowRefs.current[key] = el;
                      }}
                      onClick={() => onSelect(key)}
                      className={cx("cursor-pointer", selected === key && "bg-accent/10")}
                    >
                      <td className="py-1.5 pr-2">{info.label}</td>
                      <td className="py-1.5 pr-2 text-xs text-muted capitalize">{ON_LABEL(info.on)}</td>
                      {[0, 1, 2].map((k) => (
                        <td key={k} className="py-1 pr-2">
                          <NumField
                            label={`${info.label} ${"xyz"[k]}`}
                            si={ax.points[id][k]}
                            unit={mm}
                            step={system === "metric" ? 1 : 0.05}
                            onChange={(v) =>
                              update((g) => {
                                g[axle].points[id][k] = v;
                              })
                            }
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <fieldset className="rounded-lg border border-line p-3">
              <legend className="px-1 text-sm font-semibold">Wheel ({axle})</legend>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                <Labeled label="Loaded radius">
                  <NumField label="Loaded radius" si={ax.wheel.radius} unit={mm} onChange={(v) => update((g) => void (g[axle].wheel.radius = v))} />
                </Labeled>
                <Labeled label="Tyre width">
                  <NumField label="Tyre width" si={ax.wheel.width} unit={mm} onChange={(v) => update((g) => void (g[axle].wheel.width = v))} />
                </Labeled>
                <Labeled label="Static camber">
                  <NumField label="Static camber" si={ax.wheel.camber} unit={{ label: "°", factor: 1, digits: 2 }} step={0.05} onChange={(v) => update((g) => void (g[axle].wheel.camber = v))} />
                </Labeled>
                <Labeled label="Static toe (per side, + in)">
                  <NumField label="Static toe" si={ax.wheel.toe} unit={{ label: "°", factor: 1, digits: 2 }} step={0.01} onChange={(v) => update((g) => void (g[axle].wheel.toe = v))} />
                </Labeled>
              </div>
            </fieldset>
            <fieldset className="rounded-lg border border-line p-3">
              <legend className="px-1 text-sm font-semibold">Vehicle</legend>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                <Labeled label="Wheelbase">
                  <NumField label="Wheelbase" si={geometry.vehicle.wheelbase} unit={mm} onChange={(v) => update((g) => void (g.vehicle.wheelbase = v))} />
                </Labeled>
                <Labeled label="CG height">
                  <NumField label="CG height" si={geometry.vehicle.cgHeight} unit={mm} onChange={(v) => update((g) => void (g.vehicle.cgHeight = v))} />
                </Labeled>
                <Labeled label="Front brake share">
                  <NumField
                    label="Front brake share"
                    si={geometry.vehicle.frontBrake}
                    unit={{ label: "%", factor: 0.01, digits: 0 }}
                    onChange={(v) => update((g) => void (g.vehicle.frontBrake = Math.min(1, Math.max(0, v))))}
                  />
                </Labeled>
              </div>
            </fieldset>
          </div>
        </div>
      )}
    </section>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-0.5 block text-xs text-muted">{label}</span>
      {children}
    </label>
  );
}
