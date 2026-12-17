"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import type { Nav } from "@/lib/content";
import { cx } from "@/lib/format";
import { usePrefs } from "./Prefs";

export function Sidebar({ nav }: { nav: Nav }) {
  const pathname = usePathname();
  const { year } = usePrefs();
  const activeSystem = nav.find(
    (s) => pathname === `/systems/${s.id}` || s.groups.some((g) => pathname.startsWith(`/manuals/${g.slug}`)),
  )?.id;
  const [openSet, setOpenSet] = useState<Set<string>>(new Set());
  const isOpen = (id: string) => openSet.has(id) !== (id === activeSystem); // active system open by default

  return (
    <nav className="space-y-0.5 p-3 text-sm" aria-label="Systems">
      {nav.map((s) => (
        <div key={s.id}>
          <div className="flex items-center">
            <button
              aria-label={isOpen(s.id) ? `Collapse ${s.name}` : `Expand ${s.name}`}
              onClick={() =>
                setOpenSet((prev) => {
                  const n = new Set(prev);
                  if (n.has(s.id)) n.delete(s.id);
                  else n.add(s.id);
                  return n;
                })
              }
              className="grid size-9 shrink-0 place-items-center rounded-md text-muted hover:bg-panel-2 hover:text-fg"
            >
              <ChevronRight className={cx("size-4 transition-transform", isOpen(s.id) && "rotate-90")} />
            </button>
            <Link
              href={`/systems/${s.id}`}
              className={cx(
                "flex-1 rounded-md px-2 py-2 font-medium",
                pathname === `/systems/${s.id}` ? "bg-panel-2 text-fg" : "text-fg/90 hover:bg-panel-2",
              )}
            >
              {s.name}
            </Link>
          </div>
          {isOpen(s.id) && (
            <ul className="mb-2 ml-[18px] border-l border-line pl-2">
              {s.groups.map((g) => {
                const active = pathname.startsWith(`/manuals/${g.slug}`);
                const missing = !g.years.includes(year);
                return (
                  <li key={g.slug}>
                    <Link
                      href={`/manuals/${g.slug}`}
                      title={missing ? `No ${year.replace("-", "–")} source for this manual` : undefined}
                      className={cx(
                        "flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5",
                        active ? "bg-accent/10 font-medium text-accent" : "text-muted hover:bg-panel-2 hover:text-fg",
                      )}
                    >
                      <span className={cx(missing && !active && "opacity-60")}>{g.title}</span>
                      {g.years.length === 2 && (
                        <span className="shrink-0 rounded bg-panel-2 px-1 text-[10px] font-semibold text-muted">
                          06–09
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ))}
    </nav>
  );
}
