"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDownUp, X } from "lucide-react";
import type { SourceYears, SystemId, TorqueRow } from "@/lib/types";
import { cx, yearLabel } from "@/lib/format";
import { torqueIn, UNIT_LABEL } from "@/lib/units";
import { usePrefs } from "./Prefs";
import { Segmented } from "./Segmented";
import { Badge } from "./ui";

type Sort = "system" | "value";

export function TorqueTable({ rows, systems }: { rows: TorqueRow[]; systems: { id: SystemId; name: string }[] }) {
  const { unit, setUnit, year } = usePrefs();
  const [system, setSystem] = useState<SystemId | "all">("all");
  const [yearFilter, setYearFilter] = useState<"all" | "mine">("all");
  const [source, setSource] = useState<"all" | "text" | "figure">("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("system");

  const sysName = useMemo(() => new Map(systems.map((s) => [s.id, s.name])), [systems]);

  const filtered = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const out = rows.filter(
      (r) =>
        (system === "all" || r.system === system) &&
        (yearFilter === "all" || r.sourceYears.includes(year as SourceYears)) &&
        (source === "all" || r.source === source) &&
        words.every((w) => `${r.fastener} ${r.procedureTitle}`.toLowerCase().includes(w)),
    );
    if (sort === "value") out.sort((a, b) => a.nmMin - b.nmMin || a.nmMax - b.nmMax);
    return out;
  }, [rows, system, yearFilter, year, source, q, sort]);

  // Group consecutive rows by procedure when sorted by system.
  const groups = useMemo(() => {
    if (sort !== "system") return [{ key: "all", title: "", slug: "", system: "" as SystemId | "", rows: filtered }];
    const g: { key: string; title: string; slug: string; system: SystemId; rows: TorqueRow[] }[] = [];
    for (const r of filtered) {
      const last = g[g.length - 1];
      if (last && last.slug === r.procedureSlug) last.rows.push(r);
      else g.push({ key: r.procedureSlug, title: r.procedureTitle, slug: r.procedureSlug, system: r.system, rows: [r] });
    }
    return g;
  }, [filtered, sort]);

  return (
    <div>
      <div className="sticky top-16 z-10 -mx-1 mb-4 space-y-3 rounded-xl border border-line bg-panel/95 p-3 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-56 flex-1">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter by fastener or procedure, e.g. “caliper”"
              className="h-10 w-full rounded-lg border border-line bg-bg px-3 pr-9 text-sm outline-none placeholder:text-muted focus:border-accent"
              aria-label="Filter torque specs"
            />
            {q && (
              <button
                onClick={() => setQ("")}
                aria-label="Clear filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-fg"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          <select
            value={system}
            onChange={(e) => setSystem(e.target.value as SystemId | "all")}
            className="h-10 rounded-lg border border-line bg-bg px-2 text-sm"
            aria-label="System"
          >
            <option value="all">All systems</option>
            {systems.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <Segmented
            label="Torque unit"
            size="sm"
            value={unit}
            onChange={setUnit}
            options={(["nm", "ftlbf", "inlbf"] as const).map((u) => ({ value: u, label: UNIT_LABEL[u] }))}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Segmented
            label="Year"
            size="sm"
            value={yearFilter}
            onChange={setYearFilter}
            options={[
              { value: "all", label: "Both sources" },
              { value: "mine", label: `${yearLabel(year)} only` },
            ]}
          />
          {rows.some((r) => r.source === "figure") && (
          <Segmented
            label="Value source"
            size="sm"
            value={source}
            onChange={setSource}
            options={[
              { value: "all", label: "All" },
              { value: "text", label: "From text" },
              { value: "figure", label: "From diagrams" },
            ]}
          />
          )}
          <button
            onClick={() => setSort((s) => (s === "system" ? "value" : "system"))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1 text-xs text-muted hover:text-fg"
          >
            <ArrowDownUp className="size-3.5" /> {sort === "system" ? "Grouped by procedure" : "Sorted by value"}
          </button>
          <span className="ml-auto text-xs text-muted">
            {filtered.length} of {rows.length} specs
          </span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">
          No torque specs match these filters.
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <section key={g.key} className="overflow-hidden rounded-xl border border-line bg-panel">
              {g.title && (
                <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line bg-panel-2 px-4 py-2.5">
                  <Link href={`/procedures/${g.slug}`} className="font-medium hover:text-accent hover:underline">
                    {g.title}
                  </Link>
                  <span className="text-xs text-muted">{g.system && sysName.get(g.system)}</span>
                </header>
              )}
              <table className="w-full text-sm">
                <tbody className="divide-y divide-line">
                  {g.rows.map((r, i) => (
                    <tr key={i} className="hover:bg-panel-2">
                      <td className="px-4 py-2.5">
                        <div>{r.fastener || <span className="text-muted">Unnamed fastener</span>}</div>
                        {sort === "value" && (
                          <Link href={`/procedures/${r.procedureSlug}`} className="text-xs text-muted hover:text-accent">
                            {r.procedureTitle}
                          </Link>
                        )}
                      </td>
                      <td className="w-36 whitespace-nowrap px-4 py-2.5 text-right">
                        <span className="font-mono text-base font-semibold tabular-nums">{torqueIn(unit, r)}</span>{" "}
                        <span className="text-xs text-muted">{UNIT_LABEL[unit]}</span>
                      </td>
                      <td className="hidden w-48 px-4 py-2.5 sm:table-cell">
                        <span className="flex flex-wrap justify-end gap-1">
                          {r.source === "figure" && (
                            <Badge tone="amber" title="Read from a diagram by AI: verify on the page">
                              Diagram
                            </Badge>
                          )}
                          {r.sourceYears.length === 2 ? (
                            <Badge>06–09</Badge>
                          ) : (
                            <Badge tone="blue">{yearLabel(r.sourceYears[0])}</Badge>
                          )}
                        </span>
                      </td>
                      <td className="w-20 whitespace-nowrap px-4 py-2.5 text-right">
                        <Link
                          href={`/procedures/${r.procedureSlug}#p${r.page}`}
                          className={cx("text-xs text-accent hover:underline")}
                          title="Open the source page"
                        >
                          p{r.page} →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
