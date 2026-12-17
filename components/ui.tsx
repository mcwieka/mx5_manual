import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { PairStatus, SourceYears } from "@/lib/types";
import { cx, yearLabel } from "@/lib/format";

export function Badge({
  children,
  tone = "neutral",
  className,
  title,
}: {
  children: React.ReactNode;
  tone?: "neutral" | "accent" | "amber" | "green" | "blue";
  className?: string;
  title?: string;
}) {
  const tones = {
    neutral: "bg-panel-2 text-muted ring-line",
    accent: "bg-accent/10 text-accent ring-accent/30",
    amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-amber-500/30",
    green: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 ring-emerald-500/30",
    blue: "bg-sky-500/10 text-sky-700 dark:text-sky-400 ring-sky-500/30",
  };
  return (
    <span
      title={title}
      className={cx(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function YearBadges({ years }: { years: SourceYears[] }) {
  return (
    <span className="inline-flex gap-1">
      {(["2006-2007", "2008-2009"] as const).map((y) =>
        years.includes(y) ? (
          <Badge key={y} tone="blue" title={`Present in the ${yearLabel(y)} source`}>
            {yearLabel(y)}
          </Badge>
        ) : null,
      )}
    </span>
  );
}

export function StatusBadge({ status, diffKind }: { status: PairStatus; diffKind?: "text" | "captions" }) {
  if (status === "identical")
    return (
      <Badge tone="green" title="Factory text is the same in both model-year sources">
        Same both years
      </Badge>
    );
  if (status === "differs")
    return diffKind === "text" ? (
      <Badge tone="amber" title="Wording differs between the 2006–07 and 2008–09 sources: compare before working">
        Differs by year
      </Badge>
    ) : (
      <Badge tone="neutral" title="Steps match; figure captions or layout differ between sources">
        Minor differences
      </Badge>
    );
  return null;
}

export function Breadcrumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-sm text-muted">
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <ChevronRight className="size-3.5 opacity-60" />}
          {it.href ? (
            <Link href={it.href} className="hover:text-fg hover:underline">
              {it.label}
            </Link>
          ) : (
            <span className="text-fg">{it.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function PageTitle({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{children}</h1>
      {sub && <div className="mt-2 text-muted">{sub}</div>}
    </div>
  );
}
