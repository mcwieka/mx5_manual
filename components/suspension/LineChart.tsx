"use client";

import { useId, useState } from "react";

export interface Pt {
  x: number;
  y: number;
}

function ticks(min: number, max: number, count = 4) {
  if (!(max > min)) return [min];
  const span = max - min;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) out.push(Number(v.toFixed(10)));
  return out;
}

const W = 320,
  H = 170,
  PL = 44,
  PR = 10,
  PT = 10,
  PB = 30;

/**
 * Single-series line chart: 2px accent line, recessive grid, a ≥8px marker at the current state,
 * crosshair + tooltip on hover. The title names the series, so there is no legend.
 */
export function LineChart({
  title,
  data,
  xLabel,
  yUnit,
  xUnit = "mm",
  marker,
  digits = 2,
  zeroLine = true,
}: {
  title: string;
  data: Pt[];
  xLabel: string;
  yUnit: string;
  xUnit?: string;
  marker?: Pt | null;
  digits?: number;
  zeroLine?: boolean;
}) {
  const [hover, setHover] = useState<Pt | null>(null);
  const clip = useId();
  if (data.length < 2) return <div className="grid h-40 place-items-center text-sm text-muted">No data</div>;
  const xs = data.map((d) => d.x),
    ys = data.map((d) => d.y).concat(marker ? [marker.y] : []);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs);
  let y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  const pad = Math.max((y1 - y0) * 0.1, 10 ** -digits);
  y0 -= pad;
  y1 += pad;
  const sx = (x: number) => PL + ((x - x0) / (x1 - x0)) * (W - PL - PR);
  const sy = (y: number) => PT + (1 - (y - y0) / (y1 - y0)) * (H - PT - PB);
  const path = data.map((d, i) => `${i ? "L" : "M"}${sx(d.x).toFixed(1)},${sy(d.y).toFixed(1)}`).join("");
  const yt = ticks(y0, y1);
  const xt = ticks(x0, x1, 6);
  const tf = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : String(Number(v.toFixed(digits))));

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const x = x0 + (((e.clientX - r.left) / r.width) * W - PL) / ((W - PL - PR) / (x1 - x0));
    let best = data[0];
    for (const d of data) if (Math.abs(d.x - x) < Math.abs(best.x - x)) best = d;
    setHover(best);
  };

  return (
    <figure className="min-w-0">
      <figcaption className="mb-1 flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{title}</span>
        <span className="font-mono text-xs tabular-nums text-muted">
          {hover
            ? `${tf(hover.x)} ${xUnit} → ${hover.y.toFixed(digits)} ${yUnit}`
            : marker
              ? `now ${marker.y.toFixed(digits)} ${yUnit}`
              : ""}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full touch-none select-none" role="img" aria-label={`${title} versus ${xLabel}`}>
        <defs>
          <clipPath id={clip}>
            <rect x={PL} y={PT} width={W - PL - PR} height={H - PT - PB} />
          </clipPath>
        </defs>
        {yt.map((v) => (
          <g key={`y${v}`}>
            <line x1={PL} x2={W - PR} y1={sy(v)} y2={sy(v)} className="stroke-line" strokeWidth={1} />
            <text x={PL - 6} y={sy(v)} dy="0.32em" textAnchor="end" className="fill-muted text-[10px] tabular-nums">
              {tf(v)}
            </text>
          </g>
        ))}
        {zeroLine && y0 < 0 && y1 > 0 && (
          <line x1={PL} x2={W - PR} y1={sy(0)} y2={sy(0)} className="stroke-muted" strokeWidth={1} strokeOpacity={0.6} />
        )}
        {xt.map((v) => (
          <text key={`x${v}`} x={sx(v)} y={H - PB + 14} textAnchor="middle" className="fill-muted text-[10px] tabular-nums">
            {tf(v)}
          </text>
        ))}
        <text x={(PL + W - PR) / 2} y={H - 3} textAnchor="middle" className="fill-muted text-[10px]">
          {xLabel}
        </text>
        <path d={path} fill="none" className="stroke-accent" strokeWidth={2} strokeLinejoin="round" clipPath={`url(#${clip})`} />
        {marker && marker.x >= x0 && marker.x <= x1 && (
          <circle cx={sx(marker.x)} cy={sy(marker.y)} r={4.5} className="fill-accent stroke-panel" strokeWidth={2} />
        )}
        {hover && (
          <g pointerEvents="none">
            <line x1={sx(hover.x)} x2={sx(hover.x)} y1={PT} y2={H - PB} className="stroke-fg" strokeOpacity={0.35} strokeWidth={1} />
            <circle cx={sx(hover.x)} cy={sy(hover.y)} r={4} className="fill-panel stroke-accent" strokeWidth={2} />
          </g>
        )}
        <rect
          x={PL}
          y={PT}
          width={W - PL - PR}
          height={H - PT - PB}
          fill="transparent"
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>
    </figure>
  );
}
