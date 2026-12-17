import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, Gauge, Sparkles, TriangleAlert } from "lucide-react";
import { getGroup, getGroups, getSystem } from "@/lib/content";
import { SOURCE_YEARS } from "@/lib/types";
import { yearLabel } from "@/lib/format";
import { Badge, Breadcrumbs, PageTitle, StatusBadge, YearBadges } from "@/components/ui";

export function generateStaticParams() {
  return getGroups().map((g) => ({ group: g.slug }));
}

export async function generateMetadata({ params }: PageProps<"/manuals/[group]">) {
  const { group } = await params;
  return { title: getGroup(group)?.title };
}

export default async function ManualPage({ params }: PageProps<"/manuals/[group]">) {
  const { group: slug } = await params;
  const g = getGroup(slug);
  if (!g) notFound();
  const system = getSystem(g.system)!;

  return (
    <div className="mx-auto max-w-5xl">
      <Breadcrumbs
        items={[
          { href: "/", label: "Systems" },
          { href: `/systems/${system.id}`, label: system.name },
          { label: g.title },
        ]}
      />
      <PageTitle>{g.title}</PageTitle>

      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        {SOURCE_YEARS.map((y) => {
          const m = g.manuals[y];
          return (
            <div key={y} className="rounded-xl border border-line bg-panel p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{yearLabel(y)} source</span>
                {m?.coveredYears && <Badge>covers {yearLabel(m.coveredYears)}</Badge>}
              </div>
              {!m ? (
                <p className="mt-2 text-sm text-muted">
                  Not published in the {yearLabel(y)} source.{" "}
                  {y === "2008-2009" ? "Use the 2006–2007 procedures and confirm against the car." : ""}
                </p>
              ) : m.unavailable ? (
                <p className="mt-2 flex items-start gap-1.5 text-sm text-amber-600 dark:text-amber-400">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                  The source site&apos;s link to this PDF is dead.
                </p>
              ) : (
                <Link
                  href={`/manuals/${g.slug}/pdf/${y}`}
                  className="mt-3 inline-flex items-center gap-2 rounded-lg bg-panel-2 px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-fg"
                >
                  <FileText className="size-4" /> View full PDF{m.pages ? ` · ${m.pages} pages` : ""}
                </Link>
              )}
            </div>
          );
        })}
      </div>

      {g.procedures.length > 0 && (
        <>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">
            Procedures ({g.procedures.length})
          </h2>
          <ol className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
            {g.procedures.map((p) => (
              <li key={p.slug}>
                <Link
                  href={`/procedures/${p.slug}`}
                  className="flex flex-col gap-2 px-4 py-3 hover:bg-panel-2 sm:flex-row sm:items-center"
                >
                  <span className="min-w-0 flex-1 font-medium">{p.title}</span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    {p.summarized && (
                      <Badge tone="accent" title="Has a generated summary">
                        <Sparkles className="size-3" /> Summary
                      </Badge>
                    )}
                    {p.torqueCount > 0 && (
                      <Badge title="Torque specifications">
                        <Gauge className="size-3" /> {p.torqueCount}
                      </Badge>
                    )}
                    <StatusBadge status={p.status} diffKind={p.diffKind} />
                    <YearBadges years={p.years} />
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
